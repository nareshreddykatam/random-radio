'use client';

import React, { useMemo, useState } from 'react';
import {
  Search,
  Play,
  Heart,
  Download,
  ArrowUpRight,
  RefreshCw,
  Trash2,
  Music2,
  PlusCircle,
  Sparkles,
  Disc3,
  SlidersHorizontal,
  Pause,
} from 'lucide-react';
import type { LoFiSong, Song } from '@/types/music';
import {
  searchSongs,
  getLanguages,
  getMovies,
  getMusicDirectors,
  getSingers,
  getHeroes,
  getSongArtistLine,
  getSongSubtitleLine,
  getArtworkForSong,
} from '@/lib/catalogUtils';
import { formatTime } from '@/lib/utils';
import { findLoFiBySourceId, sortLoFiByRecent } from '@/lib/lofi/lofiCore';

export type LoFiSortKey = 'recent' | 'title' | 'movie' | 'language' | 'singer' | 'director';
export type LoFiFilterKey = 'none' | 'language' | 'movie' | 'director' | 'singer' | 'hero';

interface LoFiLibraryProps {
  lofiSongs: LoFiSong[];
  normalSongs: Song[];
  currentSong: Song | null;
  isPlaying: boolean;
  favoriteIds: string[];
  onPlaySong: (songId: string) => void;
  onToggleFavorite: (songId: string) => void;
  onDownload: (song: LoFiSong) => void;
  onViewOriginal: (song: LoFiSong) => void;
  onRecreate: (song: LoFiSong) => void;
  onDelete: (song: LoFiSong) => void;
  onUpload: () => void;
  onConvert: (song: Song) => void;
  onReshuffle: () => void;
  accentColor?: string;
}

