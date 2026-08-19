'use client';

import React, { useState, useMemo } from 'react';
import {
  X, Search, Globe, Music2, User, Film, Mic2, Feather, Calendar, Tag,
} from 'lucide-react';
import { Song, ActiveFilter, FilterDimension } from '@/types/music';
import {
  getLanguages, getMusicDirectors, getHeroes, getHeroines,
  getSingers, getLyricists, getMovies, getYears, getGenres, getArtists,
  toggleFilter, dimensionLabel,
} from '@/lib/catalogUtils';

interface BrowseDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  allSongs: Song[];
  activeFilters: ActiveFilter[];
  onFiltersChange: (filters: ActiveFilter[]) => void;
}

type BrowseTab = 'language' | 'musicDirector' | 'hero' | 'heroine' | 'singer' | 'lyricist' | 'artist' | 'movie' | 'year' | 'genre';

const TABS: { id: BrowseTab; label: string; icon: React.ReactNode }[] = [
  { id: 'language',      label: 'Languages',       icon: <Globe className="w-3.5 h-3.5" /> },
  { id: 'musicDirector', label: 'Music Directors',  icon: <Music2 className="w-3.5 h-3.5" /> },
  { id: 'artist',        label: 'Artists',           icon: <User className="w-3.5 h-3.5" /> },
  { id: 'hero',          label: 'Heroes',           icon: <User className="w-3.5 h-3.5" /> },
  { id: 'heroine',       label: 'Heroines',         icon: <User className="w-3.5 h-3.5" /> },
  { id: 'singer',        label: 'Singers',          icon: <Mic2 className="w-3.5 h-3.5" /> },
  { id: 'movie',         label: 'Movies',           icon: <Film className="w-3.5 h-3.5" /> },
  { id: 'lyricist',      label: 'Lyricists',        icon: <Feather className="w-3.5 h-3.5" /> },
  { id: 'year',          label: 'Years',            icon: <Calendar className="w-3.5 h-3.5" /> },
  { id: 'genre',         label: 'Genre',            icon: <Tag className="w-3.5 h-3.5" /> },
];

