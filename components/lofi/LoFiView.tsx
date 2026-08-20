'use client';

import React, { useCallback, useState } from 'react';
import { ArrowLeft, Radio, Disc3, Library as LibraryIcon, AlertTriangle, Trash2, Download, Heart, Sparkles } from 'lucide-react';
import type { LoFiSong, Song, FilterDimension } from '@/types/music';
import { getAccentForSong, toggleFilter } from '@/lib/catalogUtils';
import { useRadioPlayer } from '@/hooks/useRadioPlayer';
import { useFavorites } from '@/hooks/useFavorites';
import { FilterBar } from '@/components/navigation/FilterBar';
import { BrowseDrawer } from '@/components/navigation/BrowseDrawer';
import { AlbumArt } from '@/components/player/AlbumArt';
import { TrackInfo } from '@/components/player/TrackInfo';
import { AudioVisualizer } from '@/components/player/AudioVisualizer';
import { BottomPlayerBar } from '@/components/player/BottomPlayerBar';
import { QueueDrawer } from '@/components/queue/QueueDrawer';
import { LoFiLibrary, sourceSongForLoFi } from './LoFiLibrary';
import { downloadLoFiBlob } from '@/lib/lofi/download';
import { deleteLoFiFiles } from '@/lib/storage';
import { deleteLoFiSongFromFirestore } from '@/lib/lofi/lofiStore';
import { trackLofiEvent } from '@/lib/lofi/analytics';

interface LoFiViewProps {
  lofiSongs: LoFiSong[];
  normalSongs: Song[];
  catalogStatus?: 'loading' | 'ready' | 'error';
  onExit: () => void;
  onOpenUpload: () => void;
  onOpenConvert: (song: Song) => void;
  onViewOriginal: (song: Song) => void;
  onLofiChanged: (songs: LoFiSong[]) => void;
  accentColor?: string;
}

