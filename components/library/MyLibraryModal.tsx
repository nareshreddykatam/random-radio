'use client';

import React, { useMemo, useState } from 'react';
import { Library, X, Search, Play, Pencil, Trash2, Music2, AlertTriangle, PlusCircle, Disc3, Sparkles } from 'lucide-react';
import { Song, LoFiSong } from '@/types/music';
import {
  searchSongs,
  getLanguages,
  getMusicDirectors,
  getMovies,
  getSingers,
  getSongArtistLine,
  getSongSubtitleLine,
} from '@/lib/catalogUtils';
import { deleteSong } from '@/lib/dataProvider';
import { deleteSongFiles } from '@/lib/storage';
import { formatTime } from '@/lib/utils';
import { findLoFiBySourceId } from '@/lib/lofi/lofiCore';
import { EditSongModal } from './EditSongModal';

interface MyLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  allSongs: Song[];
  onPlaySong: (songId: string) => void;
  onSongsChanged?: (songs: Song[]) => void;
  onOpenBulkImport?: () => void;
  lofiSongs?: LoFiSong[];
  onOpenLofiUpload?: () => void;
  onConvertLofi?: (song: Song) => void;
  onViewOriginal?: (song: Song) => void;
  accentColor?: string;
}

export function MyLibraryModal({
  isOpen,
  onClose,
  allSongs,
  onPlaySong,
  onSongsChanged,
  onOpenBulkImport,
  lofiSongs = [],
  onOpenLofiUpload,
  onConvertLofi,
  onViewOriginal,
  accentColor = '#f59e0b',
}: MyLibraryModalProps) {
  const [query, setQuery] = useState('');
  const [editingSong, setEditingSong] = useState<Song | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Song | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const filtered = useMemo(() => searchSongs(allSongs, query), [allSongs, query]);

  const stats = useMemo(
    () => ({
      total: allSongs.length,
      languages: getLanguages(allSongs).length,
      directors: getMusicDirectors(allSongs).length,
      movies: getMovies(allSongs).length,
      singers: getSingers(allSongs).length,
    }),
    [allSongs]
  );

  if (!isOpen) return null;

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteSongFiles(deleteTarget.id, deleteTarget.audioUrl, deleteTarget.artworkUrl);
      await deleteSong(deleteTarget.id);
      onSongsChanged?.(allSongs.filter((s) => s.id !== deleteTarget.id));
    } catch (e) {
      console.error('Delete failed:', e);
    } finally {
      setIsDeleting(false);
      setDeleteTarget(null);
    }
  };

  const handleSongUpdated = (updated: Song) => {
    onSongsChanged?.(allSongs.map((s) => (s.id === updated.id ? updated : s)));
  };

  return (
    <div className="fixed inset-0 z-[55] flex items-center justify-center p-4 sm:p-6 md:p-10">
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity" onClick={onClose} aria-hidden="true" />

      {/* Dialog */}
      <div className="relative z-10 w-full max-w-2xl bg-neutral-900 border border-white/15 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
              <Library className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">My Library</h3>
              <p className="text-xs text-neutral-400 font-mono">{stats.total} song{stats.total !== 1 ? 's' : ''}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpenLofiUpload && (
              <button
                onClick={onOpenLofiUpload}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-500/40 text-violet-300 text-xs font-bold transition-colors"
                title="Upload a song, store the original, and convert it to Lo-Fi"
              >
                <Disc3 className="w-4 h-4" />
                Add Music to Lo-Fi
              </button>
            )}
            <button
              onClick={onOpenBulkImport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-amber-100 text-neutral-950 text-xs font-bold transition-colors"
              title="Import many songs at once"
            >
              <PlusCircle className="w-4 h-4" />
              Import Music
            </button>
            <button
              onClick={onClose}
              aria-label="Close library"
              className="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Stats chips */}
        <div className="px-5 py-2.5 border-b border-white/5 flex items-center gap-2 flex-wrap">
          {[
            { label: 'Languages', value: stats.languages },
            { label: 'Music Directors', value: stats.directors },
            { label: 'Movies', value: stats.movies },
            { label: 'Singers', value: stats.singers },
          ].map((chip) => (
            <span
              key={chip.label}
              className="px-2.5 py-1 rounded-full text-[10px] font-medium bg-white/5 border border-white/10 text-neutral-300"
            >
              <span className="text-neutral-500">{chip.label}:</span> {chip.value}
            </span>
          ))}
          {lofiSongs.length > 0 && (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-medium bg-violet-500/15 border border-violet-500/25 text-violet-300 inline-flex items-center gap-1">
              <Disc3 className="w-3 h-3" /> Lo-Fi: {lofiSongs.length}
            </span>
          )}
        </div>

        {/* Search */}
        <div className="px-5 py-2.5 border-b border-white/10">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search songs, movies, directors, heroes, singers..."
              className="w-full pl-8 pr-3 py-2 bg-white/5 border border-white/10 rounded-xl text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-amber-500/40 transition-colors"
            />
          </div>
        </div>

        {/* Song list */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-1.5">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-neutral-400">
              <Music2 className="w-10 h-10 text-neutral-600 mx-auto mb-2" />
              <p className="text-sm font-medium text-neutral-300">
                {allSongs.length === 0 ? 'Your library is empty' : `No results for "${query}"`}
              </p>
              <p className="text-xs text-neutral-500 mt-1">
                {allSongs.length === 0 ? 'Import your music collection to build your catalog.' : 'Try a different search.'}
              </p>
              {allSongs.length === 0 && (
                <button
                  type="button"
                  onClick={onOpenBulkImport}
                  className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-amber-100 text-neutral-950 text-xs font-bold transition-colors"
                >
                  <PlusCircle className="w-4 h-4" />
                  Import Music
                </button>
              )}
            </div>
          ) : (
            filtered.map((song) => (
              <div
                key={song.id}
                className="group flex items-center justify-between p-2.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-transparent hover:border-white/10 transition-all"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {/* Play button */}
                  <button
                    onClick={() => {
                      onPlaySong(song.id);
                      onClose();
                    }}
                    aria-label={`Play ${song.title}`}
                    className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-white flex-shrink-0 transition-colors"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </button>

                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-semibold text-white truncate group-hover:text-amber-300">
                      {song.title}
                    </h4>
                    <p className="text-[11px] text-neutral-400 truncate">
                      {getSongArtistLine(song)}
                    </p>
                    <p className="text-[10px] text-neutral-500 truncate">
                      {getSongSubtitleLine(song) || '—'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 pl-2 flex-shrink-0">
                  <span className="text-[11px] font-mono text-neutral-500 hidden sm:inline">
                    {formatTime(song.duration ?? 0)}
                  </span>
                  {onConvertLofi && (
                    <button
                      onClick={() => onConvertLofi(song)}
                      aria-label={`Create Lo-Fi version of ${song.title}`}
                      title={findLoFiBySourceId(lofiSongs, song.id) ? 'Recreate Lo-Fi version' : 'Create Lo-Fi version'}
                      className={`p-1.5 rounded-lg transition-all ${
                        findLoFiBySourceId(lofiSongs, song.id)
                          ? 'text-violet-400 bg-violet-500/10'
                          : 'text-neutral-500 hover:text-violet-300 hover:bg-violet-500/10'
                      }`}
                    >
                      <Disc3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    onClick={() => setEditingSong(song)}
                    aria-label={`Edit ${song.title}`}
                    title="Edit metadata"
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-amber-300 hover:bg-white/10 transition-all"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setDeleteTarget(song)}
                    aria-label={`Delete ${song.title}`}
                    title="Delete song"
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-400 hover:bg-rose-500/10 transition-all"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="px-5 py-2.5 border-t border-white/10 text-[10px] font-mono text-neutral-600">
          {onConvertLofi ? (
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-violet-400" />
              Use the Lo-Fi button on any song to create its chill version — originals stay untouched.
            </span>
          ) : (
            'Manage your catalog — edit metadata, replace audio/artwork, or delete songs.'
          )}
        </div>
      </div>

      {/* Edit modal */}
      <EditSongModal
        isOpen={Boolean(editingSong)}
        onClose={() => setEditingSong(null)}
        song={editingSong}
        onSongUpdated={handleSongUpdated}
        accentColor={accentColor}
      />

      {/* Delete confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/80 backdrop-blur-md" onClick={() => setDeleteTarget(null)} />
          <div className="relative z-10 w-full max-w-sm bg-neutral-900 border border-rose-500/30 rounded-3xl shadow-2xl p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center gap-2.5 mb-4">
              <div className="p-2 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Delete song?</h3>
                <p className="text-[11px] text-neutral-400 font-mono">This cannot be undone</p>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-white/5 border border-white/10 mb-4">
              <p className="text-sm font-bold text-white">{deleteTarget.title}</p>
              {deleteTarget.movie && <p className="text-xs text-neutral-400 mt-0.5">{deleteTarget.movie}</p>}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="flex-1 px-4 py-2.5 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 text-xs font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="flex-1 px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold transition-colors disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Delete Song'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
