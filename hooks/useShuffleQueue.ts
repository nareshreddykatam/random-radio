import { useState, useCallback, useRef } from 'react';
import { Song, ActiveFilter } from '@/types/music';
import { filterSongs } from '@/lib/catalogUtils';

// ─────────────────────────────────────────────────────────────────────────────
// Fisher-Yates shuffle
// ─────────────────────────────────────────────────────────────────────────────

export function shuffleArray<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generates a new shuffled cycle ensuring the first item ≠ lastPlayedId (if len > 1)
 */
export function generateShuffledCycle(songs: Song[], lastPlayedId?: string | null): Song[] {
  if (songs.length === 0) return [];
  if (songs.length === 1) return [...songs];

  const shuffled = shuffleArray(songs);

  if (lastPlayedId && shuffled[0].id === lastPlayedId && shuffled.length > 1) {
    const swapIndex = shuffled.length > 2
      ? 1 + Math.floor(Math.random() * (shuffled.length - 1))
      : 1;
    [shuffled[0], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[0]];
  }

  return shuffled;
}

// ─────────────────────────────────────────────────────────────────────────────
// Interface
// ─────────────────────────────────────────────────────────────────────────────

export interface UseShuffleQueueReturn {
  queue: Song[];
  currentIndex: number;
  currentSong: Song | null;
  history: Song[];
  getNextTrack: () => Song | null;
  getPreviousTrack: () => Song | null;
  jumpToTrack: (songId: string) => Song | null;
  removeFromQueue: (songId: string) => void;
  reshuffleQueue: () => void;
  initializeQueue: (allSongs: Song[], filters: ActiveFilter[], startSongId?: string) => Song | null;
  applyFilters: (allSongs: Song[], filters: ActiveFilter[]) => Song | null;
  clearQueue: () => void;
}

// ─────────────────────────────────────────────────────────────────────────────
// Hook
// ─────────────────────────────────────────────────────────────────────────────