export function LoFiView({
  lofiSongs,
  normalSongs,
  catalogStatus = 'loading',
  onExit,
  onOpenUpload,
  onOpenConvert,
  onViewOriginal,
  onLofiChanged,
  accentColor = '#a78bfa',
}: LoFiViewProps) {
  const [view, setView] = useState<'library' | 'nowplaying'>('library');
  const [isBrowseOpen, setIsBrowseOpen] = useState(false);
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<LoFiSong | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const { favoriteIds, toggleFavorite, isFavorite } = useFavorites();

  // Separate player engine for the Lo-Fi catalog (reuses the existing player).
  const player = useRadioPlayer({ allSongs: lofiSongs });
  const {
    hasStarted,
    isPlaying,
    currentTime,
    duration,
    bufferedTime,
    volume,
    isMuted,
    activeFilters,
    repeatMode,
    isShuffle,
    error,
    isBuffering,
    currentSong,
    queue,
    currentIndex,
    startRadio,
    togglePlay,
    next,
    previous,
    seek,
    setVolume,
    toggleMute,
    setFilters,
    jumpToSong,
    removeFromQueue,
    reshuffle,
    toggleShuffle,
    toggleRepeatMode,
    setError,
  } = player;

  const activeAccent = currentSong ? getAccentForSong(currentSong) : accentColor;

  const handlePlaySong = useCallback(
    (songId: string) => {
      jumpToSong(songId);
      setView('nowplaying');
    },
    [jumpToSong]
  );

  const handleApplyFilter = useCallback(
    (dimension: FilterDimension, value: string) => {
      const updated = toggleFilter(activeFilters, dimension, value);
      if (!hasStarted) startRadio(updated);
      else setFilters(updated);
      setIsBrowseOpen(false);
    },
    [activeFilters, hasStarted, startRadio, setFilters]
  );

  const handleFiltersChange = useCallback(
    (filters: import('@/types/music').ActiveFilter[]) => {
      if (!hasStarted) startRadio(filters);
      else setFilters(filters);
    },
    [hasStarted, startRadio, setFilters]
  );

  const handleDownload = useCallback(async (song: LoFiSong) => {
    try {
      await downloadLoFiBlob(song.lofiAudioUrl, song.title);
      trackLofiEvent('lofi_downloaded', { lofiSongId: song.id, via: 'lofi-library' });
    } catch (err: any) {
      setError(err?.message || 'Download failed.');
    }
  }, [setError]);

  const handleRecreate = useCallback(
    (song: LoFiSong) => {
      const source = sourceSongForLoFi(song, normalSongs);
      if (source) onOpenConvert(source);
      else setError('The original song is no longer in your library, so this Lo-Fi version cannot be recreated.');
    },
    [normalSongs, onOpenConvert, setError]
  );

  const handleViewOriginal = useCallback(
    (song: LoFiSong) => {
      const source = sourceSongForLoFi(song, normalSongs);
      if (source) onViewOriginal(source);
      else setError('The original song is no longer in your library.');
    },
    [normalSongs, onViewOriginal, setError]
  );

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteLoFiFiles(deleteTarget.id, deleteTarget.lofiAudioUrl);
      await deleteLoFiSongFromFirestore(deleteTarget.id);
      onLofiChanged(lofiSongs.filter((l) => l.id !== deleteTarget.id));
      trackLofiEvent('lofi_deleted', { lofiSongId: deleteTarget.id });
    } catch (err) {
      console.error('Lo-Fi delete failed:', err);
      setError('Could not delete the Lo-Fi version. Please try again.');
    } finally {
      setIsDeleting(false);
      setDeleteTarget(null);
    }
  }, [deleteTarget, lofiSongs, onLofiChanged, setError]);

  return (
    <main className="relative w-full min-h-screen bg-neutral-950 text-white overflow-hidden flex flex-col select-none">
      {/* Atmospheric backdrop */}
      <div
        className="fixed inset-0 pointer-events-none transition-all duration-1000 blur-[140px] opacity-30"
        style={{ background: `radial-gradient(circle at 50% 35%, ${activeAccent} 0%, transparent 65%)` }}
      />

      {/* Mode header */}
      <header className="relative z-30 w-full flex items-center justify-between px-4 sm:px-8 py-4 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <button
            onClick={onExit}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 hover:text-white transition-all flex items-center gap-1.5 text-xs font-semibold"
            aria-label="Back to Random Radio"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Radio</span>
          </button>
          <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-white/10 border border-white/10 shadow-lg">
            <Disc3 className="w-5 h-5 text-violet-300" />
            {isPlaying && (
              <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full animate-ping opacity-75" style={{ backgroundColor: activeAccent }} />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg sm:text-xl font-black text-white tracking-wider uppercase">Lo-Fi Mode</h1>
              <span className="hidden md:inline-block px-2 py-0.5 rounded-full text-[10px] font-mono uppercase font-bold tracking-widest bg-violet-500/20 text-violet-300">
                Chill
              </span>
            </div>
            <p className="text-[11px] text-neutral-400 font-mono hidden sm:block">
              {lofiSongs.length} Lo-Fi version{lofiSongs.length !== 1 ? 's' : ''} • separate library &amp; queue
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setView('library')}
            className={`p-2 rounded-xl border transition-all flex items-center gap-2 text-xs font-medium ${
              view === 'library' ? 'bg-white/10 border-white/20 text-white' : 'bg-white/5 border-white/10 text-neutral-300 hover:text-white'
            }`}
          >
            <LibraryIcon className="w-4 h-4 text-violet-300" />
            <span className="hidden md:inline">Library</span>
          </button>
          <button
            onClick={() => setView('nowplaying')}
            className={`p-2 rounded-xl border transition-all flex items-center gap-2 text-xs font-medium ${
              view === 'nowplaying' ? 'bg-white/10 border-white/20 text-white' : 'bg-white/5 border-white/10 text-neutral-300 hover:text-white'
            }`}
          >
            <Radio className="w-4 h-4" />
            <span className="hidden md:inline">Now Playing</span>
          </button>
          <button
            onClick={onOpenUpload}
            className="px-3 py-2 rounded-xl text-neutral-950 text-xs font-bold transition-all hover:opacity-90"
            style={{ backgroundColor: activeAccent }}
          >
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              <span className="hidden sm:inline">Add Music</span>
              <span className="sm:hidden">+</span>
            </span>
          </button>
        </div>
      </header>

      {/* Catalog sync status */}
      {catalogStatus === 'error' && (
        <div className="relative z-30 w-full px-6 py-2 text-center text-[11px] font-mono text-violet-300 bg-violet-500/10 border-b border-violet-500/20">
          Could not read the Lo-Fi catalog from Firestore. Check that Firestore rules allow reads and Anonymous Sign-In is
          enabled — showing locally available Lo-Fi songs only.
        </div>
      )}
      {catalogStatus === 'loading' && lofiSongs.length === 0 && (
        <div className="relative z-30 w-full px-6 py-2 text-center text-[11px] font-mono text-neutral-500 border-b border-white/5">
          Loading Lo-Fi library…
        </div>
      )}

      {/* Filter bar (filters the Lo-Fi catalog) */}
      <FilterBar
        allSongs={lofiSongs}
        activeFilters={activeFilters}
        onFiltersChange={handleFiltersChange}
        onOpenBrowse={() => setIsBrowseOpen(true)}
        accentColor={activeAccent}
      />

      {/* Main content */}
      <div className="relative z-20 flex-1 flex flex-col min-h-0 overflow-hidden">
        {error && (
          <div className="w-full max-w-md mx-auto mt-2 p-3 rounded-2xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between shadow-xl animate-in fade-in">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="text-neutral-400 hover:text-white font-bold ml-2 px-1">
              ×
            </button>
          </div>
        )}

        {view === 'library' || !hasStarted ? (
          <LoFiLibrary
            lofiSongs={lofiSongs}
            normalSongs={normalSongs}
            currentSong={currentSong}
            isPlaying={isPlaying}
            favoriteIds={favoriteIds}
            onPlaySong={handlePlaySong}
            onToggleFavorite={toggleFavorite}
            onDownload={handleDownload}
            onViewOriginal={handleViewOriginal}
            onRecreate={handleRecreate}
            onDelete={setDeleteTarget}
            onUpload={onOpenUpload}
            onConvert={onOpenConvert}
            onReshuffle={() => startRadio([])}
            accentColor={activeAccent}
          />
        ) : (
          <section className="flex-1 flex flex-col items-center justify-center px-4 py-2 max-w-xl mx-auto w-full min-h-0 overflow-y-auto no-scrollbar">
            <button
              onClick={() => setView('library')}
              className="mb-3 text-[11px] font-mono text-violet-300 hover:text-white flex items-center gap-1.5 transition-colors"
            >
              <LibraryIcon className="w-3.5 h-3.5" />
              Browse Lo-Fi library
            </button>
            <AlbumArt currentSong={currentSong} isPlaying={isPlaying} isBuffering={isBuffering} />
            <TrackInfo
              currentSong={currentSong}
              isPlaying={isPlaying}
              activeFilters={activeFilters}
              onFilterClick={handleApplyFilter}
            />
            <div className="my-1">
              <AudioVisualizer isPlaying={isPlaying} isBuffering={isBuffering} accentColor={activeAccent} barCount={20} />
            </div>
          </section>
        )}
      </div>

      {/* Persistent player bar */}
      <BottomPlayerBar
        currentSong={currentSong}
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        isShuffle={isShuffle}
        repeatMode={repeatMode}
        isFavorite={currentSong ? isFavorite(currentSong.id) : false}
        currentTime={currentTime}
        duration={duration}
        bufferedTime={bufferedTime}
        volume={volume}
        isMuted={isMuted}
        upcomingCount={Math.max(0, queue.length - currentIndex - 1)}
        accentColor={activeAccent}
        onTogglePlay={togglePlay}
        onNext={next}
        onPrevious={previous}
        onToggleShuffle={toggleShuffle}
        onToggleRepeat={toggleRepeatMode}
        onToggleFavorite={() => {
          if (currentSong) toggleFavorite(currentSong.id);
        }}
        onSeek={seek}
        onVolumeChange={setVolume}
        onToggleMute={toggleMute}
        onOpenQueue={() => setIsQueueOpen(true)}
      />

      {/* Queue drawer (Lo-Fi queue) */}
      <QueueDrawer
        isOpen={isQueueOpen}
        onClose={() => setIsQueueOpen(false)}
        queue={queue}
        currentIndex={currentIndex}
        currentSong={currentSong}
        isPlaying={isPlaying}
        onPlaySong={jumpToSong}
        onRemoveSong={removeFromQueue}
        onReshuffle={reshuffle}
        accentColor={activeAccent}
      />

      {/* Browse drawer (Lo-Fi filters) */}
      <BrowseDrawer
        isOpen={isBrowseOpen}
        onClose={() => setIsBrowseOpen(false)}
        allSongs={lofiSongs}
        activeFilters={activeFilters}
        onFiltersChange={handleFiltersChange}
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
                <h3 className="text-base font-bold text-white">Delete Lo-Fi version?</h3>
                <p className="text-[11px] text-neutral-400 font-mono">Only the Lo-Fi version is removed</p>
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-white/5 border border-white/10 mb-4">
              <p className="text-sm font-bold text-white">{deleteTarget.title}</p>
              {deleteTarget.movie && <p className="text-xs text-neutral-400 mt-0.5">{deleteTarget.movie}</p>}
              <p className="text-[11px] text-neutral-500 mt-1 flex items-center gap-1">
                <Heart className="w-3 h-3" /> The original song is kept untouched.
              </p>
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
                className="flex-1 px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {isDeleting ? 'Deleting…' : 'Delete Lo-Fi'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hint when nothing is playing yet */}
      {!hasStarted && lofiSongs.length > 0 && (
        <div className="relative z-20 pb-2 text-center text-[11px] font-mono text-neutral-500">
          <span className="inline-flex items-center gap-1.5">
            <Disc3 className="w-3.5 h-3.5 text-violet-300" />
            Press Lo-Fi Radio to start a chill shuffle, or play a card.
          </span>
        </div>
      )}
    </main>
  );
}