'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Song, ActiveFilter, FilterDimension, LoFiSong } from '@/types/music';
import { subscribeSongs } from '@/lib/dataProvider';
import { CatalogStatus } from '@/lib/firestore';
import { subscribeLoFiSongsFromFirestore } from '@/lib/lofi/lofiStore';
import { getAccentForSong, toggleFilter } from '@/lib/catalogUtils';
import { useRadioPlayer } from '@/hooks/useRadioPlayer';
import { useFavorites } from '@/hooks/useFavorites';
import { useMediaSession } from '@/hooks/useMediaSession';
import { useActiveListeners } from '@/hooks/useActiveListeners';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';

import { Header } from '@/components/navigation/Header';
import { FilterBar } from '@/components/navigation/FilterBar';
import { BrowseDrawer } from '@/components/navigation/BrowseDrawer';
import { HomeView } from '@/components/home/HomeView';
import { AlbumArt } from '@/components/player/AlbumArt';
import { TrackInfo } from '@/components/player/TrackInfo';
import { AudioVisualizer } from '@/components/player/AudioVisualizer';
import { BottomPlayerBar } from '@/components/player/BottomPlayerBar';

import { QueueDrawer } from '@/components/queue/QueueDrawer';
import { SearchModal } from '@/components/search/SearchModal';
import { FavoritesModal } from '@/components/library/FavoritesModal';
import { HistoryModal } from '@/components/library/HistoryModal';
import { MyLibraryModal } from '@/components/library/MyLibraryModal';
import { BulkImportModal } from '@/components/library/BulkImportModal';
import { ShortcutsModal } from '@/components/modals/ShortcutsModal';
import { SongUploadModal } from '@/components/modals/SongUploadModal';
import { StartRadioOverlay } from '@/components/modals/StartRadioOverlay';

import { CreateRoomModal } from '@/components/rooms/CreateRoomModal';
import { JoinRoomModal } from '@/components/rooms/JoinRoomModal';
import { RoomView } from '@/components/rooms/RoomView';

import { LoFiView } from '@/components/lofi/LoFiView';
import { LoFiUploadModal } from '@/components/lofi/LoFiUploadModal';
import { LoFiConvertModal } from '@/components/lofi/LoFiConvertModal';

import { AlertCircle } from 'lucide-react';