export function useShuffleQueue(allSongs: Song[]): UseShuffleQueueReturn {
  const [queue, setQueue] = useState<Song[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const [history, setHistory] = useState<Song[]>([]);

  const queueRef = useRef<Song[]>([]);
  const currentIndexRef = useRef<number>(-1);
  const historyRef = useRef<Song[]>([]);
  const allSongsRef = useRef<Song[]>(allSongs);
  const activeFiltersRef = useRef<ActiveFilter[]>([]);

  allSongsRef.current = allSongs;
  queueRef.current = queue;
  currentIndexRef.current = currentIndex;
  historyRef.current = history;

  const currentSong =
    currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;

  // Get eligible songs using ActiveFilter[] logic
  const getEligibleSongs = useCallback((songs: Song[], filters: ActiveFilter[]): Song[] => {
    return filterSongs(songs, filters);
  }, []);

  // Initialize or reset queue
  const initializeQueue = useCallback(
    (songs: Song[], filters: ActiveFilter[], startSongId?: string): Song | null => {
      activeFiltersRef.current = filters;
      const eligible = getEligibleSongs(songs, filters);

      if (eligible.length === 0) {
        setQueue([]);
        setCurrentIndex(-1);
        return null;
      }

      let initialCycle: Song[];

      if (startSongId) {
        const specific = eligible.find((s) => s.id === startSongId);
        if (specific) {
          const others = shuffleArray(eligible.filter((s) => s.id !== startSongId));
          initialCycle = [specific, ...others];
        } else {
          initialCycle = generateShuffledCycle(eligible, null);
        }
      } else {
        initialCycle = generateShuffledCycle(eligible, null);
      }

      queueRef.current = initialCycle;
      currentIndexRef.current = 0;
      setQueue(initialCycle);
      setCurrentIndex(0);
      return initialCycle[0] ?? null;
    },
    [getEligibleSongs]
  );

  // Advance to next track
  const getNextTrack = useCallback((): Song | null => {
    const currentQ = queueRef.current;
    const currentIdx = currentIndexRef.current;
    const currentTrack =
      currentIdx >= 0 && currentIdx < currentQ.length ? currentQ[currentIdx] : null;

    if (currentTrack) {
      const newHistory = [...historyRef.current, currentTrack];
      historyRef.current = newHistory;
      setHistory(newHistory);
    }

    const eligible = getEligibleSongs(allSongsRef.current, activeFiltersRef.current);
    if (eligible.length === 0) return null;

    const nextIdx = currentIdx + 1;
    if (nextIdx < currentQ.length) {
      currentIndexRef.current = nextIdx;
      setCurrentIndex(nextIdx);
      return currentQ[nextIdx];
    }

    // Cycle exhausted — generate new
    const lastId = currentTrack?.id ?? null;
    const newCycle = generateShuffledCycle(eligible, lastId);
    const updatedQ = [...currentQ, ...newCycle];
    queueRef.current = updatedQ;
    currentIndexRef.current = nextIdx;
    setQueue(updatedQ);
    setCurrentIndex(nextIdx);
    return newCycle[0] ?? null;
  }, [getEligibleSongs]);

  // Previous track from history
  const getPreviousTrack = useCallback((): Song | null => {
    const hist = [...historyRef.current];
    if (hist.length === 0) {
      if (currentIndexRef.current > 0) {
        const prevIdx = currentIndexRef.current - 1;
        currentIndexRef.current = prevIdx;
        setCurrentIndex(prevIdx);
        return queueRef.current[prevIdx];
      }
      return currentSong;
    }

    const prevTrack = hist.pop()!;
    historyRef.current = hist;
    setHistory(hist);

    const currentQ = [...queueRef.current];
    const currentIdx = currentIndexRef.current;

    if (currentIdx > 0 && currentQ[currentIdx - 1]?.id === prevTrack.id) {
      currentIndexRef.current = currentIdx - 1;
      setCurrentIndex(currentIdx - 1);
      return prevTrack;
    }

    currentQ.splice(Math.max(0, currentIdx), 0, prevTrack);
    queueRef.current = currentQ;
    setQueue(currentQ);
    return prevTrack;
  }, [currentSong]);

  // Jump to specific track
  const jumpToTrack = useCallback((songId: string): Song | null => {
    const currentQ = [...queueRef.current];
    const currentIdx = currentIndexRef.current;
    const targetIdx = currentQ.findIndex((s) => s.id === songId);

    if (targetIdx !== -1) {
      if (currentIdx >= 0 && currentIdx < currentQ.length) {
        const newHist = [...historyRef.current, currentQ[currentIdx]];
        historyRef.current = newHist;
        setHistory(newHist);
      }
      currentIndexRef.current = targetIdx;
      setCurrentIndex(targetIdx);
      return currentQ[targetIdx];
    }

    const song = allSongsRef.current.find((s) => s.id === songId);
    if (song) {
      if (currentIdx >= 0 && currentIdx < currentQ.length) {
        const newHist = [...historyRef.current, currentQ[currentIdx]];
        historyRef.current = newHist;
        setHistory(newHist);
      }
      const insertIdx = currentIdx + 1;
      currentQ.splice(insertIdx, 0, song);
      queueRef.current = currentQ;
      currentIndexRef.current = insertIdx;
      setQueue(currentQ);
      setCurrentIndex(insertIdx);
      return song;
    }

    return null;
  }, []);

  // Remove upcoming track
  const removeFromQueue = useCallback((songId: string) => {
    const currentQ = [...queueRef.current];
    const currentIdx = currentIndexRef.current;
    const targetIdx = currentQ.findIndex((s, idx) => s.id === songId && idx > currentIdx);
    if (targetIdx !== -1) {
      currentQ.splice(targetIdx, 1);
      queueRef.current = currentQ;
      setQueue(currentQ);
    }
  }, []);

  // Reshuffle upcoming
  const reshuffleQueue = useCallback(() => {
    const currentQ = [...queueRef.current];
    const currentIdx = currentIndexRef.current;
    if (currentIdx === -1 || currentIdx >= currentQ.length - 1) return;
    const played = currentQ.slice(0, currentIdx + 1);
    const upcoming = shuffleArray(currentQ.slice(currentIdx + 1));
    const newQ = [...played, ...upcoming];
    queueRef.current = newQ;
    setQueue(newQ);
  }, []);

  // Apply filter change — keep current song if still eligible
  const applyFilters = useCallback(
    (songs: Song[], filters: ActiveFilter[]): Song | null => {
      activeFiltersRef.current = filters;
      const eligible = getEligibleSongs(songs, filters);

      if (eligible.length === 0) {
        setQueue([]);
        setCurrentIndex(-1);
        return null;
      }

      const currentTrack = queueRef.current[currentIndexRef.current];
      const isCurrentInFilter = currentTrack && eligible.some((s) => s.id === currentTrack.id);

      if (isCurrentInFilter) {
        const others = shuffleArray(eligible.filter((s) => s.id !== currentTrack.id));
        const newQ = [currentTrack, ...others];
        queueRef.current = newQ;
        currentIndexRef.current = 0;
        setQueue(newQ);
        setCurrentIndex(0);
        return currentTrack;
      } else {
        const newCycle = generateShuffledCycle(eligible, null);
        queueRef.current = newCycle;
        currentIndexRef.current = 0;
        setQueue(newCycle);
        setCurrentIndex(0);
        return newCycle[0] ?? null;
      }
    },
    [getEligibleSongs]
  );

  const clearQueue = useCallback(() => {
    setQueue([]);
    setCurrentIndex(-1);
    setHistory([]);
    queueRef.current = [];
    currentIndexRef.current = -1;
    historyRef.current = [];
  }, []);

  return {
    queue,
    currentIndex,
    currentSong,
    history,
    getNextTrack,
    getPreviousTrack,
    jumpToTrack,
    removeFromQueue,
    reshuffleQueue,
    initializeQueue,
    applyFilters,
    clearQueue,
  };
}
