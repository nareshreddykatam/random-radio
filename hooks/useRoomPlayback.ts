import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Song } from '@/types/music';
import { RoomState, UserProfile } from '@/types/room';
import { updatePlayback, transitionToNextSong } from '@/lib/roomService';
import { useMediaSession } from './useMediaSession';

interface UseRoomPlaybackOptions {
  room: RoomState | null;
  user: UserProfile;
  allSongs: Song[];
  isHost: boolean;
  canControl: boolean;
}

export function useRoomPlayback({
  room,
  user,
  allSongs,
  isHost,
  canControl,
}: UseRoomPlaybackOptions) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [volume, setVolumeState] = useState<number>(0.85);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [hasStartedAudio, setHasStartedAudio] = useState<boolean>(false);

  const lastSequenceRef = useRef<number>(0);
  const isHostRef = useRef<boolean>(isHost);
  const allSongsRef = useRef<Song[]>(allSongs);
  const roomRef = useRef<RoomState | null>(room);

  isHostRef.current = isHost;
  allSongsRef.current = allSongs;
  roomRef.current = room;

  // Initialize HTML5 Audio Element
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const audio = new Audio();
    audio.preload = 'auto';
    audioRef.current = audio;

    const savedVolume = localStorage.getItem('random_radio_volume');
    if (savedVolume !== null) {
      const v = parseFloat(savedVolume);
      if (!isNaN(v)) {
        audio.volume = v;
        setVolumeState(v);
      }
    }

    return () => {
      audio.pause();
      audio.src = '';
      audioRef.current = null;
    };
  }, []);

  // Sync with Room Playback State whenever updated from Firebase / Broadcast
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !room || !room.playback) return;

    const { songId, startedAt, position, isPlaying: roomIsPlaying, sequence } = room.playback;

    // Find song object
    const song = allSongsRef.current.find((s) => s.id === songId) || allSongsRef.current[0];
    if (!song) return;

    setCurrentSong(song);

    // Calculate expected elapsed time from server timestamp
    const now = Date.now();
    const elapsedSinceStart = roomIsPlaying ? Math.max(0, (now - startedAt) / 1000) : 0;
    const expectedTime = Math.max(0, position + elapsedSinceStart);

    // Load song source if different
    const cleanCurrentSrc = audio.src.replace(window.location.origin, '');
    const cleanTargetSrc = song.audioUrl.replace(window.location.origin, '');

    if (cleanCurrentSrc !== cleanTargetSrc) {
      audio.src = song.audioUrl;
      audio.load();
    }

    // Sequence check & drift correction
    lastSequenceRef.current = sequence;

    if (roomIsPlaying) {
      const drift = Math.abs(audio.currentTime - expectedTime);
      if (drift > 0.5 || audio.paused) {
        audio.currentTime = expectedTime;
      }
      if (audio.paused && hasStartedAudio) {
        audio.play().catch(() => {});
      }
      setIsPlaying(true);
    } else {
      audio.currentTime = position;
      audio.pause();
      setIsPlaying(false);
    }
  }, [room, hasStartedAudio]);

  // Periodic Drift Check (every 2.5 seconds)
  useEffect(() => {
    const interval = setInterval(() => {
      const audio = audioRef.current;
      const r = roomRef.current;
      if (!audio || !r || !r.playback || !r.playback.isPlaying || !hasStartedAudio) return;

      const now = Date.now();
      const elapsed = Math.max(0, (now - r.playback.startedAt) / 1000);
      const targetTime = r.playback.position + elapsed;

      const drift = Math.abs(audio.currentTime - targetTime);
      // If drift is > 500ms, gently seek
      if (drift > 0.5) {
        audio.currentTime = Math.min(audio.duration || targetTime, targetTime);
      }
    }, 2500);

    return () => clearInterval(interval);
  }, [hasStartedAudio]);

  // Audio Event Listeners
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
    };

    const onLoadedMetadata = () => {
      setDuration(audio.duration || 0);
    };

    const onWaiting = () => {
      setIsBuffering(true);
    };

    const onPlaying = () => {
      setIsBuffering(false);
      setIsPlaying(true);
    };

    const onEnded = () => {
      // If user is Host, trigger authoritative transition to next track
      if (isHostRef.current && roomRef.current) {
        const remaining = allSongsRef.current.filter((s) => s.id !== currentSong?.id);
        const randomFallback = remaining[Math.floor(Math.random() * remaining.length)] || allSongsRef.current[0];
        transitionToNextSong(roomRef.current.metadata.code, randomFallback.id, randomFallback.title);
      }
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('ended', onEnded);
    };
  }, [currentSong]);

  // Unlock Audio on User Click
  const startRoomAudio = useCallback(() => {
    setHasStartedAudio(true);
    const audio = audioRef.current;
    if (audio) {
      if (room?.playback?.isPlaying) {
        audio.play().catch(console.warn);
      }
    }
  }, [room]);

  // Room Playback Actions (Host or Allowed Participants)
  const togglePlay = useCallback(async () => {
    if (!room || !canControl) return;
    const audio = audioRef.current;
    const currentPos = audio ? audio.currentTime : currentTime;

    if (isPlaying) {
      await updatePlayback(room.metadata.code, {
        isPlaying: false,
        position: currentPos,
        startedAt: Date.now(),
      });
    } else {
      await updatePlayback(room.metadata.code, {
        isPlaying: true,
        position: currentPos,
        startedAt: Date.now(),
      });
    }
  }, [canControl, currentTime, isPlaying, room]);

  const seek = useCallback(
    async (time: number) => {
      if (!room || !canControl) return;
      const audio = audioRef.current;
      if (audio) audio.currentTime = time;

      await updatePlayback(room.metadata.code, {
        position: time,
        startedAt: Date.now(),
      });
    },
    [canControl, room]
  );

  const skipNext = useCallback(async () => {
    if (!room || !canControl) return;
    const remaining = allSongsRef.current.filter((s) => s.id !== currentSong?.id);
    const randomFallback = remaining[Math.floor(Math.random() * remaining.length)] || allSongsRef.current[0];
    await transitionToNextSong(room.metadata.code, randomFallback.id, randomFallback.title);
  }, [canControl, currentSong, room]);

  // Volume & Mute (Local to each user)
  const setVolume = useCallback((val: number) => {
    const clamped = Math.max(0, Math.min(1, val));
    setVolumeState(clamped);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
    }
    try {
      localStorage.setItem('random_radio_volume', clamped.toString());
    } catch (e) {}
  }, []);

  const toggleMute = useCallback(() => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (audioRef.current) {
      audioRef.current.muted = nextMuted;
    }
  }, [isMuted]);

  // Media Session handlers for room mode
  const mediaSessionHandlers = useMemo(
    () => ({
      onPlay: () => {
        if (canControl) togglePlay();
      },
      onPause: () => {
        if (canControl) togglePlay();
      },
      onNext: () => {
        if (canControl) skipNext();
      },
      onPrevious: () => {},
      onSeekTo: (t: number) => {
        if (canControl) seek(t);
      },
    }),
    [canControl, togglePlay, skipNext, seek]
  );

  useMediaSession(currentSong, isPlaying, currentTime, duration, mediaSessionHandlers);

  return {
    currentSong,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    isBuffering,
    hasStartedAudio,
    startRoomAudio,
    togglePlay,
    seek,
    skipNext,
    setVolume,
    toggleMute,
  };
}
