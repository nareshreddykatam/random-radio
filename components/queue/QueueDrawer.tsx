'use client';

import React from 'react';
import { X, Shuffle, ListMusic, Music, Sparkles } from 'lucide-react';
import { Song } from '@/types/music';
import { QueueItem } from './QueueItem';
import { formatTime } from '@/lib/utils';

interface QueueDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  queue: Song[];
  currentIndex: number;
  currentSong: Song | null;
  isPlaying: boolean;
  onPlaySong: (songId: string) => void;
  onRemoveSong: (songId: string) => void;
  onReshuffle: () => void;
  accentColor?: string;
}

export function QueueDrawer({
  isOpen,
  onClose,
  queue,
  currentIndex,
  currentSong,
  isPlaying,
  onPlaySong,
  onRemoveSong,
  onReshuffle,
  accentColor = '#f59e0b',
}: QueueDrawerProps) {
  if (!isOpen) return null;

  const upcomingSongs = queue.slice(currentIndex + 1);
  const totalUpcomingSeconds = upcomingSongs.reduce((acc, s) => acc + (s.duration || 0), 0);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Panel */}
      <div className="relative z-10 w-full max-w-md h-full bg-neutral-950/95 border-l border-white/10 p-5 sm:p-6 flex flex-col shadow-2xl overflow-hidden backdrop-blur-xl animate-in slide-in-from-right duration-300">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/10 text-white">
              <ListMusic className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Playback Queue</h3>
              <p className="text-xs text-neutral-400 font-mono">
                {upcomingSongs.length} upcoming • {formatTime(totalUpcomingSeconds)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onReshuffle}
              title="Reshuffle upcoming tracks"
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 hover:text-white transition-all flex items-center gap-1.5 text-xs"
            >
              <Shuffle className="w-4 h-4 text-amber-400" />
              <span className="hidden sm:inline">Reshuffle</span>
            </button>

            <button
              onClick={onClose}
              aria-label="Close queue"
              className="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Queue Content */}
        <div className="flex-1 overflow-y-auto no-scrollbar py-4 space-y-6">
          {/* NOW PLAYING SECTION */}
          {currentSong && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-mono uppercase tracking-widest text-amber-400 font-bold flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
                  Now Playing
                </span>
              </div>
              <QueueItem
                song={currentSong}
                index={currentIndex}
                isCurrent={true}
                isPlaying={isPlaying}
                onPlay={() => onPlaySong(currentSong.id)}
                accentColor={accentColor}
              />
            </div>
          )}

          {/* UP NEXT SECTION */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-mono uppercase tracking-widest text-neutral-400 font-semibold">
                Up Next (Randomized Queue)
              </span>
              <span className="text-[11px] text-neutral-500 font-mono">
                Auto-refills when ended
              </span>
            </div>

            {upcomingSongs.length > 0 ? (
              <div className="space-y-1.5">
                {upcomingSongs.map((song, i) => (
                  <QueueItem
                    key={`${song.id}-${currentIndex + 1 + i}`}
                    song={song}
                    index={currentIndex + 1 + i}
                    isCurrent={false}
                    isPlaying={false}
                    onPlay={() => onPlaySong(song.id)}
                    onRemove={() => onRemoveSong(song.id)}
                    accentColor={accentColor}
                  />
                ))}
              </div>
            ) : (
              <div className="p-8 text-center border border-dashed border-white/10 rounded-2xl bg-white/5">
                <Sparkles className="w-8 h-8 text-neutral-500 mx-auto mb-2 animate-pulse" />
                <p className="text-sm font-medium text-neutral-300">
                  Refilling continuous queue...
                </p>
                <p className="text-xs text-neutral-500 mt-1">
                  Next cycle will be automatically randomized without repeats!
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Footer info */}
        <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs text-neutral-400">
          <span>Continuous Loop Active</span>
          <span className="font-mono text-neutral-500">Random Radio Engine v1.0</span>
        </div>
      </div>
    </div>
  );
}
