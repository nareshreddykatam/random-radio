'use client';

import React from 'react';
import { ListMusic } from 'lucide-react';
import { Song, RepeatMode } from '@/types/music';
import { getSongArtistLine } from '@/lib/catalogUtils';
import { ProgressBar } from './ProgressBar';
import { PlayerControls } from './PlayerControls';
import { VolumeControl } from './VolumeControl';

interface BottomPlayerBarProps {
  currentSong: Song | null;
  isPlaying: boolean;
  isBuffering: boolean;
  isShuffle: boolean;
  repeatMode: RepeatMode;
  isFavorite: boolean;
  currentTime: number;
  duration: number;
  bufferedTime: number;
  volume: number;
  isMuted: boolean;
  upcomingCount: number;
  accentColor?: string;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onToggleShuffle: () => void;
  onToggleRepeat: () => void;
  onToggleFavorite: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
  onOpenQueue: () => void;
}

export function BottomPlayerBar({
  currentSong,
  isPlaying,
  isBuffering,
  isShuffle,
  repeatMode,
  isFavorite,
  currentTime,
  duration,
  bufferedTime,
  volume,
  isMuted,
  upcomingCount,
  accentColor = '#f59e0b',
  onTogglePlay,
  onNext,
  onPrevious,
  onToggleShuffle,
  onToggleRepeat,
  onToggleFavorite,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onOpenQueue,
}: BottomPlayerBarProps) {
  const subtitle = currentSong
    ? currentSong.movie || getSongArtistLine(currentSong)
    : undefined;

  return (
    <div className="relative z-30 w-full border-t border-white/10 bg-neutral-950/85 backdrop-blur-md px-3 sm:px-6 py-2 select-none">
      <div className="max-w-5xl mx-auto">
        {/* Progress */}
        <div className="mx-auto max-w-3xl">
          <ProgressBar
            currentTime={currentTime}
            duration={duration}
            bufferedTime={bufferedTime}
            onSeek={onSeek}
            accentColor={accentColor}
          />
        </div>

        {/* Controls row */}
        <div className="flex items-center justify-between gap-2">
          {/* Compact track info */}
          <div className="min-w-0 flex-1 basis-1/4">
            {currentSong ? (
              <div className="min-w-0 pr-2">
                <p className="text-xs font-bold text-white truncate" title={currentSong.title}>
                  {currentSong.title}
                </p>
                <p className="text-[10px] text-neutral-400 truncate">{subtitle || 'Unknown'}</p>
              </div>
            ) : (
              <p className="text-xs text-neutral-500">No song loaded</p>
            )}
          </div>

          {/* Center controls */}
          <div className="flex-1 basis-1/2">
            <PlayerControls
              isPlaying={isPlaying}
              isBuffering={isBuffering}
              isShuffle={isShuffle}
              repeatMode={repeatMode}
              isFavorite={isFavorite}
              onTogglePlay={onTogglePlay}
              onNext={onNext}
              onPrevious={onPrevious}
              onToggleShuffle={onToggleShuffle}
              onToggleRepeat={onToggleRepeat}
              onToggleFavorite={onToggleFavorite}
              accentColor={accentColor}
              compact
            />
          </div>

          {/* Right options */}
          <div className="flex-1 basis-1/4 min-w-0 flex items-center justify-end gap-2">
            <div className="hidden md:block w-36">
              <VolumeControl
                volume={volume}
                isMuted={isMuted}
                onVolumeChange={onVolumeChange}
                onToggleMute={onToggleMute}
                accentColor={accentColor}
              />
            </div>
            <button
              onClick={onOpenQueue}
              className="text-xs text-neutral-400 hover:text-white transition-colors font-medium flex items-center gap-1.5 py-1.5 px-2.5 rounded-lg hover:bg-white/5"
            >
              <ListMusic className="w-4 h-4" />
              <span className="hidden sm:inline">Queue</span>
              <span className="font-mono text-amber-300">{upcomingCount}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}