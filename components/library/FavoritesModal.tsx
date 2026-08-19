'use client';

import React from 'react';
import Image from 'next/image';
import { Heart, X, Play, Trash2, Sparkles, Music2 } from 'lucide-react';
import { Song } from '@/types/music';
import { formatTime } from '@/lib/utils';
import { getSongArtistLine, getSongSubtitleLine } from '@/lib/catalogUtils';

interface FavoritesModalProps {
  isOpen: boolean;
  onClose: () => void;
  favoriteSongs: Song[];
  onPlaySong: (songId: string) => void;
  onToggleFavorite: (songId: string) => void;
  accentColor?: string;
}

export function FavoritesModal({
  isOpen,
  onClose,
  favoriteSongs,
  onPlaySong,
  onToggleFavorite,
  accentColor = '#f59e0b',
}: FavoritesModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 md:p-10">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-md transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Dialog */}
      <div className="relative z-10 w-full max-w-xl bg-neutral-900 border border-white/15 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30">
              <Heart className="w-5 h-5 fill-current" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Your Favorites</h3>
              <p className="text-xs text-neutral-400 font-mono">
                {favoriteSongs.length} saved {favoriteSongs.length === 1 ? 'track' : 'tracks'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close favorites"
            className="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content List */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-2">
          {favoriteSongs.length > 0 ? (
            favoriteSongs.map((song) => (
              <div
                key={song.id}
                onClick={() => {
                  onPlaySong(song.id);
                  onClose();
                }}
                className="group flex items-center justify-between p-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-transparent hover:border-white/10 cursor-pointer transition-all"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="relative w-11 h-11 rounded-xl overflow-hidden bg-neutral-800 flex-shrink-0">
                    {song.artworkUrl ? (
                      <Image
                        src={song.artworkUrl}
                        alt={song.title}
                        fill
                        sizes="44px"
                        className="object-cover group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Music2 className="w-5 h-5 text-neutral-500" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                      <Play className="w-4 h-4 text-white fill-current" />
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-semibold text-white truncate group-hover:text-amber-300">
                      {song.title}
                    </h4>
                    <p className="text-xs text-neutral-400 truncate">
                      {getSongArtistLine(song)} • <span className="text-neutral-500">{getSongSubtitleLine(song)}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 pl-2">
                  <span className="text-xs font-mono text-neutral-400">
                    {formatTime(song.duration ?? 0)}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(song.id);
                    }}
                    aria-label={`Unfavorite ${song.title}`}
                    title="Remove from favorites"
                    className="p-1.5 rounded-lg text-rose-400 hover:text-rose-300 hover:bg-rose-500/20 transition-all"
                  >
                    <Heart className="w-4 h-4 fill-current" />
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="py-12 text-center text-neutral-400">
              <Sparkles className="w-10 h-10 text-neutral-600 mx-auto mb-2" />
              <p className="text-sm font-medium text-neutral-300">No favorite songs yet</p>
              <p className="text-xs text-neutral-500 mt-1">
                Click the heart icon on any song to add it to your favorites
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
