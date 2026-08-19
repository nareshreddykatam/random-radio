'use client';

import React, { useState, useMemo } from 'react';
import Image from 'next/image';
import { Search, X, Plus, Check, Music2 } from 'lucide-react';
import { Song } from '@/types/music';
import { formatTime } from '@/lib/utils';
import { searchSongs, getLanguages, getSongArtistLine, getSongSubtitleLine } from '@/lib/catalogUtils';

interface RoomSearchDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  allSongs: Song[];
  onAddSongToQueue: (songId: string, songTitle: string) => void;
  accentColor?: string;
}

export function RoomSearchDrawer({
  isOpen,
  onClose,
  allSongs,
  onAddSongToQueue,
  accentColor = '#f59e0b',
}: RoomSearchDrawerProps) {
  const [query, setQuery] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('All');
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});

  const languages = useMemo(() => getLanguages(allSongs), [allSongs]);

  const filtered = useMemo(() => {
    const matchesLanguage = (s: Song) =>
      selectedLanguage === 'All' ||
      (s.languages ?? (s.language ? [s.language] : [])).includes(selectedLanguage);
    return searchSongs(allSongs, query).filter(matchesLanguage);
  }, [allSongs, query, selectedLanguage]);

  if (!isOpen) return null;

  const handleAdd = (song: Song) => {
    onAddSongToQueue(song.id, song.title);
    setAddedIds((prev) => ({ ...prev, [song.id]: true }));
    setTimeout(() => {
      setAddedIds((prev) => ({ ...prev, [song.id]: false }));
    }, 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-md"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-2xl bg-neutral-900 border border-white/15 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Header & Search */}
        <div className="p-4 border-b border-white/10 flex items-center gap-3">
          <Search className="w-5 h-5 text-neutral-400 flex-shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search songs to add to room queue..."
            className="flex-1 bg-transparent text-white placeholder-neutral-500 text-sm outline-none font-medium"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="p-1 rounded-full text-neutral-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Language Chips */}
        {languages.length > 0 && (
          <div className="px-4 py-2 border-b border-white/10 bg-neutral-950/40 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {['All', ...languages].map((lang) => (
              <button
                key={lang}
                onClick={() => setSelectedLanguage(lang)}
                className={`px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                  selectedLanguage === lang
                    ? 'bg-white text-neutral-950 font-semibold'
                    : 'bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white'
                }`}
              >
                {lang}
              </button>
            ))}
          </div>
        )}

        {/* Results */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-1.5">
          {filtered.map((song) => {
            const isJustAdded = addedIds[song.id];
            return (
              <div
                key={song.id}
                className="flex items-center justify-between p-2.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-transparent hover:border-white/10 transition-all"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="relative w-11 h-11 rounded-xl overflow-hidden bg-neutral-800 flex-shrink-0">
                    {song.artworkUrl ? (
                      <Image
                        src={song.artworkUrl}
                        alt={song.title}
                        fill
                        sizes="44px"
                        className="object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Music2 className="w-5 h-5 text-neutral-500" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <h4 className="text-xs font-bold text-white truncate">
                      {song.title}
                    </h4>
                    <p className="text-[11px] text-neutral-400 truncate">
                      {getSongArtistLine(song)} • <span className="text-neutral-500">{getSongSubtitleLine(song)}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 pl-2">
                  <span className="text-xs font-mono text-neutral-400">
                    {formatTime(song.duration ?? 0)}
                  </span>
                  <button
                    onClick={() => handleAdd(song)}
                    aria-label={`Add ${song.title} to queue`}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all ${
                      isJustAdded
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-white hover:bg-amber-100 text-neutral-950 shadow-md'
                    }`}
                  >
                    {isJustAdded ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Added</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        <span>Queue</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}

          {filtered.length === 0 && (
            <div className="py-12 text-center text-neutral-400">
              <Music2 className="w-8 h-8 text-neutral-600 mx-auto mb-2" />
              <p className="text-sm font-medium text-neutral-300">No songs found</p>
              <p className="text-xs text-neutral-500 mt-1">
                Try a different search or language
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}