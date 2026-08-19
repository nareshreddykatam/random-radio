'use client';

import React from 'react';
import { Song, ActiveFilter } from '@/types/music';
import { getSongArtistLine, getSongSubtitleLine } from '@/lib/catalogUtils';

interface TrackInfoProps {
  currentSong: Song | null;
  isPlaying: boolean;
  activeFilters?: ActiveFilter[];
  onFilterClick?: (dimension: ActiveFilter['dimension'], value: string) => void;
}

export function TrackInfo({ currentSong, isPlaying, activeFilters = [], onFilterClick }: TrackInfoProps) {
  if (!currentSong) {
    return (
      <div className="text-center my-4 px-4">
        <h2 className="text-xl sm:text-2xl font-bold text-neutral-300">Ready to Tune In</h2>
        <p className="text-neutral-500 text-sm mt-1">
          Add songs to your library, then click Start Radio
        </p>
      </div>
    );
  }

  const artistLine = getSongArtistLine(currentSong);
  const subtitleLine = getSongSubtitleLine(currentSong);

  return (
    <div className="text-center my-2 sm:my-4 max-w-md mx-auto px-4">

      {/* Badges row */}
      <div className="flex items-center justify-center gap-2 mb-2 flex-wrap">
        {/* Language badge */}
        {currentSong.language && (
          <button
            onClick={() => onFilterClick?.('language', currentSong.language!)}
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/10 hover:bg-white/15 text-neutral-200 border border-white/10 transition-colors"
          >
            {currentSong.language}
          </button>
        )}

        {/* Genre badge */}
        {currentSong.genre && (
          <button
            onClick={() => onFilterClick?.('genre', currentSong.genre!)}
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-white/8 hover:bg-white/12 text-neutral-300 border border-white/8 transition-colors"
          >
            {currentSong.genre}
          </button>
        )}

        {/* Year */}
        {currentSong.year && (
          <span className="text-[11px] font-mono text-neutral-400">{currentSong.year}</span>
        )}

        {/* ON AIR */}
        {isPlaying && (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400 bg-emerald-950/40 px-2 py-0.5 rounded-full border border-emerald-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            ON AIR
          </span>
        )}
      </div>

      {/* Movie */}
      {currentSong.movie && (
        <button
          onClick={() => onFilterClick?.('movie', currentSong.movie!)}
          className="block mx-auto mb-1 text-[12px] font-semibold text-amber-400/80 hover:text-amber-400 transition-colors tracking-wide uppercase"
        >
          {currentSong.movie}
        </button>
      )}

      {/* Song Title */}
      <h2
        className="text-xl sm:text-2xl md:text-3xl font-extrabold text-white tracking-tight line-clamp-1 transition-colors"
        title={currentSong.title}
      >
        {currentSong.title}
      </h2>

      {/* Singers / Director line */}
      <p className="text-sm sm:text-base text-neutral-300 font-medium mt-1 line-clamp-1">
        {artistLine}
      </p>

      {/* Music directors clickable */}
      {currentSong.musicDirectors && currentSong.musicDirectors.length > 0 && (
        <div className="flex items-center justify-center gap-1.5 mt-0.5 flex-wrap">
          <span className="text-[11px] text-neutral-500">Music:</span>
          {currentSong.musicDirectors.map((d) => (
            <button
              key={d}
              onClick={() => onFilterClick?.('musicDirector', d)}
              className="text-[11px] text-neutral-400 hover:text-amber-400 transition-colors font-medium"
            >
              {d}
            </button>
          ))}
        </div>
      )}

      {/* Heroes row */}
      {currentSong.heroes && currentSong.heroes.length > 0 && (
        <div className="flex items-center justify-center gap-1.5 mt-0.5 flex-wrap">
          {currentSong.heroes.map((h) => (
            <button
              key={h}
              onClick={() => onFilterClick?.('hero', h)}
              className="text-[11px] text-neutral-500 hover:text-neutral-300 transition-colors"
            >
              {h}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
