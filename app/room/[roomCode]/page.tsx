'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Song } from '@/types/music';
import { getAllSongs } from '@/lib/dataProvider';
import { RoomView } from '@/components/rooms/RoomView';
import { JoinRoomModal } from '@/components/rooms/JoinRoomModal';
import { getUserProfile } from '@/lib/roomService';

export default function RoomPage() {
  const params = useParams();
  const router = useRouter();
  const roomCode = (params?.roomCode as string)?.toUpperCase();

  const [allSongs, setAllSongs] = useState<Song[]>([]);
  const [isJoined, setIsJoined] = useState<boolean>(false);
  const [showJoinModal, setShowJoinModal] = useState<boolean>(false);

  useEffect(() => {
    async function load() {
      const songs = await getAllSongs();
      setAllSongs(songs);
    }
    load();
  }, []);

  useEffect(() => {
    if (roomCode) {
      // Prompt join modal
      setShowJoinModal(true);
    }
  }, [roomCode]);

  const handleLeave = () => {
    router.push('/');
  };

  return (
    <main className="w-full min-h-screen bg-neutral-950 text-white">
      {isJoined && roomCode ? (
        <RoomView
          roomCode={roomCode}
          allSongs={allSongs}
          onLeaveRoom={handleLeave}
        />
      ) : (
        <div className="w-full min-h-screen flex flex-col items-center justify-center p-6 text-center">
          <div className="w-12 h-12 border-3 border-amber-400/20 border-t-amber-400 rounded-full animate-spin mb-4" />
          <h2 className="text-xl font-bold">Connecting to Room {roomCode}...</h2>
        </div>
      )}

      {showJoinModal && !isJoined && roomCode && (
        <JoinRoomModal
          isOpen={showJoinModal}
          onClose={() => router.push('/')}
          initialCode={roomCode}
          onRoomJoined={() => {
            setIsJoined(true);
            setShowJoinModal(false);
          }}
        />
      )}
    </main>
  );
}