export function RandomRadioApp() {
  const [allSongs, setAllSongs] = useState<Song[]>([]);
  const [isCatalogLoaded, setIsCatalogLoaded] = useState(false);
  const [catalogStatus, setCatalogStatus] = useState<CatalogStatus>('loading');

  // Lo-Fi catalog (separate collection + bucket, never mixed with allSongs)
  const [lofiSongs, setLofiSongs] = useState<LoFiSong[]>([]);
  const [lofiCatalogStatus, setLofiCatalogStatus] = useState<CatalogStatus>('loading');

  // Mode: normal radio vs the dedicated Lo-Fi section
  const [mode, setMode] = useState<'radio' | 'lofi'>('radio');

  // Active Listening Room state (null = Solo Mode, string = Room Mode)
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);

  // View / modal open states
  const [isHomeOpen, setIsHomeOpen] = useState(false);
  const [isBrowseOpen, setIsBrowseOpen] = useState(false);
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isFavoritesOpen, setIsFavoritesOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isCreateRoomOpen, setIsCreateRoomOpen] = useState(false);
  const [isJoinRoomOpen, setIsJoinRoomOpen] = useState(false);

  // Lo-Fi modals
  const [isLofiUploadOpen, setIsLofiUploadOpen] = useState(false);
  const [convertTarget, setConvertTarget] = useState<Song | null>(null);

  // Favorites hook
  const { favoriteIds, toggleFavorite, isFavorite, getFavoriteSongs } = useFavorites();

  // Realtime catalog: Firestore listener → library, search & filters update live
  useEffect(() => {
    const unsubscribe = subscribeSongs(
      (songs) => {
        setAllSongs(songs);
        setIsCatalogLoaded(true);
      },
      (status) => setCatalogStatus(status)
    );
    return unsubscribe;
  }, []);

  // Realtime Lo-Fi catalog listener (separate collection)
  useEffect(() => {
    const unsubscribe = subscribeLoFiSongsFromFirestore(
      (songs) => setLofiSongs(songs),
      (status) => setLofiCatalogStatus(status)
    );
    return unsubscribe;
  }, []);

  // Radio Player engine (Solo mode)
  const player = useRadioPlayer({ allSongs });
  const {
    hasStarted,
    status,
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
    recentlyPlayed,
    startRadio,
    togglePlay,
    play,
    pause,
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
    clearRecentlyPlayed,
    setError,
  } = player;

  // Active accent color (language-aware)
  const accentColor = currentSong ? getAccentForSong(currentSong) : '#f59e0b';

  // Live "X listening now" presence (solo mode only — RoomView owns room presence)
  const { activeListenerCount, listenerStatus: listenersStatus } = useActiveListeners({
    enabled: !activeRoomCode && mode === 'radio',
    isPlaying,
    currentSongId: currentSong?.id,
    page: 'radio',
  });

  // Media Session Handlers for Solo Mode
  const soloMediaHandlers = React.useMemo(
    () => ({
      onPlay: play,
      onPause: pause,
      onNext: next,
      onPrevious: previous,
      onSeekTo: seek,
    }),
    [play, pause, next, previous, seek]
  );

  // Only bind solo media session when not in a room
  useMediaSession(
    activeRoomCode ? null : currentSong,
    isPlaying,
    currentTime,
    duration,
    soloMediaHandlers
  );

  // Keyboard Shortcuts Handlers
  const closeAllModals = useCallback(() => {
    setIsHomeOpen(false);
    setIsBrowseOpen(false);
    setIsQueueOpen(false);
    setIsSearchOpen(false);
    setIsFavoritesOpen(false);
    setIsHistoryOpen(false);
    setIsLibraryOpen(false);
    setIsUploadOpen(false);
    setIsBulkImportOpen(false);
    setIsShortcutsOpen(false);
    setIsCreateRoomOpen(false);
    setIsJoinRoomOpen(false);
  }, []);

  const keyboardHandlers = React.useMemo(
    () => ({
      onTogglePlay: togglePlay,
      onNext: next,
      onPrevious: previous,
      onToggleMute: toggleMute,
      onToggleShuffle: reshuffle,
      onToggleFavorite: () => {
        if (currentSong) toggleFavorite(currentSong.id);
      },
      onToggleQueue: () => setIsQueueOpen((prev) => !prev),
      onToggleSearch: () => setIsSearchOpen((prev) => !prev),
      onCloseModals: closeAllModals,
    }),
    [
      togglePlay,
      next,
      previous,
      toggleMute,
      reshuffle,
      currentSong,
      toggleFavorite,
      closeAllModals,
    ]
  );

  useKeyboardShortcuts(keyboardHandlers);

  // Apply filters (toggle) and start/update the radio accordingly
  const handleApplyFilter = useCallback(
    (dimension: FilterDimension, value: string) => {
      const updated = toggleFilter(activeFilters, dimension, value);
      if (!hasStarted) startRadio(updated);
      else setFilters(updated);
      setIsHomeOpen(false);
      setIsBrowseOpen(false);
    },
    [activeFilters, hasStarted, startRadio, setFilters]
  );

  const handleFiltersChange = useCallback(
    (filters: ActiveFilter[]) => {
      if (!hasStarted) startRadio(filters);
      else setFilters(filters);
    },
    [hasStarted, startRadio, setFilters]
  );

  // Custom song added callback
  const handleCustomSongAdded = useCallback(
    (newSong: Song) => {
      setAllSongs((prev) => {
        const deduped = prev.filter((s) => s.id !== newSong.id);
        return [newSong, ...deduped];
      });
      jumpToSong(newSong.id);
    },
    [jumpToSong]
  );

  const handleSongsChanged = useCallback((songs: Song[]) => {
    setAllSongs(songs);
  }, []);

  // Handle entering room
  const handleEnterRoom = useCallback(
    (code: string) => {
      pause(); // Pause solo radio
      setActiveRoomCode(code);
    },
    [pause]
  );

  // Enter/exit the dedicated Lo-Fi section (separate library, queue, radio)
  const handleEnterLofi = useCallback(() => {
    pause(); // Pause solo radio so the two engines never overlap
    setIsHomeOpen(false);
    setMode('lofi');
  }, [pause]);

  const handleExitLofi = useCallback(() => {
    setMode('radio');
  }, []);

  // "View original" from a Lo-Fi song → jump the radio player to that song
  const handleViewOriginal = useCallback(
    (song: Song) => {
      pause();
      setMode('radio');
      jumpToSong(song.id);
    },
    [pause, jumpToSong]
  );

  const handleLofiChanged = useCallback((songs: LoFiSong[]) => {
    setLofiSongs(songs);
  }, []);

  const handleLofiAdded = useCallback((song: LoFiSong) => {
    setLofiSongs((prev) => {
      const deduped = prev.filter((s) => s.id !== song.id);
      return [song, ...deduped];
    });
  }, []);

  // Original added while in Lo-Fi mode: update the catalog without hijacking
  // the (hidden) radio player.
  const handleLofiOriginalAdded = useCallback((newSong: Song) => {
    setAllSongs((prev) => {
      const deduped = prev.filter((s) => s.id !== newSong.id);
      return [newSong, ...deduped];
    });
  }, []);

  // If in Room Mode, render RoomView
  if (activeRoomCode) {
    return (
      <RoomView
        roomCode={activeRoomCode}
        allSongs={allSongs}
        onLeaveRoom={() => setActiveRoomCode(null)}
      />
    );
  }

  // If in Lo-Fi Mode, render the dedicated Lo-Fi section
  if (mode === 'lofi') {
    return (
      <>
        <LoFiView
          lofiSongs={lofiSongs}
          normalSongs={allSongs}
          catalogStatus={lofiCatalogStatus}
          onExit={handleExitLofi}
          onOpenUpload={() => setIsLofiUploadOpen(true)}
          onOpenConvert={(song) => setConvertTarget(song)}
          onViewOriginal={handleViewOriginal}
          onLofiChanged={handleLofiChanged}
        />
        <LoFiUploadModal
          isOpen={isLofiUploadOpen}
          onClose={() => setIsLofiUploadOpen(false)}
          allSongs={allSongs}
          onSongAdded={handleLofiOriginalAdded}
          onLofiAdded={handleLofiAdded}
        />
        <LoFiConvertModal
          isOpen={Boolean(convertTarget)}
          onClose={() => setConvertTarget(null)}
          song={convertTarget}
          allSongs={allSongs}
          lofiSongs={lofiSongs}
          onConverted={handleLofiAdded}
          onViewOriginal={handleViewOriginal}
        />
      </>
    );
  }

  // Otherwise, render Solo Random Radio
  return (
    <main className="relative w-full min-h-screen bg-neutral-950 text-white overflow-hidden flex flex-col select-none">
      {/* Dynamic Atmospheric Backdrop Lighting */}
      <div
        className="fixed inset-0 pointer-events-none transition-all duration-1000 blur-[140px] opacity-30"
        style={{
          background: `radial-gradient(circle at 50% 35%, ${accentColor} 0%, transparent 65%)`,
        }}
      />

      {/* Top Header */}
      <Header
        isPlaying={isPlaying}
        queueCount={Math.max(0, queue.length - currentIndex - 1)}
        favoritesCount={favoriteIds.length}
        onOpenHome={() => setIsHomeOpen(true)}
        onOpenBrowse={() => setIsBrowseOpen(true)}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenQueue={() => setIsQueueOpen(true)}
        onOpenFavorites={() => setIsFavoritesOpen(true)}
        onOpenHistory={() => setIsHistoryOpen(true)}
        onOpenUpload={() => setIsUploadOpen(true)}
        onOpenLibrary={() => setIsLibraryOpen(true)}
        onOpenShortcuts={() => setIsShortcutsOpen(true)}
        onOpenCreateRoom={() => setIsCreateRoomOpen(true)}
        onOpenJoinRoom={() => setIsJoinRoomOpen(true)}
        accentColor={accentColor}
        listenerCount={activeListenerCount}
        listenerStatus={listenersStatus}
        onOpenLofi={handleEnterLofi}
        lofiCount={lofiSongs.length}
      />

      {/* Catalog sync status (permission / offline warnings, non-blocking) */}
      {catalogStatus === 'error' && (
        <div className="relative z-30 w-full px-6 py-2 text-center text-[11px] font-mono text-amber-300 bg-amber-500/10 border-b border-amber-500/20">
          Could not read the Firestore song catalog. Check that Firestore rules allow catalog reads and Anonymous Sign-In is
          enabled — showing locally available songs only.
        </div>
      )}

      {/* Dynamic Filter Bar (languages + active filter chips) */}
      <FilterBar
        allSongs={allSongs}
        activeFilters={activeFilters}
        onFiltersChange={handleFiltersChange}
        onOpenBrowse={() => setIsBrowseOpen(true)}
        accentColor={accentColor}
      />

      {/* Main content: Home view OR the now-playing display (stable shell) */}
      <div className="relative z-20 flex-1 flex flex-col min-h-0 overflow-hidden">
        {isHomeOpen ? (
          <HomeView
            allSongs={allSongs}
            recentlyPlayed={recentlyPlayed}
            favoriteIds={favoriteIds}
            onFilterClick={handleApplyFilter}
            onPlaySong={jumpToSong}
            onClose={() => setIsHomeOpen(false)}
            onAddSong={() => setIsUploadOpen(true)}
            accentColor={accentColor}
          />
        ) : (
          <section className="flex-1 flex flex-col items-center justify-center px-4 py-2 max-w-xl mx-auto w-full min-h-0 overflow-y-auto no-scrollbar">
            {/* Error / Skip Toast Alert */}
            {error && (
              <div className="w-full max-w-md mb-2 p-3 rounded-2xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between shadow-xl animate-in fade-in slide-in-from-top-2">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-400" />
                  <span>{error}</span>
                </div>
                <button
                  onClick={() => setError(null)}
                  className="text-neutral-400 hover:text-white font-bold ml-2 px-1"
                >
                  ×
                </button>
              </div>
            )}

            {/* Album Artwork with Vinyl Glow */}
            <AlbumArt
              currentSong={currentSong}
              isPlaying={isPlaying}
              isBuffering={isBuffering}
            />

            {/* Track Title, Movie, Singers, Genre Badge */}
            <TrackInfo
              currentSong={currentSong}
              isPlaying={isPlaying}
              activeFilters={activeFilters}
              onFilterClick={handleApplyFilter}
            />

            {/* Audio Visualizer Wave */}
            <div className="my-1">
              <AudioVisualizer
                isPlaying={isPlaying}
                isBuffering={isBuffering}
                accentColor={accentColor}
                barCount={20}
              />
            </div>
          </section>
        )}
      </div>

      {/* Persistent bottom player bar (always accessible) */}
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
        accentColor={accentColor}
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

      {/* Footer Branding */}
      <footer className="relative z-20 w-full py-3 px-6 text-center text-[11px] font-mono text-neutral-500 border-t border-white/5 backdrop-blur-sm flex flex-col sm:flex-row items-center justify-between gap-1">
        <div>
          RANDOM RADIO • Indian Music Library
        </div>
        <div className="flex items-center gap-3">
          <span>Press <kbd className="px-1 py-0.2 rounded bg-white/10 text-neutral-300">Space</kbd> to Play/Pause</span>
          <span>•</span>
          <button
            onClick={() => setIsShortcutsOpen(true)}
            className="text-neutral-400 hover:text-white underline underline-offset-2"
          >
            Shortcuts
          </button>
        </div>
      </footer>

      {/* Views & Modals & Overlays */}
      {/* 1. Start Radio Initial Gesture Overlay */}
      {!hasStarted && !isHomeOpen && (
        <StartRadioOverlay
          onStart={startRadio}
          allSongs={allSongs}
          accentColor={accentColor}
          onAddSong={() => setIsUploadOpen(true)}
        />
      )}

      {/* 2. Browse Library Drawer */}
      <BrowseDrawer
        isOpen={isBrowseOpen}
        onClose={() => setIsBrowseOpen(false)}
        allSongs={allSongs}
        activeFilters={activeFilters}
        onFiltersChange={handleFiltersChange}
      />

      {/* 3. Queue Slide-over Drawer */}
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
        accentColor={accentColor}
      />

      {/* 4. Search Modal */}
      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        allSongs={allSongs}
        onPlaySong={jumpToSong}
        accentColor={accentColor}
      />

      {/* 5. Favorites Modal */}
      <FavoritesModal
        isOpen={isFavoritesOpen}
        onClose={() => setIsFavoritesOpen(false)}
        favoriteSongs={getFavoriteSongs(allSongs)}
        onPlaySong={jumpToSong}
        onToggleFavorite={toggleFavorite}
        accentColor={accentColor}
      />

      {/* 6. Recently Played History Modal */}
      <HistoryModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        history={recentlyPlayed}
        onPlaySong={jumpToSong}
        onClearHistory={clearRecentlyPlayed}
        accentColor={accentColor}
      />

      {/* 7. My Library Management */}
      <MyLibraryModal
        isOpen={isLibraryOpen}
        onClose={() => setIsLibraryOpen(false)}
        allSongs={allSongs}
        onPlaySong={jumpToSong}
        onSongsChanged={handleSongsChanged}
        onOpenBulkImport={() => {
          setIsLibraryOpen(false);
          setIsBulkImportOpen(true);
        }}
        lofiSongs={lofiSongs}
        onOpenLofiUpload={() => {
          setIsLibraryOpen(false);
          setIsLofiUploadOpen(true);
        }}
        onConvertLofi={(song) => {
          setIsLibraryOpen(false);
          setConvertTarget(song);
        }}
        onViewOriginal={(song) => {
          setIsLibraryOpen(false);
          handleViewOriginal(song);
        }}
        accentColor={accentColor}
      />

      {/* Bulk Import Modal */}
      <BulkImportModal
        isOpen={isBulkImportOpen}
        onClose={() => setIsBulkImportOpen(false)}
        allSongs={allSongs}
        accentColor={accentColor}
      />

      {/* 8. Upload Song Modal */}
      <SongUploadModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        onSongAdded={handleCustomSongAdded}
        allSongs={allSongs}
        accentColor={accentColor}
      />

      {/* 8b. Lo-Fi modals (usable from radio mode via My Library) */}
      <LoFiUploadModal
        isOpen={isLofiUploadOpen}
        onClose={() => setIsLofiUploadOpen(false)}
        allSongs={allSongs}
        onSongAdded={handleCustomSongAdded}
        onLofiAdded={handleLofiAdded}
        accentColor={accentColor}
      />
      <LoFiConvertModal
        isOpen={Boolean(convertTarget)}
        onClose={() => setConvertTarget(null)}
        song={convertTarget}
        allSongs={allSongs}
        lofiSongs={lofiSongs}
        onConverted={handleLofiAdded}
        onViewOriginal={handleViewOriginal}
        accentColor={accentColor}
      />

      {/* 9. Keyboard Shortcuts Modal */}
      <ShortcutsModal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
      />

      {/* 10. Create Listening Room Modal */}
      <CreateRoomModal
        isOpen={isCreateRoomOpen}
        onClose={() => setIsCreateRoomOpen(false)}
        onRoomCreated={handleEnterRoom}
        initialSongId={currentSong?.id}
        accentColor={accentColor}
      />

      {/* 11. Join Listening Room Modal */}
      <JoinRoomModal
        isOpen={isJoinRoomOpen}
        onClose={() => setIsJoinRoomOpen(false)}
        onRoomJoined={handleEnterRoom}
        accentColor={accentColor}
      />
    </main>
  );
}