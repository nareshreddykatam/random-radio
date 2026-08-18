import { useState, useEffect, useCallback } from 'react';
import { Song } from '@/types/music';

const FAVORITES_STORAGE_KEY = 'random_radio_favorites';

export function useFavorites() {
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);

  // Load favorites safely on client mount to avoid hydration mismatch
  useEffect(() => {
    try {
      const stored = localStorage.getItem(FAVORITES_STORAGE_KEY);
      if (stored) {
        setFavoriteIds(JSON.parse(stored));
      }
    } catch (e) {
      console.error('Failed to read favorites from localStorage:', e);
    } finally {
      setIsLoaded(true);
    }
  }, []);

  // Save changes to localStorage
  const persistFavorites = useCallback((newIds: string[]) => {
    setFavoriteIds(newIds);
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(newIds));
    } catch (e) {
      console.error('Failed to save favorites to localStorage:', e);
    }
  }, []);

  const toggleFavorite = useCallback(
    (songId: string): boolean => {
      let isFav = false;
      setFavoriteIds((prev) => {
        let updated: string[];
        if (prev.includes(songId)) {
          updated = prev.filter((id) => id !== songId);
          isFav = false;
        } else {
          updated = [...prev, songId];
          isFav = true;
        }
        try {
          localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(updated));
        } catch (e) {
          console.error('Failed to save favorites:', e);
        }
        return updated;
      });
      return isFav;
    },
    []
  );

  const isFavorite = useCallback(
    (songId: string): boolean => {
      return favoriteIds.includes(songId);
    },
    [favoriteIds]
  );

  const getFavoriteSongs = useCallback(
    (allSongs: Song[]): Song[] => {
      return allSongs.filter((song) => favoriteIds.includes(song.id));
    },
    [favoriteIds]
  );

  return {
    favoriteIds,
    isLoaded,
    toggleFavorite,
    isFavorite,
    getFavoriteSongs,
  };
}