export function LoFiLibrary({
  lofiSongs,
  normalSongs,
  currentSong,
  isPlaying,
  favoriteIds,
  onPlaySong,
  onToggleFavorite,
  onDownload,
  onViewOriginal,
  onRecreate,
  onDelete,
  onUpload,
  onConvert,
  onReshuffle,
  accentColor = '#a78bfa',
}: LoFiLibraryProps) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<LoFiSortKey>('recent');
  const [filterKey, setFilterKey] = useState<LoFiFilterKey>('none');
  const [filterValue, setFilterValue] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const languages = useMemo(() => getLanguages(lofiSongs), [lofiSongs]);
  const movies = useMemo(() => getMovies(lofiSongs), [lofiSongs]);
  const directors = useMemo(() => getMusicDirectors(lofiSongs), [lofiSongs]);
  const singers = useMemo(() => getSingers(lofiSongs), [lofiSongs]);
  const heroes = useMemo(() => getHeroes(lofiSongs), [lofiSongs]);

  const filtered = useMemo(() => {
    let list: LoFiSong[] = searchSongs(lofiSongs, query) as LoFiSong[];

    if (filterKey !== 'none' && filterValue) {
      const v = filterValue.toLowerCase();
      list = list.filter((s) => {
        switch (filterKey) {
          case 'language':
            return (s.languages ?? (s.language ? [s.language] : [])).some((l) => l.toLowerCase() === v);
          case 'movie':
            return (s.movie ?? '').toLowerCase() === v;
          case 'director':
            return (s.musicDirectors ?? []).some((d) => d.toLowerCase() === v);
          case 'singer':
            return (s.singers ?? []).some((si) => si.toLowerCase() === v);
          case 'hero':
            return (s.heroes ?? []).some((h) => h.toLowerCase() === v);
          default:
            return true;
        }
      });
    }

    if (favoritesOnly) list = list.filter((s) => favoriteIds.includes(s.id));

    switch (sortKey) {
      case 'title':
        list = [...list].sort((a, b) => a.title.localeCompare(b.title));
        break;
      case 'movie':
        list = [...list].sort((a, b) => (a.movie ?? '').localeCompare(b.movie ?? ''));
        break;
      case 'language':
        list = [...list].sort((a, b) => (a.language ?? '').localeCompare(b.language ?? ''));
        break;
      case 'singer':
        list = [...list].sort((a, b) => (a.singers?.[0] ?? '').localeCompare(b.singers?.[0] ?? ''));
        break;
      case 'director':
        list = [...list].sort((a, b) => (a.musicDirectors?.[0] ?? '').localeCompare(b.musicDirectors?.[0] ?? ''));
        break;
      default:
        list = sortLoFiByRecent(list);
    }
    return list;
  }, [lofiSongs, query, sortKey, filterKey, filterValue, favoritesOnly, favoriteIds]);

  const filterOptions = useMemo(() => {
    switch (filterKey) {
      case 'language':
        return languages;
      case 'movie':
        return movies;
      case 'director':
        return directors;
      case 'singer':
        return singers;
      case 'hero':
        return heroes;
      default:
        return [];
    }
  }, [filterKey, languages, movies, directors, singers, heroes]);

  return (
    <div className="w-full h-full flex flex-col min-h-0">
      {/* Toolbar */}
      <div className="px-5 pt-3 pb-2 flex flex-col gap-2">
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Lo-Fi library..."
            className="w-full pl-8 pr-3 py-2 bg-white/5 border border-white/10 rounded-xl text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-violet-400/40 transition-colors"
          />
        </div>

        {/* Filter / sort row */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-neutral-500" />
            <select
              value={filterKey}
              onChange={(e) => {
                setFilterKey(e.target.value as LoFiFilterKey);
                setFilterValue('');
              }}
              className="bg-white/5 border border-white/10 rounded-lg text-[11px] text-neutral-200 px-2 py-1.5 focus:outline-none"
            >
              <option value="none">Filter by…</option>
              <option value="language">Language</option>
              <option value="movie">Movie</option>
              <option value="director">Music Director</option>
              <option value="singer">Singer</option>
              <option value="hero">Hero</option>
            </select>
          </div>

          {filterOptions.length > 0 && (
            <select
              value={filterValue}
              onChange={(e) => setFilterValue(e.target.value)}
              className="bg-white/5 border border-white/10 rounded-lg text-[11px] text-neutral-200 px-2 py-1.5 focus:outline-none max-w-[10rem]"
            >
              <option value="">All…</option>
              {filterOptions.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          )}

          <select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as LoFiSortKey)}
            className="bg-white/5 border border-white/10 rounded-lg text-[11px] text-neutral-200 px-2 py-1.5 focus:outline-none"
          >
            <option value="recent">Recently created</option>
            <option value="title">Title</option>
            <option value="movie">Movie</option>
            <option value="language">Language</option>
            <option value="singer">Singer</option>
            <option value="director">Music Director</option>
          </select>

          <button
            onClick={() => setFavoritesOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
              favoritesOnly
                ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                : 'bg-white/5 border-white/10 text-neutral-300 hover:text-white'
            }`}
          >
            <Heart className="w-3 h-3" />
            Favorites
          </button>

          <button
            onClick={onReshuffle}
            title="Lo-Fi Radio — shuffle the whole Lo-Fi library"
            className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold text-neutral-950 transition-colors"
            style={{ backgroundColor: accentColor }}
          >
            <Disc3 className="w-3.5 h-3.5" />
            Lo-Fi Radio
          </button>
        </div>

        {/* Stats */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="px-2.5 py-1 rounded-full text-[10px] font-medium bg-violet-500/15 border border-violet-500/25 text-violet-300">
            {lofiSongs.length} Lo-Fi
          </span>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-medium bg-white/5 border border-white/10 text-neutral-400">
            {languages.length} languages
          </span>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-medium bg-white/5 border border-white/10 text-neutral-400">
            {movies.length} movies
          </span>
          <button
            onClick={onUpload}
            className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-violet-100 text-neutral-950 text-[11px] font-bold transition-colors"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            Add Music to Lo-Fi
          </button>
        </div>
      </div>

      {/* Grid */}
      <div className="flex-1 overflow-y-auto no-scrollbar px-5 pb-4">
        {lofiSongs.length === 0 ? (
          <div className="py-16 text-center">
            <div className="w-14 h-14 rounded-2xl mx-auto mb-3 flex items-center justify-center bg-violet-500/15 border border-violet-500/30">
              <Disc3 className="w-7 h-7 text-violet-300" />
            </div>
            <p className="text-sm font-bold text-white">Your Lo-Fi library is empty</p>
            <p className="text-xs text-neutral-500 mt-1 max-w-sm mx-auto">
              Convert any song into a chill Lo-Fi version, or upload a song first and then create its Lo-Fi remix. Originals
              stay untouched.
            </p>
            <div className="flex items-center justify-center gap-2 mt-4">
              <button
                onClick={onUpload}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-violet-100 text-neutral-950 text-xs font-bold transition-colors"
              >
                <PlusCircle className="w-4 h-4" />
                Add Music to Lo-Fi
              </button>
              {normalSongs.length > 0 && (
                <button
                  onClick={() => onConvert(normalSongs[0])}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white transition-colors"
                >
                  <Sparkles className="w-4 h-4 text-violet-300" />
                  Convert a Library Song
                </button>
              )}
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center text-neutral-500">
            <Music2 className="w-10 h-10 text-neutral-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-neutral-300">No Lo-Fi matches</p>
            <p className="text-xs mt-1">Try a different search or clear the filters.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {filtered.map((song) => {
              const isCurrent = currentSong?.id === song.id;
              const isFav = favoriteIds.includes(song.id);
              const artwork = getArtworkForSong(song, normalSongs);
              return (
                <div
                  key={song.id}
                  className="group relative rounded-2xl bg-white/5 border border-white/10 hover:border-violet-400/40 transition-all overflow-hidden"
                >
                  {/* Artwork */}
                  <button
                    onClick={() => onPlaySong(song.id)}
                    aria-label={`Play ${song.title}`}
                    className="relative block w-full aspect-square"
                  >
                    {artwork ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={artwork} alt={song.title} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-violet-500/20 to-indigo-500/10">
                        <Music2 className="w-8 h-8 text-violet-300/60" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      {isCurrent && isPlaying ? (
                        <Pause className="w-8 h-8 text-white" />
                      ) : (
                        <Play className="w-8 h-8 text-white fill-current" />
                      )}
                    </div>
                    <span
                      className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-widest text-neutral-950"
                      style={{ backgroundColor: accentColor }}
                    >
                      Lo-Fi
                    </span>
                  </button>

                  {/* Info */}
                  <div className="p-2.5">
                    <h4 className="text-xs font-semibold text-white truncate">{song.title}</h4>
                    <p className="text-[10px] text-neutral-400 truncate">{getSongArtistLine(song)}</p>
                    <p className="text-[10px] text-neutral-500 truncate mt-0.5">
                      {getSongSubtitleLine(song) || '—'} • {formatTime(song.duration ?? 0)}
                    </p>

                    {/* Actions */}
                    <div className="flex items-center gap-1 mt-2">
                      <button
                        onClick={() => onToggleFavorite(song.id)}
                        aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
                        className={`p-1.5 rounded-lg transition-colors ${
                          isFav ? 'text-rose-400 bg-rose-500/10' : 'text-neutral-500 hover:text-rose-400 hover:bg-rose-500/10'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        onClick={() => onDownload(song)}
                        aria-label={`Download ${song.title} Lo-Fi`}
                        title="Download Lo-Fi file"
                        className="p-1.5 rounded-lg text-neutral-500 hover:text-emerald-400 hover:bg-emerald-500/10 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onViewOriginal(song)}
                        aria-label="View original song"
                        title="View original song"
                        className="p-1.5 rounded-lg text-neutral-500 hover:text-sky-400 hover:bg-sky-500/10 transition-colors"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onRecreate(song)}
                        aria-label="Recreate Lo-Fi version"
                        title="Recreate (regenerate from original)"
                        className="p-1.5 rounded-lg text-neutral-500 hover:text-violet-300 hover:bg-violet-500/10 transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onDelete(song)}
                        aria-label={`Delete ${song.title} Lo-Fi`}
                        title="Delete Lo-Fi version"
                        className="p-1.5 rounded-lg text-neutral-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function sourceSongForLoFi(lofi: LoFiSong, normalSongs: Song[]): Song | null {
  return normalSongs.find((s) => s.id === lofi.sourceSongId) ?? null;
}

export function hasLoFiVersion(normal: Song, lofiSongs: LoFiSong[]): boolean {
  return findLoFiBySourceId(lofiSongs, normal.id) !== null;
}