import { useEffect, useRef, useState } from 'react';
import {
  isPresenceAvailable,
  startPresenceSession,
  stopPresenceSession,
  subscribeActiveListeners,
  subscribeConnectionState,
  updatePresenceSession,
} from '@/lib/presence';
import type { PresencePage } from '@/lib/presenceCore';

export type ListenerStatus = 'idle' | 'available' | 'unavailable';

export interface UseActiveListenersOptions {
  isPlaying: boolean;
  currentSongId?: string;
  roomCode?: string | null;
  page?: PresencePage;
  enabled?: boolean;
}

/**
 * Real-time "X listening now" presence.
 *
 * - Starts one presence session per mounted consumer (one per open tab) keyed
 *   by the anonymous uid, so N tabs for the same user still count as ONE
 *   unique listener.
 * - Subscribes to the global /presence snapshot and re-emits the count as
 *   users come/go (and on a local timer so stale users fall off).
 * - Never throws or blocks playback when Firebase/auth is unavailable — it
 *   reports `listenerStatus: 'unavailable'` so the UI can say so gracefully.
 */
export function useActiveListeners({
  isPlaying,
  currentSongId,
  roomCode,
  page = 'radio',
  enabled = true,
}: UseActiveListenersOptions) {
  const [activeListenerCount, setActiveListenerCount] = useState(0);
  const [sessionStarted, setSessionStarted] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [listenerStatus, setListenerStatus] = useState<ListenerStatus>('idle');

  const infoRef = useRef({ isPlaying, currentSongId, roomCode, page });
  infoRef.current = { isPlaying, currentSongId, roomCode, page };

  // Report unavailability immediately when RTDB isn't configured.
  useEffect(() => {
    if (!isPresenceAvailable()) setListenerStatus('unavailable');
  }, []);

  // Start/stop the presence session + count subscription when toggled.
  useEffect(() => {
    if (!enabled) {
      setSessionStarted(false);
      setListenerStatus('idle');
      return;
    }

    let disposed = false;
    let stopSession: (() => void) | null = null;

    const unsubscribeConnection = subscribeConnectionState(setIsConnected);
    const unsubscribeCount = subscribeActiveListeners((count) => {
      if (!disposed) setActiveListenerCount(count);
    });

    startPresenceSession(infoRef.current).then((result) => {
      if (disposed) {
        result.stop();
        return;
      }
      if (result.ok) {
        stopSession = result.stop;
        setSessionStarted(true);
        setListenerStatus('available');
      } else {
        setListenerStatus('unavailable');
      }
    });

    return () => {
      disposed = true;
      unsubscribeConnection();
      unsubscribeCount();
      if (stopSession) stopSession();
      else void stopPresenceSession();
      setSessionStarted(false);
    };
  }, [enabled]);

  // Push state changes (play/pause, current song, room) to the session.
  useEffect(() => {
    if (!enabled || !sessionStarted) return;
    void updatePresenceSession(infoRef.current);
  }, [enabled, sessionStarted, isPlaying, currentSongId, roomCode, page]);

  return {
    activeListenerCount,
    isOnline: sessionStarted && isConnected,
    listenerStatus,
  };
}