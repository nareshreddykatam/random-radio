'use client';

import React, { useState, useCallback } from 'react';
import { Search, Play, X, Music2 } from 'lucide-react';
import { Song } from '@/types/music';
import { searchSongs, getSongArtistLine, getSongSubtitleLine } from '@/lib/catalogUtils';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  allSongs: Song[];
  onPlaySong: (songId: string) => void;
  accentColor?: string;
}

export function SearchModal({ isOpen, onClose, allSongs, onPlaySong, accentColor = '#f59e0b' }: SearchModalProps) {
  const [query, setQuery] = useState('');

  const results = query.trim().length > 0 ? searchSongs(allSongs, query) : allSongs.slice(0, 20);

  const handlePlay = useCallback((id: string) => {
    onPlaySong(id);
    onClose();
    setQuery('');
  }, [onPlaySong, onClose]);

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="fixed inset-x-4 top-16 z-50 max-w-xl mx-auto bg-neutral-900 border border-white/15 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Search input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/10">
          <Search className="w-4 h-4 text-neutral-400 flex-shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search songs, movies, directors, heroes, singers..."
            className="flex-1 bg-transparent text-sm text-white placeholder-neutral-500 focus:outline-none"
          />
          {query && (
            <button onClick={() => setQuery('')} className="text-neutral-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Results */}
        <div className="max-h-[60vh] overflow-y-auto">
          {allSongs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Music2 className="w-10 h-10 text-neutral-600 mb-3" />
              <p className="text-sm text-neutral-400 font-medium">Your library is empty</p>
              <p className="text-xs text-neutral-600 mt-1">Add songs using the + Add Song button</p>
            </div>
          ) : results.length === 0 ? (
            <p className="text-center text-sm text-neutral-500 py-8">No results for &quot;{query}&quot;</p>
          ) : (
            <div className="p-2">
              {!query && (
                <p className="text-[11px] text-neutral-500 px-2 pb-1">Your Library</p>
              )}
              {results.map((song) => (
                <button
                  key={song.id}
                  onClick={() => handlePlay(song.id)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/8 transition-colors group text-left"
                >
                  {/* Artwork or color block */}
                  <div
                    className="w-10 h-10 rounded-lg flex-shrink-0 flex items-center justify-center text-white text-xs font-bold"
                    style={{ backgroundColor: song.colorAccent ?? '#6366f1' }}
                  >
                    {song.artworkUrl ? (
                      <img src={song.artworkUrl} alt={song.title} className="w-full h-full object-cover rounded-lg" />
                    ) : (
                      song.title.charAt(0).toUpperCase()
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-white line-clamp-1">{song.title}</p>
                    <p className="text-[11px] text-neutral-400 line-clamp-1">{getSongArtistLine(song)}</p>
                    {getSongSubtitleLine(song) && (
                      <p className="text-[10px] text-neutral-500 line-clamp-1">{getSongSubtitleLine(song)}</p>
                    )}
                  </div>

                  <Play className="w-4 h-4 text-neutral-500 group-hover:text-white opacity-0 group-hover:opacity-100 transition-all flex-shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Footer hint */}
        <div className="px-4 py-2 border-t border-white/5 text-[11px] text-neutral-600">
          Search by song title, movie, music director, hero, singer, language, or year
        </div>
      </div>
    </>
  );
}
