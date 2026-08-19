'use client';

import React, { useMemo } from 'react';
import { Home, X, Play, Music2, Flame, Clock, Heart, Film, Mic2, Music as MusicIcon, Sparkles, PlusCircle } from 'lucide-react';
import { Song, ActiveFilter, FilterDimension, PlayHistoryItem } from '@/types/music';
import {
  getLanguages,
  getMusicDirectors,
  getHeroes,
  getMovies,
  getSingers,
  getArtworkForSong,
} from '@/lib/catalogUtils';

interface HomeViewProps {
  allSongs: Song[];
  recentlyPlayed: PlayHistoryItem[];
  favoriteIds: string[];
  onFilterClick: (dimension: FilterDimension, value: string) => void;
  onPlaySong: (songId: string) => void;
  onClose: () => void;
  onAddSong?: () => void;
  accentColor?: string;
}

function SongCard({
  song,
  allSongs,
  onPlay,
}: {
  song: Song;
  allSongs: Song[];
  onPlay: (id: string) => void;
}) {
  const artwork = getArtworkForSong(song, allSongs);
  return (
    <button
      onClick={() => onPlay(song.id)}
      className="group w-36 sm:w-40 flex-shrink-0 text-left transition-all hover:-translate-y-0.5"
    >
      <div className="relative w-full aspect-square rounded-xl overflow-hidden bg-neutral-800 border border-white/10 mb-2 group-hover:border-white/25 transition-colors">
        {artwork ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={artwork} alt={song.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
        ) : (
          <div
            className="w-full h-full flex items-center justify-center"
            style={{ background: `linear-gradient(135deg, ${song.colorAccent ?? '#6366f1'}22 0%, #171717 100%)` }}
          >
            <Music2 className="w-8 h-8 text-neutral-500" />
          </div>
        )}
        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
          <div className="w-10 h-10 rounded-full bg-white text-neutral-950 flex items-center justify-center shadow-xl">
            <Play className="w-4 h-4 fill-current translate-x-0.5" />
          </div>
        </div>
      </div>
      <p className="text-xs font-semibold text-white truncate group-hover:text-amber-300">{song.title}</p>
      <p className="text-[10px] text-neutral-400 truncate">
        {song.movie ||
          song.language ||
          song.languages?.[0] ||
          song.singers?.slice(0, 2).join(', ') ||
          song.album ||
          (song.year ? String(song.year) : undefined) ||
          'Unknown'}
      </p>
    </button>
  );
}

function SectionTitle({ icon, children }: { icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <h3 className="flex items-center gap-2 text-sm font-bold text-white mb-3">
      {icon}
      {children}
    </h3>
  );
}

function ChipGrid({
  items,
  onSelect,
}: {
  items: { label: string; count: number }[];
  onSelect: (label: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.slice(0, 24).map((item) => (
        <button
          key={item.label}
          onClick={() => onSelect(item.label)}
          className="px-3 py-1.5 rounded-full text-xs font-medium bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-200 hover:text-white transition-colors flex items-center gap-1.5"
        >
          {item.label}
          <span className="text-[10px] font-mono text-neutral-500">{item.count}</span>
        </button>
      ))}
    </div>
  );
}

