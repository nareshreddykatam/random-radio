import { useEffect } from 'react';
import { Song } from '@/types/music';
import { getSongArtistLine } from '@/lib/catalogUtils';

interface MediaSessionHandlers {
  onPlay: () => void;
  onPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSeekTo?: (time: number) => void;
}

export function useMediaSession(
  currentSong: Song | null,
  isPlaying: boolean,
  currentTime: number,
  duration: number,
  handlers: MediaSessionHandlers
) {
  useEffect(() => {
    if (typeof window === 'undefined' || !('mediaSession' in navigator)) {
      return;
    }

    if (currentSong) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentSong.title,
        artist: getSongArtistLine(currentSong),
        album: currentSong.album || 'Random Radio Live',
        artwork: currentSong.artworkUrl
          ? [
              { src: currentSong.artworkUrl, sizes: '96x96', type: 'image/jpeg' },
              { src: currentSong.artworkUrl, sizes: '128x128', type: 'image/jpeg' },
              { src: currentSong.artworkUrl, sizes: '192x192', type: 'image/jpeg' },
              { src: currentSong.artworkUrl, sizes: '256x256', type: 'image/jpeg' },
              { src: currentSong.artworkUrl, sizes: '512x512', type: 'image/jpeg' },
            ]
          : [],
      });
    }

    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';

    try {
      navigator.mediaSession.setActionHandler('play', handlers.onPlay);
      navigator.mediaSession.setActionHandler('pause', handlers.onPause);
      navigator.mediaSession.setActionHandler('nexttrack', handlers.onNext);
      navigator.mediaSession.setActionHandler('previoustrack', handlers.onPrevious);

      if (handlers.onSeekTo) {
        navigator.mediaSession.setActionHandler('seekto', (details) => {
          if (details.seekTime !== undefined) {
            handlers.onSeekTo?.(details.seekTime);
          }
        });
      }
    } catch (e) {
      console.warn('Error configuring Media Session action handlers:', e);
    }

    return () => {
      try {
        navigator.mediaSession.setActionHandler('play', null);
        navigator.mediaSession.setActionHandler('pause', null);
        navigator.mediaSession.setActionHandler('nexttrack', null);
        navigator.mediaSession.setActionHandler('previoustrack', null);
        navigator.mediaSession.setActionHandler('seekto', null);
      } catch (e) {
        // cleanup ignore
      }
    };
  }, [currentSong, isPlaying, handlers]);

  // Update position state for lockscreen timeline
  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      'mediaSession' in navigator &&
      'setPositionState' in navigator.mediaSession &&
      duration > 0 &&
      !isNaN(currentTime)
    ) {
      try {
        navigator.mediaSession.setPositionState({
          duration: Math.max(0, duration),
          playbackRate: 1,
          position: Math.min(Math.max(0, currentTime), duration),
        });
      } catch (e) {
        // ignore position state unsupported details
      }
    }
  }, [currentTime, duration]);
}
