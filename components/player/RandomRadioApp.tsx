'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Song } from '@/types/music';
import { getAllSongs } from '@/lib/dataProvider';
import { useRadioPlayer } from '@/hooks/useRadioPlayer';
import { useFavorites } from '@/hooks/useFavorites';
import { useMediaSession } from '@/hooks/useMediaSession';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';

import { Header } from '@/components/navigation/Header';
import { GenreBar } from '@/components/navigation/GenreBar';
import { AlbumArt } from '@/components/player/AlbumArt';
import { TrackInfo } from '@/components/player/TrackInfo';
import { ProgressBar } from '@/components/player/ProgressBar';
import { PlayerControls } from '@/components/player/PlayerControls';
import { VolumeControl } from '@/components/player/VolumeControl';
import { AudioVisualizer } from '@/components/player/AudioVisualizer';

import { QueueDrawer } from '@/components/queue/QueueDrawer';
import { SearchModal } from '@/components/search/SearchModal';
import { FavoritesModal } from '@/components/library/FavoritesModal';
import { HistoryModal } from '@/components/library/HistoryModal';
import { ShortcutsModal } from '@/components/modals/ShortcutsModal';
import { SongUploadModal } from '@/components/modals/SongUploadModal';
import { StartRadioOverlay } from '@/components/modals/StartRadioOverlay';

import { CreateRoomModal } from '@/components/rooms/CreateRoomModal';
import { JoinRoomModal } from '@/components/rooms/JoinRoomModal';
import { RoomView } from '@/components/rooms/RoomView';

import { AlertCircle } from 'lucide-react';