export function HomeView({
  allSongs,
  recentlyPlayed,
  favoriteIds,
  onFilterClick,
  onPlaySong,
  onClose,
  onAddSong,
  accentColor = '#f59e0b',
}: HomeViewProps) {
  const recentlyAdded = useMemo(
    () =>
      [...allSongs]
        .filter((s) => s.createdAt)
        .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
        .slice(0, 12),
    [allSongs]
  );

  const languages = useMemo(() => getLanguages(allSongs), [allSongs]);
  const musicDirectors = useMemo(
    () =>
      getMusicDirectors(allSongs)
        .map((d) => ({
          label: d,
          count: allSongs.filter((s) => s.musicDirectors?.some((x) => x.toLowerCase() === d.toLowerCase())).length,
        }))
        .sort((a, b) => b.count - a.count),
    [allSongs]
  );
  const heroes = useMemo(
    () =>
      getHeroes(allSongs)
        .map((h) => ({
          label: h,
          count: allSongs.filter((s) => s.heroes?.some((x) => x.toLowerCase() === h.toLowerCase())).length,
        }))
        .sort((a, b) => b.count - a.count),
    [allSongs]
  );
  const movies = useMemo(
    () =>
      getMovies(allSongs)
        .map((m) => ({
          label: m,
          count: allSongs.filter((s) => s.movie?.toLowerCase() === m.toLowerCase()).length,
        }))
        .sort((a, b) => b.count - a.count),
    [allSongs]
  );
  const singers = useMemo(
    () =>
      getSingers(allSongs)
        .map((s) => ({
          label: s,
          count: allSongs.filter((song) => song.singers?.some((x) => x.toLowerCase() === s.toLowerCase())).length,
        }))
        .sort((a, b) => b.count - a.count),
    [allSongs]
  );

  const favoriteSongs = useMemo(
    () => allSongs.filter((s) => favoriteIds.includes(s.id)).slice(0, 12),
    [allSongs, favoriteIds]
  );
  const recentSongs = useMemo(
    () =>
      recentlyPlayed
        .map((item) => allSongs.find((s) => s.id === item.song.id))
        .filter((s): s is Song => Boolean(s))
        .slice(0, 12),
    [recentlyPlayed, allSongs]
  );

  const hasAnyData =
    allSongs.length > 0 || musicDirectors.length > 0 || heroes.length > 0 || movies.length > 0 || singers.length > 0;

  return (
    <div className="relative w-full h-full flex flex-col overflow-hidden">
      {/* Header */}
      <header className="w-full flex items-center justify-between px-4 sm:px-8 py-4 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center border border-white/10"
            style={{ backgroundColor: `${accentColor}33` }}
          >
            <Home className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-white tracking-wide uppercase">Home</h1>
            <p className="text-[11px] text-neutral-400 font-mono">Discover your Indian music library</p>
          </div>
        </div>
        <button
          onClick={onClose}
          aria-label="Close home"
          className="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto no-scrollbar px-4 sm:px-8 py-5 space-y-8 max-w-6xl w-full mx-auto">
          {!hasAnyData ? (
            <div className="py-20 text-center">
              <Music2 className="w-12 h-12 text-neutral-600 mx-auto mb-3" />
              <p className="text-base font-bold text-white">Your Library is Empty</p>
              <p className="text-sm text-neutral-500 mt-1">
                Add your first song and build your personal music library.
              </p>
              {onAddSong && (
                <button
                  onClick={onAddSong}
                  className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl font-bold text-sm text-neutral-950 bg-white hover:bg-amber-100 transition-colors"
                >
                  <PlusCircle className="w-4 h-4" />
                  Add Your First Song
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Recently Added */}
              {recentlyAdded.length > 0 && (
                <section>
                  <SectionTitle icon={<Flame className="w-4 h-4 text-amber-400" />}>Recently Added</SectionTitle>
                  <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                    {recentlyAdded.map((song) => (
                      <SongCard key={song.id} song={song} allSongs={allSongs} onPlay={onPlaySong} />
                    ))}
                  </div>
                </section>
              )}

              {/* Language sections */}
              {languages.map((lang) => {
                const langSongs = allSongs.filter((s) =>
                  (s.languages ?? (s.language ? [s.language] : [])).some((l) => l.toLowerCase() === lang.toLowerCase())
                );
                if (langSongs.length === 0) return null;
                return (
                  <section key={lang}>
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-sm font-bold text-white">{lang}</h3>
                      <button
                        onClick={() => onFilterClick('language', lang)}
                        className="text-[11px] text-amber-400 hover:text-amber-300 font-semibold"
                      >
                        Play {lang} radio →
                      </button>
                    </div>
                    <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                      {langSongs.slice(0, 10).map((song) => (
                        <SongCard key={song.id} song={song} allSongs={allSongs} onPlay={onPlaySong} />
                      ))}
                    </div>
                  </section>
                );
              })}

              {/* Music Directors */}
              {musicDirectors.length > 0 && (
                <section>
                  <SectionTitle icon={<MusicIcon className="w-4 h-4 text-amber-400" />}>Music Directors</SectionTitle>
                  <ChipGrid items={musicDirectors} onSelect={(d) => onFilterClick('musicDirector', d)} />
                </section>
              )}

              {/* Heroes */}
              {heroes.length > 0 && (
                <section>
                  <SectionTitle icon={<Sparkles className="w-4 h-4 text-amber-400" />}>Heroes</SectionTitle>
                  <ChipGrid items={heroes} onSelect={(h) => onFilterClick('hero', h)} />
                </section>
              )}

              {/* Singers */}
              {singers.length > 0 && (
                <section>
                  <SectionTitle icon={<Mic2 className="w-4 h-4 text-amber-400" />}>Singers</SectionTitle>
                  <ChipGrid items={singers} onSelect={(s) => onFilterClick('singer', s)} />
                </section>
              )}

              {/* Movies */}
              {movies.length > 0 && (
                <section>
                  <SectionTitle icon={<Film className="w-4 h-4 text-amber-400" />}>Movies</SectionTitle>
                  <ChipGrid items={movies} onSelect={(m) => onFilterClick('movie', m)} />
                </section>
              )}

              {/* Recently Played */}
              {recentSongs.length > 0 && (
                <section>
                  <SectionTitle icon={<Clock className="w-4 h-4 text-neutral-400" />}>Recently Played</SectionTitle>
                  <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                    {recentSongs.map((song) => (
                      <SongCard key={song.id} song={song} allSongs={allSongs} onPlay={onPlaySong} />
                    ))}
                  </div>
                </section>
              )}

              {/* Favorites */}
              {favoriteSongs.length > 0 && (
                <section>
                  <SectionTitle icon={<Heart className="w-4 h-4 text-rose-400" />}>Favorites</SectionTitle>
                  <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                    {favoriteSongs.map((song) => (
                      <SongCard key={song.id} song={song} allSongs={allSongs} onPlay={onPlaySong} />
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
    </div>
  );
}
