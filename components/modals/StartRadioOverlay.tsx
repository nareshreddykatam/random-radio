'use client';

import React, { useState } from 'react';
import { Radio, Play, Sparkles, Volume2, Music, Headphones } from 'lucide-react';
import { INITIAL_GENRES } from '@/data/mockSongs';

interface StartRadioOverlayProps {
  onStart: (genre: string) => void;
  accentColor?: string;
}

export function StartRadioOverlay({
  onStart,
  accentColor = '#f59e0b',
}: StartRadioOverlayProps) {
  const [selectedGenre, setSelectedGenre] = useState<string>('All');

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6 bg-neutral-950/80 backdrop-blur-xl">
      {/* Background ambient lighting */}
      <div
        className="absolute w-[300px] sm:w-[500px] h-[300px] sm:h-[500px] rounded-full blur-[120px] opacity-30 animate-pulse-slow pointer-events-none"
        style={{ backgroundColor: accentColor }}
      />

      <div className="relative z-10 max-w-lg w-full text-center px-6 py-10 rounded-3xl bg-neutral-900/90 border border-white/10 shadow-2xl backdrop-blur-2xl">
        {/* Animated Radio Beacon */}
        <div className="relative w-20 h-20 mx-auto mb-6 flex items-center justify-center rounded-3xl bg-white/10 border border-white/15 shadow-xl">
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
          Online Random Music Station
        </div>

        <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
          RANDOM RADIO
        </h1>

        <p className="text-sm sm:text-base text-neutral-400 mt-2 mb-6 max-w-sm mx-auto leading-relaxed">
          Continuous randomized music. Shuffled queue cycles without repeats. Indefinite live audio stream.
        </p>

        {/* Genre Selector Pills */}
        <div className="mb-8">
          <p className="text-xs font-mono uppercase tracking-wider text-neutral-500 mb-3">
            Choose starting vibe
          </p>
          <div className="flex flex-wrap items-center justify-center gap-1.5 max-h-28 overflow-y-auto no-scrollbar p-1">
            {INITIAL_GENRES.map((g) => (
              <button
                key={g}
                onClick={() => setSelectedGenre(g)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                  selectedGenre === g
                    ? 'text-neutral-950 font-bold shadow-lg scale-105'
                    : 'text-neutral-300 bg-white/5 hover:bg-white/10 hover:text-white border border-white/10'
                }`}
                style={{
                  backgroundColor: selectedGenre === g ? accentColor : undefined,
                  borderColor: selectedGenre === g ? accentColor : undefined,
                }}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        {/* Hero CTA Button */}
        <button
          onClick={() => onStart(selectedGenre)}
          className="group relative w-full py-4 px-8 rounded-2xl font-bold text-base text-neutral-950 bg-white hover:bg-amber-100 active:scale-[0.98] transition-all duration-200 shadow-2xl flex items-center justify-center gap-3 overflow-hidden"
        >
          <div
            className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity blur-md"
            style={{ backgroundColor: accentColor }}
          />
          <div className="relative z-10 flex items-center gap-3">
            <Play className="w-5 h-5 fill-current translate-x-0.5 text-neutral-950" />
            <span>START RADIO</span>
          </div>
        </button>

        <p className="text-[11px] text-neutral-500 font-mono mt-4">
          Clicking unlocks continuous audio playback in your browser
        </p>
      </div>
    </div>
  );
}
