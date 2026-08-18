import { useState, useEffect, useCallback } from 'react';
import { Song, PlayHistoryItem } from '@/types/music';

const RECENTLY_PLAYED_KEY = 'random_radio_recently_played';
const MAX_HISTORY_ITEMS = 50;

export function useRecentlyPlayed() {
  const [recentlyPlayed, setRecentlyPlayed] = useState<PlayHistoryItem[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(RECENTLY_PLAYED_KEY);
      if (stored) {
        setRecentlyPlayed(JSON.parse(stored));
      }
    } catch (e) {
      console.error('Failed to read recently played history:', e);
    } finally {
      setIsLoaded(true);
    }
  }, []);

  const addRecentlyPlayed = useCallback((song: Song) => {
    setRecentlyPlayed((prev) => {
      // Remove any existing entry for this song to avoid immediate duplicate clutter, but keep newest at top
      const filtered = prev.filter((item) => item.song.id !== song.id);
      const updated: PlayHistoryItem[] = [
        { song, playedAt: Date.now() },
        ...filtered,
      ].slice(0, MAX_HISTORY_ITEMS);

      try {
        localStorage.setItem(RECENTLY_PLAYED_KEY, JSON.stringify(updated));
      } catch (e) {
        console.error('Failed to save recently played history:', e);
      }
      return updated;
    });
  }, []);

  const clearRecentlyPlayed = useCallback(() => {
    setRecentlyPlayed([]);
    try {
      localStorage.removeItem(RECENTLY_PLAYED_KEY);
    } catch (e) {
      console.error('Failed to clear recently played history:', e);
    }
  }, []);

  return {
    recentlyPlayed,
    isLoaded,
    addRecentlyPlayed,
    clearRecentlyPlayed,
  };
}
