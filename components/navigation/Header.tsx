'use client';

import React, { useState } from 'react';
import {
  Radio,
  Search,
  ListMusic,
  Heart,
  History,
  PlusCircle,
  Keyboard,
  Users,
  Plus,
  LogIn,
  Home,
  Compass,
  Library,
  Disc3,
} from 'lucide-react';
import type { ListenerStatus } from '@/hooks/useActiveListeners';

interface HeaderProps {
  isPlaying: boolean;
  queueCount: number;
  favoritesCount: number;
  onOpenHome: () => void;
  onOpenBrowse: () => void;
  onOpenSearch: () => void;
  onOpenQueue: () => void;
  onOpenFavorites: () => void;
  onOpenHistory: () => void;
  onOpenUpload: () => void;
  onOpenLibrary: () => void;
  onOpenShortcuts: () => void;
  onOpenCreateRoom: () => void;
  onOpenJoinRoom: () => void;
  onOpenLofi: () => void;
  lofiCount?: number;
  accentColor?: string;
  listenerCount?: number;
  listenerStatus?: ListenerStatus;
}

export function Header({
  isPlaying,
  queueCount,
  favoritesCount,
  onOpenHome,
  onOpenBrowse,
  onOpenSearch,
  onOpenQueue,
  onOpenFavorites,
  onOpenHistory,
  onOpenUpload,
  onOpenLibrary,
  onOpenShortcuts,
  onOpenCreateRoom,
  onOpenJoinRoom,
  onOpenLofi,
  lofiCount = 0,
  accentColor = '#f59e0b',
  listenerCount = 0,
  listenerStatus = 'idle',
}: HeaderProps) {
  const [showRoomDropdown, setShowRoomDropdown] = useState(false);

  return (
    <header className="relative z-30 w-full flex items-center justify-between px-4 sm:px-8 py-4 backdrop-blur-sm">
      {/* Brand Logo & Live Signal */}
      <div className="flex items-center gap-3">
        <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-white/10 border border-white/10 shadow-lg">
          <Radio className="w-5 h-5 text-white" />
          {isPlaying && (
            <span
              className="absolute -top-1 -right-1 w-3 h-3 rounded-full animate-ping opacity-75"
              style={{ backgroundColor: accentColor }}
            />
          )}
          <span
            className={`absolute -top-1 -right-1 w-3 h-3 rounded-full border-2 border-neutral-900 ${
              isPlaying ? 'bg-emerald-400' : 'bg-neutral-500'
            }`}
          />
        </div>

        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg sm:text-xl font-black text-white tracking-wider uppercase">
              Random Radio
            </h1>
            <span className="hidden md:inline-block px-2 py-0.5 rounded-full text-[10px] font-mono uppercase font-bold tracking-widest bg-white/10 text-neutral-300">
              Live Shuffled
            </span>
          </div>
          <p className="text-[11px] text-neutral-400 font-mono hidden sm:block">
            Continuous • Infinite • Zero Ads
          </p>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-1 sm:gap-2">
        {/* LIVE LISTENERS INDICATOR */}
        {listenerStatus === 'available' && (
          <div
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 transition-colors"
            title="People listening right now"
            aria-label={`${listenerCount} listening now`}
          >
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
            </span>
            <span className="text-xs font-bold text-neutral-200 tabular-nums">
              {listenerCount}
            </span>
            <span className="hidden lg:inline text-[10px] font-mono text-neutral-400">
              listening now
            </span>
          </div>
        )}
        {listenerStatus === 'unavailable' && (
          <div
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-neutral-500 transition-colors"
            title="Listener count unavailable"
            aria-label="Listener count unavailable"
          >
            <span className="relative inline-flex rounded-full h-2 w-2 bg-neutral-500" />
            <span className="hidden lg:inline text-[10px] font-mono text-neutral-500">
              listeners unavailable
            </span>
          </div>
        )}

        {/* ROOMS BUTTON WITH DROPDOWN */}
        <div className="relative">
          <button
            onClick={() => setShowRoomDropdown((prev) => !prev)}
            aria-label="Listening Rooms"
            className="p-2 sm:px-3 sm:py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 hover:text-amber-200 transition-all flex items-center gap-1.5 text-xs font-bold shadow-md active:scale-95"
          >
            <Users className="w-4 h-4 text-amber-400" />
            <span>Rooms</span>
          </button>

          {showRoomDropdown && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setShowRoomDropdown(false)}
              />
              <div className="absolute right-0 top-full mt-2 w-48 bg-neutral-900 border border-white/15 rounded-2xl shadow-2xl p-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
                <button
                  onClick={() => {
                    setShowRoomDropdown(false);
                    onOpenCreateRoom();
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold text-white hover:bg-white/10 flex items-center gap-2 transition-colors"
                >
                  <Plus className="w-4 h-4 text-amber-400" />
                  <span>Create Room</span>
                </button>
                <button
                  onClick={() => {
                    setShowRoomDropdown(false);
                    onOpenJoinRoom();
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold text-white hover:bg-white/10 flex items-center gap-2 transition-colors"
                >
                  <LogIn className="w-4 h-4 text-emerald-400" />
                  <span>Join Room</span>
                </button>
              </div>
            </>
          )}
        </div>

        {/* Home */}
        <button
          onClick={onOpenHome}
          aria-label="Home"
          title="Home"
          className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 hover:text-white transition-all flex items-center gap-2 text-xs font-medium"
        >
          <Home className="w-4 h-4" />
          <span className="hidden md:inline">Home</span>
        </button>

        {/* Browse */}
        <button
          onClick={onOpenBrowse}
          aria-label="Browse library"
          title="Browse library"
          className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 hover:text-white transition-all flex items-center gap-2 text-xs font-medium"
        >
          <Compass className="w-4 h-4" />
          <span className="hidden md:inline">Browse</span>
        </button>

        {/* Search */}
        <button
          onClick={onOpenSearch}
          aria-label="Search songs"
          title="Search library (/ or Ctrl+K)"
          className="p-2 sm:px-3 sm:py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 hover:text-white transition-all flex items-center gap-2 text-xs font-medium"
        >
          <Search className="w-4 h-4" />
          <span className="hidden md:inline">Search</span>
          <kbd className="hidden lg:inline-block px-1.5 py-0.5 rounded bg-white/10 text-[9px] font-mono text-neutral-400">
            /
          </kbd>
        </button>

        {/* Favorites */}
        <button
          onClick={onOpenFavorites}
          aria-label="View favorite songs"
          title="Favorites"
          className="p-2 sm:px-3 sm:py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 hover:text-white transition-all flex items-center gap-1.5 text-xs font-medium"
        >
          <Heart className="w-4 h-4 text-rose-400" />
          <span className="hidden sm:inline">Favorites</span>
          {favoritesCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-rose-500/20 text-rose-300 font-mono">
              {favoritesCount}
            </span>
          )}
        </button>

        {/* History */}
        <button
          onClick={onOpenHistory}
          aria-label="Recently played tracks"
          title="Recently Played"
          className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 hover:text-white transition-all"
        >
          <History className="w-4 h-4" />
        </button>

        {/* My Library */}
        <button
          onClick={onOpenLibrary}
          aria-label="My Library"
          title="My Library"
          className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 hover:text-white transition-all flex items-center gap-1.5 text-xs font-medium"
        >
          <Library className="w-4 h-4 text-emerald-400" />
          <span className="hidden lg:inline">My Library</span>
        </button>

        {/* Lo-Fi Mode */}
        <button
          onClick={onOpenLofi}
          aria-label="Lo-Fi Mode"
          title="Lo-Fi Mode — chill versions"
          className="p-2 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-500/40 text-violet-300 hover:text-violet-200 transition-all flex items-center gap-1.5 text-xs font-bold"
        >
          <Disc3 className="w-4 h-4" />
          <span className="hidden lg:inline">Lo-Fi</span>
          {lofiCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-violet-500/30 text-violet-100 font-mono">
              {lofiCount}
            </span>
          )}
        </button>

        {/* Upload / Custom */}
        <button
          onClick={onOpenUpload}
          aria-label="Add or upload song"
          title="Add Song / Broadcast"
          className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 hover:text-white transition-all hidden sm:flex"
        >
          <PlusCircle className="w-4 h-4" />
        </button>

        {/* Queue Drawer Button */}
        <button
          onClick={onOpenQueue}
          aria-label="Open queue drawer"
          title="Playback Queue (Q)"
          className="relative p-2 sm:px-3 sm:py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 hover:text-white transition-all flex items-center gap-1.5 text-xs font-medium"
        >
          <ListMusic className="w-4 h-4" />
          <span className="hidden sm:inline">Queue</span>
          {queueCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 text-white font-mono">
              {queueCount}
            </span>
          )}
        </button>

        {/* Keyboard Shortcuts Info */}
        <button
          onClick={onOpenShortcuts}
          aria-label="View keyboard shortcuts"
          title="Keyboard Shortcuts"
          className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-400 hover:text-white transition-all hidden lg:flex"
        >
          <Keyboard className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