export function BrowseDrawer({
  isOpen, onClose, allSongs, activeFilters, onFiltersChange,
}: BrowseDrawerProps) {
  const [activeTab, setActiveTab] = useState<BrowseTab>('language');
  const [search, setSearch] = useState('');

  const dimensionValues = useMemo((): (string | number)[] => {
    switch (activeTab) {
      case 'language':      return getLanguages(allSongs);
      case 'musicDirector': return getMusicDirectors(allSongs);
      case 'artist':        return getArtists(allSongs);
      case 'hero':          return getHeroes(allSongs);
      case 'heroine':       return getHeroines(allSongs);
      case 'singer':        return getSingers(allSongs);
      case 'lyricist':      return getLyricists(allSongs);
      case 'movie':         return getMovies(allSongs);
      case 'year':          return getYears(allSongs);
      case 'genre':         return getGenres(allSongs);
      default:              return [];
    }
  }, [activeTab, allSongs]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return dimensionValues.filter((v) => String(v).toLowerCase().includes(q));
  }, [dimensionValues, search]);

  const isValueActive = (value: string) =>
    activeFilters.some(
      (f) => f.dimension === activeTab && f.value.toLowerCase() === value.toLowerCase()
    );

  const handleToggle = (value: string) => {
    onFiltersChange(toggleFilter(activeFilters, activeTab, value));
  };

  if (!isOpen) return null;

  const isEmpty = dimensionValues.length === 0;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Drawer */}
      <div className="fixed inset-y-0 right-0 z-50 w-full max-w-sm bg-neutral-900 border-l border-white/10 flex flex-col shadow-2xl animate-in slide-in-from-right duration-300">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-4 border-b border-white/10">
          <h2 className="text-base font-bold text-white">Browse Library</h2>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl flex items-center justify-center bg-white/5 hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4 text-neutral-300" />
          </button>
        </div>

        {/* Active Filters Summary */}
        {activeFilters.length > 0 && (
          <div className="px-4 py-2 border-b border-white/5 flex items-center gap-2 flex-wrap">
            <span className="text-[11px] text-neutral-400">Active:</span>
            {activeFilters.map((f) => (
              <span
                key={`${f.dimension}-${f.value}`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30"
              >
                {f.value}
                <button
                  onClick={() => onFiltersChange(activeFilters.filter(
                    (af) => !(af.dimension === f.dimension && af.value === f.value)
                  ))}
                  className="ml-0.5"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            ))}
            <button
              onClick={() => onFiltersChange([])}
              className="text-[10px] text-neutral-500 hover:text-white underline"
            >
              Clear all
            </button>
          </div>
        )}

        {/* Tab bar */}
        <div className="flex items-center gap-1 px-3 py-2 border-b border-white/10 overflow-x-auto no-scrollbar">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => { setActiveTab(tab.id); setSearch(''); }}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    : 'text-neutral-400 hover:text-white hover:bg-white/5'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Search within tab */}
        <div className="px-4 py-2 border-b border-white/5">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${dimensionLabel(activeTab)}...`}
              className="w-full pl-8 pr-3 py-2 bg-white/5 border border-white/10 rounded-xl text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-amber-500/40 transition-colors"
            />
          </div>
        </div>

        {/* Value list */}
        <div className="flex-1 overflow-y-auto p-3">
          {isEmpty ? (
            <div className="flex flex-col items-center justify-center h-32 text-center">
              <p className="text-sm text-neutral-500">No {dimensionLabel(activeTab).toLowerCase()} in your library yet.</p>
              <p className="text-xs text-neutral-600 mt-1">Add songs to see them here.</p>
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-neutral-500 text-center mt-8">No results for &quot;{search}&quot;</p>
          ) : (
            <div className="grid grid-cols-1 gap-1">
              {filtered.map((value) => {
                const strVal = String(value);
                const active = isValueActive(strVal);
                // Count songs with this value
                const count = allSongs.filter((s) => {
                  const f: ActiveFilter = { dimension: activeTab, value: strVal };
                  switch (activeTab) {
                    case 'language': return (s.languages ?? (s.language ? [s.language] : [])).some((l) => l.toLowerCase() === strVal.toLowerCase());
                    case 'musicDirector': return (s.musicDirectors ?? []).some((d) => d.toLowerCase() === strVal.toLowerCase());
                    case 'hero': return (s.heroes ?? []).some((h) => h.toLowerCase() === strVal.toLowerCase());
                    case 'heroine': return (s.heroines ?? []).some((h) => h.toLowerCase() === strVal.toLowerCase());
                    case 'singer': return (s.singers ?? []).some((sg) => sg.toLowerCase() === strVal.toLowerCase());
                    case 'lyricist': return (s.lyricists ?? []).some((l) => l.toLowerCase() === strVal.toLowerCase());
                    case 'artist': return [...(s.musicDirectors ?? []), ...(s.singers ?? []), ...(s.heroes ?? []), ...(s.heroines ?? []), ...(s.lyricists ?? [])].some((a) => a.toLowerCase() === strVal.toLowerCase());
                    case 'movie': return (s.movie ?? '').toLowerCase() === strVal.toLowerCase();
                    case 'year': return String(s.year) === strVal;
                    case 'genre': return (s.genre ?? '').toLowerCase() === strVal.toLowerCase();
                    default: return false;
                  }
                }).length;

                return (
                  <button
                    key={strVal}
                    onClick={() => handleToggle(strVal)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl transition-all flex items-center justify-between group ${
                      active
                        ? 'bg-amber-500/20 border border-amber-500/30 text-amber-300'
                        : 'bg-white/3 hover:bg-white/8 border border-transparent hover:border-white/10 text-neutral-200'
                    }`}
                  >
                    <span className="text-sm font-medium line-clamp-1">{strVal}</span>
                    <span className={`text-[11px] font-mono px-1.5 py-0.5 rounded-md ml-2 flex-shrink-0 ${
                      active ? 'bg-amber-500/20 text-amber-400' : 'bg-white/5 text-neutral-500'
                    }`}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-white/10 flex items-center justify-between">
          <span className="text-xs text-neutral-500">
            {allSongs.length} song{allSongs.length !== 1 ? 's' : ''} in library
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-bold transition-colors"
          >
            Apply & Close
          </button>
        </div>
      </div>
    </>
  );
}
