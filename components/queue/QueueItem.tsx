'use client';

import React from 'react';
import Image from 'next/image';
import { Play, Trash2, Music2 } from 'lucide-react';
import { Song } from '@/types/music';
import { formatTime } from '@/lib/utils';
import { getSongArtistLine, getSongSubtitleLine } from '@/lib/catalogUtils';
import { AudioVisualizer } from '../player/AudioVisualizer';

interface QueueItemProps {
  song: Song;
  index: number;
  isCurrent: boolean;
  isPlaying: boolean;
  onPlay: () => void;
  onRemove?: () => void;
  accentColor?: string;
}

export function QueueItem({
  song,
  index,
  isCurrent,
  isPlaying,
  onPlay,
  onRemove,
  accentColor = '#f59e0b',
}: QueueItemProps) {
  return (
    <div
      className={`group relative flex items-center justify-between p-2.5 rounded-xl transition-all ${
        isCurrent
          ? 'bg-white/15 border border-white/20 shadow-md'
          : 'bg-white/5 hover:bg-white/10 border border-transparent hover:border-white/10'
      }`}
    >
      {/* Left: Index & Artwork & Info */}
      <div
        className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer"
        onClick={onPlay}
      >
        {/* Index number or Play icon */}
        <div className="w-6 text-center text-xs font-mono text-neutral-400 group-hover:hidden">
          {isCurrent && isPlaying ? (
            <div className="w-4 h-4 mx-auto">
              <AudioVisualizer isPlaying={true} isBuffering={false} barCount={4} accentColor={accentColor} />
            </div>
          ) : (
            <span>{index < 9 ? `0${index + 1}` : index + 1}</span>
          )}
        </div>
        <div className="w-6 text-center hidden group-hover:block text-white">
          <Play className="w-4 h-4 mx-auto fill-current" />
        </div>

        {/* Thumbnail Artwork */}
        <div className="relative w-10 h-10 rounded-lg overflow-hidden flex-shrink-0 bg-neutral-800">
          {song.artworkUrl ? (
            <Image
              src={song.artworkUrl}
              alt={song.title}
              fill
              sizes="40px"
              className="object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Music2 className="w-5 h-5 text-neutral-500" />
            </div>
          )}
        </div>

        {/* Song & Artist */}
        <div className="min-w-0 flex-1">
          <h4
            className={`text-sm font-semibold truncate ${
              isCurrent ? 'text-amber-300' : 'text-white group-hover:text-neutral-200'
            }`}
          >
            {song.title}
          </h4>
          <p className="text-xs text-neutral-400 truncate">
            {getSongArtistLine(song)} • <span className="text-neutral-500">{getSongSubtitleLine(song)}</span>
          </p>
        </div>
      </div>

      {/* Right: Duration & Actions */}
      <div className="flex items-center gap-2 pl-2">
        <span className="text-xs font-mono text-neutral-400">
          {formatTime(song.duration ?? 0)}
        </span>

        {onRemove && !isCurrent && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            aria-label={`Remove ${song.title} from queue`}
            className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-neutral-400 hover:text-rose-400 hover:bg-white/10 transition-all"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
