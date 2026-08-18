'use client';

import React, { useMemo, useRef } from 'react';
import { X, Sparkles, ChevronDown } from 'lucide-react';
import { Song, ActiveFilter, FilterDimension } from '@/types/music';
import { getLanguages, dimensionLabel, toggleFilter } from '@/lib/catalogUtils';
import { LANGUAGE_ACCENTS } from '@/data/mockSongs';

interface FilterBarProps {
  allSongs: Song[];
  activeFilters: ActiveFilter[];
  onFiltersChange: (filters: ActiveFilter[]) => void;
  onOpenBrowse: () => void;
  accentColor?: string;
}

export function FilterBar({
  allSongs,
  activeFilters,
  onFiltersChange,
  onOpenBrowse,
  accentColor = '#f59e0b',
}: FilterBarProps) {
  const languages = useMemo(() => getLanguages(allSongs), [allSongs]);
  const hasFilters = activeFilters.length > 0;

  const handleLanguageClick = (lang: string) => {
    const updated = toggleFilter(activeFilters, 'language', lang);
    onFiltersChange(updated);
  };

  const removeFilter = (f: ActiveFilter) => {
    onFiltersChange(activeFilters.filter(
      (af) => !(af.dimension === f.dimension && af.value === f.value)
    ));
  };

  const isLangActive = (lang: string) =>
    activeFilters.some((f) => f.dimension === 'language' && f.value.toLowerCase() === lang.toLowerCase());

  return (
    <div className="relative z-20 w-full px-4 py-2">
      <div className="max-w-3xl mx-auto flex flex-col gap-2">

        {/* Row 1: Language pills + Browse button */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 scroll-smooth">
          {/* All button */}
          <button
            onClick={() => onFiltersChange([])}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-200 border ${
              !hasFilters
                ? 'text-neutral-950 shadow-lg scale-105 border-transparent'
                : 'text-neutral-300 bg-white/5 hover:bg-white/10 hover:text-white border-white/10'
            }`}
            style={{ backgroundColor: !hasFilters ? accentColor : undefined }}
          >
            <Sparkles className="w-3 h-3" />
            All Songs
          </button>

          {/* Language pills — only shown if catalog has songs */}
          {languages.map((lang) => {
            const active = isLangActive(lang);
            const langAccent = LANGUAGE_ACCENTS[lang] ?? accentColor;
            return (
              <button
                key={lang}
                onClick={() => handleLanguageClick(lang)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-200 border ${
                  active
                    ? 'text-white shadow-lg scale-105 border-transparent'
                    : 'text-neutral-300 bg-white/5 hover:bg-white/10 hover:text-white border-white/10'
                }`}
                style={{
                  backgroundColor: active ? langAccent : undefined,
                  borderColor: active ? langAccent : undefined,
                }}
              >
                {lang}
              </button>
            );
          })}

          {/* Browse More dropdown trigger */}
          <button
            onClick={onOpenBrowse}
            className="flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 hover:text-white transition-all"
          >
            Browse
            <ChevronDown className="w-3 h-3" />
          </button>
        </div>

        {/* Row 2: Active filter chips (non-language filters) */}
        {activeFilters.filter((f) => f.dimension !== 'language').length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            {activeFilters
              .filter((f) => f.dimension !== 'language')
              .map((f) => (
                <span
                  key={`${f.dimension}-${f.value}`}
                  className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-0.5 rounded-full text-[11px] font-medium bg-white/10 border border-white/15 text-white"
                >
                  <span className="text-neutral-400 text-[10px]">{dimensionLabel(f.dimension)}:</span>
                  {f.value}
                  <button
                    onClick={() => removeFilter(f)}
                    className="ml-0.5 w-4 h-4 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/25 transition-colors"
                    aria-label={`Remove ${f.dimension} filter ${f.value}`}
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </span>
              ))}
            <button
              onClick={() => onFiltersChange([])}
              className="text-[11px] text-neutral-400 hover:text-white transition-colors underline underline-offset-2"
            >
              Clear all
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
