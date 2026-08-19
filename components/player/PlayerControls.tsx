'use client';

import React from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Heart,
} from 'lucide-react';
import { RepeatMode } from '@/types/music';

interface PlayerControlsProps {
  isPlaying: boolean;
  isBuffering: boolean;
  isShuffle: boolean;
  repeatMode: RepeatMode;
  isFavorite: boolean;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onToggleShuffle: () => void;
  onToggleRepeat: () => void;
  onToggleFavorite: () => void;
  accentColor?: string;
  /** Compact sizing for the persistent bottom player bar. */
  compact?: boolean;
}

export function PlayerControls({
  isPlaying,
  isBuffering,
  isShuffle,
  repeatMode,
  isFavorite,
  onTogglePlay,
  onNext,
  onPrevious,
  onToggleShuffle,
  onToggleRepeat,
  onToggleFavorite,
  accentColor = '#f59e0b',
  compact = false,
}: PlayerControlsProps) {
  return (
    <div
      className={
        compact
          ? 'flex items-center justify-center gap-1 sm:gap-2.5 px-1'
          : 'flex items-center justify-center gap-3 sm:gap-6 my-3 sm:my-5 max-w-md mx-auto px-4'
      }
    >
      {/* Shuffle Button */}
      <button
        onClick={onToggleShuffle}
        aria-label={isShuffle ? 'Disable shuffle' : 'Enable shuffle'}
        title={isShuffle ? 'Shuffle enabled (click to reshuffle)' : 'Shuffle disabled'}
        className={`rounded-full transition-all relative ${
          isShuffle
            ? 'text-white bg-white/10 shadow-inner'
            : 'text-neutral-500 hover:text-neutral-300 hover:bg-white/5'
        } ${compact ? 'p-2' : 'p-2.5'}`}
      >
        <Shuffle className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
        {isShuffle && (
          <span
            className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full"
            style={{ backgroundColor: accentColor }}
          />
        )}
      </button>

      {/* Previous Button */}
      <button
        onClick={onPrevious}
        aria-label="Previous track"
        title="Previous track (Left Arrow)"
        className={`rounded-full text-neutral-300 hover:text-white hover:bg-white/10 active:scale-95 transition-all ${
          compact ? 'p-2' : 'p-2.5 sm:p-3'
        }`}
      >
        <SkipBack className={compact ? 'w-5 h-5 fill-current' : 'w-6 h-6 fill-current'} />
      </button>

      {/* Hero Play/Pause Button */}
      <button
        onClick={onTogglePlay}
        aria-label={isPlaying ? 'Pause' : 'Play'}
        title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
        className={`relative group rounded-full shadow-2xl active:scale-95 transition-all duration-200 focus:outline-none focus:ring-4 focus:ring-amber-500/30 ${
          compact ? 'p-3' : 'p-4 sm:p-5'
        }`}
        style={{
          backgroundColor: '#ffffff',
          color: '#0a0a0a',
        }}
      >
        <div
          className="absolute inset-0 rounded-full blur-md opacity-50 group-hover:opacity-80 transition-opacity"
          style={{ backgroundColor: accentColor }}
        />
        <div className="relative z-10">
          {isPlaying ? (
            <Pause className={compact ? 'w-5 h-5 fill-current' : 'w-7 h-7 sm:w-8 sm:h-8 fill-current'} />
          ) : (
            <Play className={`${compact ? 'w-5 h-5 fill-current' : 'w-7 h-7 sm:w-8 sm:h-8 fill-current translate-x-0.5'}`} />
          )}
        </div>
      </button>

      {/* Next Button */}
      <button
        onClick={onNext}
        aria-label="Next track"
        title="Next track (Right Arrow)"
        className={`rounded-full text-neutral-300 hover:text-white hover:bg-white/10 active:scale-95 transition-all ${
          compact ? 'p-2' : 'p-2.5 sm:p-3'
        }`}
      >
        <SkipForward className={compact ? 'w-5 h-5 fill-current' : 'w-6 h-6 fill-current'} />
      </button>

      {/* Favorite Heart Button */}
      <button
        onClick={onToggleFavorite}
        aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
        title={isFavorite ? 'Favorited' : 'Favorite (F)'}
        className={`rounded-full transition-all active:scale-125 ${
          isFavorite
            ? 'text-rose-500 hover:text-rose-400 bg-rose-500/10'
            : 'text-neutral-500 hover:text-rose-400 hover:bg-white/5'
        } ${compact ? 'p-2' : 'p-2.5'}`}
      >
        <Heart
          className={`transition-transform duration-200 ${compact ? 'w-4 h-4' : 'w-5 h-5'} ${
            isFavorite ? 'fill-current scale-110' : ''
          }`}
        />
      </button>

      {/* Repeat Mode Button */}
      <button
        onClick={onToggleRepeat}
        aria-label={`Repeat mode: ${repeatMode}`}
        title={`Repeat mode: ${repeatMode}`}
        className={`rounded-full transition-all relative ${
          repeatMode !== 'off'
            ? 'text-white bg-white/10 shadow-inner'
            : 'text-neutral-500 hover:text-neutral-300 hover:bg-white/5'
        } ${compact ? 'p-2' : 'p-2.5'}`}
      >
        {repeatMode === 'one' ? (
          <Repeat1 className={compact ? 'w-4 h-4 text-amber-400' : 'w-5 h-5 text-amber-400'} />
        ) : (
          <Repeat className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
        )}
        {repeatMode !== 'off' && (
          <span
            className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full"
            style={{ backgroundColor: accentColor }}
          />
        )}
      </button>
    </div>
  );
}
