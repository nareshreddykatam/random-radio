'use client';

import React, { useMemo, useState } from 'react';
import { Radio, Play, Sparkles, Headphones, Globe, Music2, User, Film, PlusCircle } from 'lucide-react';
import { Song, ActiveFilter, FilterDimension } from '@/types/music';
import { getLanguages, getMusicDirectors, getHeroes, getMovies } from '@/lib/catalogUtils';

interface StartRadioOverlayProps {
  onStart: (filters: ActiveFilter[]) => void;
  allSongs: Song[];
  accentColor?: string;
  onAddSong?: () => void;
}

interface Chip {
  dimension: FilterDimension;
  value: string;
}

export function StartRadioOverlay({
  onStart,
  allSongs,
  accentColor = '#f59e0b',
  onAddSong,
}: StartRadioOverlayProps) {
  const [selected, setSelected] = useState<Chip | null>(null);

  const languages = useMemo(() => getLanguages(allSongs), [allSongs]);
  const musicDirectors = useMemo(() => getMusicDirectors(allSongs), [allSongs]);
  const heroes = useMemo(() => getHeroes(allSongs), [allSongs]);
  const movies = useMemo(() => getMovies(allSongs), [allSongs]);

  const isSelected = (c: Chip) =>
    selected?.dimension === c.dimension && selected.value === c.value;

  const selectChip = (c: Chip) => setSelected((prev) => (prev && isSelected(c) ? null : c));

  const renderChips = (label: string, Icon: React.ReactNode, items: string[], dimension: FilterDimension) => {
    if (items.length === 0) return null;
    return (
      <div className="mb-4">
        <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 mb-1.5 flex items-center gap-1">
          {Icon}
          {label}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {items.slice(0, 20).map((value) => (
            <button
              key={value}
              onClick={() => selectChip({ dimension, value })}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-all ${
                isSelected({ dimension, value })
                  ? 'text-neutral-950 font-bold shadow-lg scale-105'
                  : 'text-neutral-300 bg-white/5 hover:bg-white/10 hover:text-white border border-white/10'
              }`}
              style={{
                backgroundColor: isSelected({ dimension, value }) ? accentColor : undefined,
                borderColor: isSelected({ dimension, value }) ? accentColor : undefined,
              }}
            >
              {value}
            </button>
          ))}
        </div>
      </div>
    );
  };

  const handleStart = () => {
    const filters: ActiveFilter[] = selected ? [{ dimension: selected.dimension, value: selected.value }] : [];
    onStart(filters);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6 bg-neutral-950/80 backdrop-blur-xl overflow-y-auto">
      {/* Background ambient lighting */}
      <div
        className="absolute w-[300px] sm:w-[500px] h-[300px] sm:h-[500px] rounded-full blur-[120px] opacity-30 animate-pulse-slow pointer-events-none"
        style={{ backgroundColor: accentColor }}
      />

      <div className="relative z-10 max-w-lg w-full text-center px-6 py-8 sm:py-10 rounded-3xl bg-neutral-900/90 border border-white/10 shadow-2xl backdrop-blur-2xl my-6">
        {/* Animated Radio Beacon */}
        <div className="relative w-20 h-20 mx-auto mb-5 flex items-center justify-center rounded-3xl bg-white/10 border border-white/15 shadow-xl">
          <Radio className="w-10 h-10 text-white" />
          <span
            className="absolute -top-1 -right-1 w-4 h-4 rounded-full animate-ping opacity-75"
            style={{ backgroundColor: accentColor }}
          />
          <span
            className="absolute -top-1 -right-1 w-4 h-4 rounded-full border-2 border-neutral-900"
            style={{ backgroundColor: accentColor }}
          />
        </div>

        {/* Title & Tagline */}
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-semibold uppercase tracking-widest text-amber-300 bg-amber-500/10 border border-amber-500/20 mb-3">
          <Headphones className="w-3.5 h-3.5" />
          Indian Music Radio
        </div>

        <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
          RANDOM RADIO
        </h1>

        <p className="text-sm sm:text-base text-neutral-400 mt-2 mb-5 max-w-sm mx-auto leading-relaxed">
          Continuous shuffled playback from your own library. Pick a mood, language, or artist to tune in.
        </p>

        {/* Dynamic category chips */}
        {allSongs.length > 0 ? (
          <div className="mb-6">
            <div className="mb-4">
              <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 mb-1.5">Start with</p>
              <button
                onClick={() => setSelected(null)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                  !selected
                    ? 'text-neutral-950 font-bold shadow-lg scale-105'
                    : 'text-neutral-300 bg-white/5 hover:bg-white/10 hover:text-white border border-white/10'
                }`}
                style={{
                  backgroundColor: !selected ? accentColor : undefined,
                  borderColor: !selected ? accentColor : undefined,
                }}
              >
                All Songs
              </button>
            </div>

            {renderChips('Languages', <Globe className="w-2.5 h-2.5" />, languages, 'language')}
            {renderChips('Music Directors', <Music2 className="w-2.5 h-2.5" />, musicDirectors, 'musicDirector')}
            {renderChips('Heroes', <User className="w-2.5 h-2.5" />, heroes, 'hero')}
            {renderChips('Movies', <Film className="w-2.5 h-2.5" />, movies, 'movie')}
          </div>
        ) : (
          <div className="mb-6 py-2">
            <p className="text-base font-bold text-white">Your Library is Empty</p>
            <p className="text-xs text-neutral-400 mt-1 max-w-xs mx-auto">
              Add your first song and build your personal music library.
            </p>
            {onAddSong && (
              <button
                onClick={onAddSong}
                className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl font-bold text-sm text-neutral-950 bg-white hover:bg-amber-100 transition-colors"
              >
                <PlusCircle className="w-4 h-4" />
                Add Your First Song
              </button>
            )}
          </div>
        )}

        {/* Hero CTA Button */}
        <button
          onClick={handleStart}
          disabled={allSongs.length === 0}
          className="group relative w-full py-4 px-8 rounded-2xl font-bold text-base text-neutral-950 bg-white hover:bg-amber-100 active:scale-[0.98] transition-all duration-200 shadow-2xl flex items-center justify-center gap-3 overflow-hidden disabled:opacity-40"
        >
          <div
            className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity blur-md"
            style={{ backgroundColor: accentColor }}
          />
          <div className="relative z-10 flex items-center gap-3">
            <Play className="w-5 h-5 fill-current translate-x-0.5 text-neutral-950" />
            <span>START RADIO</span>
            {selected && (
              <span className="relative z-10 flex items-center gap-1 px-2 py-0.5 rounded-full bg-neutral-950/10 text-neutral-800 text-[10px] font-mono">
                <Sparkles className="w-2.5 h-2.5" />
                {selected.value}
              </span>
            )}
          </div>
        </button>

        <p className="text-[11px] text-neutral-500 font-mono mt-4">
          Clicking unlocks continuous audio playback in your browser
        </p>
      </div>
    </div>
  );
}
