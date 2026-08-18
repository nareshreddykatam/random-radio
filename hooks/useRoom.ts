import { useState, useEffect, useCallback, useMemo } from 'react';
import { RoomState, UserProfile, RoomSettings } from '@/types/room';
import {
  getUserProfile,
  subscribeToRoom,
  addSongToRoomQueue,
  removeSongFromRoomQueue,
  sendRoomChatMessage,
  updateParticipantPresence,
  transferRoomHost,
  updateRoomSettings,
} from '@/lib/roomService';

export function useRoom(roomCode: string | null) {
  const [room, setRoom] = useState<RoomState | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [user, setUser] = useState<UserProfile>(() => getUserProfile());

  // Subscribe to room updates
  useEffect(() => {
    if (!roomCode) {
      setRoom(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    const unsubscribe = subscribeToRoom(roomCode, (updatedRoom) => {
      setRoom(updatedRoom);
      setIsLoading(false);
    });

    // Heartbeat presence update
    updateParticipantPresence(roomCode, user.userId, true);
    const presenceInterval = setInterval(() => {
      updateParticipantPresence(roomCode, user.userId, true);
    }, 15000);

    return () => {
      unsubscribe();
      clearInterval(presenceInterval);
      if (roomCode) {
        updateParticipantPresence(roomCode, user.userId, false);
      }
    };
  }, [roomCode, user.userId]);

  // Determine Host & Control permissions
  const isHost = useMemo(() => {
    if (!room || !user) return false;
    const participant = room.participants[user.userId];
    return Boolean(participant?.isHost || room.metadata.createdBy === user.userId);
  }, [room, user]);

  const canControl = useMemo(() => {
    if (!room) return false;
    return isHost || Boolean(room.settings.allowEveryoneToControl);
  }, [isHost, room]);

  const canAddSongs = useMemo(() => {
    if (!room) return true;
    return isHost || Boolean(room.settings.allowEveryoneToAdd);
  }, [isHost, room]);

  // Host Migration Check: If current host is offline, migrate to oldest active participant
  useEffect(() => {
    if (!room || !roomCode) return;

    const participantsList = Object.values(room.participants);
    const activeParticipants = participantsList.filter((p) => p.online);
    const hostParticipant = participantsList.find((p) => p.isHost);

    // If host is offline and there are active participants
    if (hostParticipant && !hostParticipant.online && activeParticipants.length > 0) {
      // Pick oldest active participant
      const sortedByJoin = [...activeParticipants].sort((a, b) => a.joinedAt - b.joinedAt);
      const nextCandidate = sortedByJoin[0];
      if (nextCandidate && nextCandidate.userId === user.userId) {
        // If I am the candidate, claim host role
        transferRoomHost(roomCode, user.userId);
      }
    }
  }, [room, roomCode, user.userId]);

  // Queue actions
  const addSong = useCallback(
    async (songId: string, songTitle?: string) => {
      if (!roomCode) return;
      await addSongToRoomQueue(roomCode, songId, user, songTitle);
    },
    [roomCode, user]
  );

  const removeSong = useCallback(
    async (queueItemId: string) => {
      if (!roomCode) return;
      await removeSongFromRoomQueue(roomCode, queueItemId);
    },
    [roomCode]
  );

  // Chat action
  const sendMessage = useCallback(
    async (text: string) => {
      if (!roomCode || !text.trim()) return;
      await sendRoomChatMessage(roomCode, user, text);
    },
    [roomCode, user]
  );

  // Settings update
  const updateSettings = useCallback(
    async (settings: Partial<RoomSettings>) => {
      if (!roomCode || !isHost) return;
      await updateRoomSettings(roomCode, settings);
    },
    [isHost, roomCode]
  );

  return {
    room,
    isLoading,
    user,
    isHost,
    canControl,
    canAddSongs,
    addSong,
    removeSong,
    sendMessage,
    updateSettings,
  };
}