export function RandomRadioApp() {
  const [allSongs, setAllSongs] = useState<Song[]>([]);
  const [isCatalogLoaded, setIsCatalogLoaded] = useState(false);

  // Active Listening Room state (null = Solo Mode, string = Room Mode)
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);

  // Modal open states
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isFavoritesOpen, setIsFavoritesOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isCreateRoomOpen, setIsCreateRoomOpen] = useState(false);
  const [isJoinRoomOpen, setIsJoinRoomOpen] = useState(false);

  // Favorites hook
  const { favoriteIds, toggleFavorite, isFavorite, getFavoriteSongs } = useFavorites();

  // Load initial catalog
  useEffect(() => {
    async function loadCatalog() {
      try {
        const songs = await getAllSongs();
        setAllSongs(songs);
      } catch (err) {
        console.error('Failed to load songs:', err);
      } finally {
        setIsCatalogLoaded(true);
      }
    }
    loadCatalog();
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
    activeGenre,
    repeatMode,
    isShuffle,
    error,
    isBuffering,
    currentSong,
    queue,
    currentIndex,
    history,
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
    setGenre,
    jumpToSong,
    removeFromQueue,
    reshuffle,
    toggleShuffle,
    toggleRepeatMode,
    setError,
  } = player;

  // Active accent color
  const accentColor = currentSong?.colorAccent || '#f59e0b';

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
    setIsQueueOpen(false);
    setIsSearchOpen(false);
    setIsFavoritesOpen(false);
    setIsHistoryOpen(false);
    setIsUploadOpen(false);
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

  // Custom song added callback
  const handleCustomSongAdded = useCallback(
    (newSong: Song) => {
      setAllSongs((prev) => [newSong, ...prev]);
      jumpToSong(newSong.id);
    },
    [jumpToSong]
  );

  // Handle entering room
  const handleEnterRoom = useCallback(
    (code: string) => {
      pause(); // Pause solo radio
      setActiveRoomCode(code);
    },
    [pause]
  );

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

  // Otherwise, render Solo Random Radio
  return (
    <main className="relative w-full min-h-screen bg-neutral-950 text-white overflow-hidden flex flex-col justify-between select-none">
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
        activeGenre={activeGenre}
        queueCount={Math.max(0, queue.length - currentIndex - 1)}
        favoritesCount={favoriteIds.length}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenQueue={() => setIsQueueOpen(true)}
        onOpenFavorites={() => setIsFavoritesOpen(true)}
        onOpenHistory={() => setIsHistoryOpen(true)}
        onOpenUpload={() => setIsUploadOpen(true)}
        onOpenShortcuts={() => setIsShortcutsOpen(true)}
        onOpenCreateRoom={() => setIsCreateRoomOpen(true)}
        onOpenJoinRoom={() => setIsJoinRoomOpen(true)}
        accentColor={accentColor}
      />

      {/* Genre Filter Bar */}
      <GenreBar
        activeGenre={activeGenre}
        onSelectGenre={setGenre}
        accentColor={accentColor}
      />

      {/* Center Main Player Body */}
      <section className="relative z-20 flex-1 flex flex-col items-center justify-center px-4 py-2 max-w-xl mx-auto w-full">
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

        {/* Track Title, Artist, Album, Genre Badge */}
        <TrackInfo
          currentSong={currentSong}
          isPlaying={isPlaying}
          onGenreClick={setGenre}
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

        {/* Interactive Scrubber / Progress Bar */}
        <ProgressBar
          currentTime={currentTime}
          duration={duration}
          bufferedTime={bufferedTime}
          onSeek={seek}
          accentColor={accentColor}
        />

        {/* Playback Controls (Hero Play, Next, Prev, Shuffle, Repeat, Fav) */}
        <PlayerControls
          isPlaying={isPlaying}
          isBuffering={isBuffering}
          isShuffle={isShuffle}
          repeatMode={repeatMode}
          isFavorite={currentSong ? isFavorite(currentSong.id) : false}
          onTogglePlay={togglePlay}
          onNext={next}
          onPrevious={previous}
          onToggleShuffle={toggleShuffle}
          onToggleRepeat={toggleRepeatMode}
          onToggleFavorite={() => {
            if (currentSong) toggleFavorite(currentSong.id);
          }}
          accentColor={accentColor}
        />

        {/* Volume & Bottom Options */}
        <div className="w-full max-w-md flex items-center justify-between px-4 mt-1">
          <VolumeControl
            volume={volume}
            isMuted={isMuted}
            onVolumeChange={setVolume}
            onToggleMute={toggleMute}
            accentColor={accentColor}
          />

          <button
            onClick={() => setIsQueueOpen(true)}
            className="text-xs text-neutral-400 hover:text-white transition-colors font-medium flex items-center gap-1.5 py-1 px-2.5 rounded-lg hover:bg-white/5"
          >
            <span>Upcoming:</span>
            <span className="font-mono text-amber-300">
              {Math.max(0, queue.length - currentIndex - 1)}
            </span>
          </button>
        </div>
      </section>

      {/* Footer Branding */}
      <footer className="relative z-20 w-full py-3 px-6 text-center text-[11px] font-mono text-neutral-500 border-t border-white/5 backdrop-blur-sm flex flex-col sm:flex-row items-center justify-between gap-1">
        <div>
          RANDOM RADIO • Continuous Shuffled Web Station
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

      {/* Modals & Overlays */}
      {/* 1. Start Radio Initial Gesture Overlay */}
      {!hasStarted && (
        <StartRadioOverlay
          onStart={startRadio}
          accentColor={accentColor}
        />
      )}

      {/* 2. Queue Slide-over Drawer */}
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

      {/* 3. Search Modal */}
      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        allSongs={allSongs}
        onPlaySong={jumpToSong}
        accentColor={accentColor}
      />

      {/* 4. Favorites Modal */}
      <FavoritesModal
        isOpen={isFavoritesOpen}
        onClose={() => setIsFavoritesOpen(false)}
        favoriteSongs={getFavoriteSongs(allSongs)}
        onPlaySong={jumpToSong}
        onToggleFavorite={toggleFavorite}
        accentColor={accentColor}
      />

      {/* 5. Recently Played History Modal */}
      <HistoryModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        history={recentlyPlayed}
        onPlaySong={jumpToSong}
        onClearHistory={() => {}}
        accentColor={accentColor}
      />

      {/* 6. Upload Song Modal */}
      <SongUploadModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        onSongAdded={handleCustomSongAdded}
        accentColor={accentColor}
      />

      {/* 7. Keyboard Shortcuts Modal */}
      <ShortcutsModal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
      />

      {/* 8. Create Listening Room Modal */}
      <CreateRoomModal
        isOpen={isCreateRoomOpen}
        onClose={() => setIsCreateRoomOpen(false)}
        onRoomCreated={handleEnterRoom}
        initialSongId={currentSong?.id}
        accentColor={accentColor}
      />

      {/* 9. Join Listening Room Modal */}
      <JoinRoomModal
        isOpen={isJoinRoomOpen}
        onClose={() => setIsJoinRoomOpen(false)}
        onRoomJoined={handleEnterRoom}
        accentColor={accentColor}
      />
    </main>
  );
}
