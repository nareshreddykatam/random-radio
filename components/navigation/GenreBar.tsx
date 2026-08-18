'use client';

import React from 'react';
import { Sparkles } from 'lucide-react';
import { INITIAL_GENRES } from '@/data/mockSongs';

interface GenreBarProps {
  activeGenre: string;
  onSelectGenre: (genre: string) => void;
  accentColor?: string;
}

export function GenreBar({
  activeGenre,
  onSelectGenre,
  accentColor = '#f59e0b',
}: GenreBarProps) {
  return (
    <div className="relative z-20 w-full max-w-2xl mx-auto px-4 py-2">
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 scroll-smooth">
        {INITIAL_GENRES.map((genre) => {
          const isActive = activeGenre === genre;
          return (
            <button
              key={genre}
              onClick={() => onSelectGenre(genre)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-200 border flex items-center gap-1.5 ${
                isActive
                  ? 'text-neutral-950 shadow-lg scale-105'
                  : 'text-neutral-300 bg-white/5 hover:bg-white/10 hover:text-white border-white/10'
              }`}
              style={{
                backgroundColor: isActive ? accentColor : undefined,
                borderColor: isActive ? accentColor : undefined,
              }}
            >
              {genre === 'All' && <Sparkles className="w-3 h-3" />}
              {genre}
            </button>
          );
        })}
      </div>
    </div>
  );
}
