'use client';

import React, { useState } from 'react';
import { Song } from '@/types/music';
import { useRoom } from '@/hooks/useRoom';
import { useRoomPlayback } from '@/hooks/useRoomPlayback';
import { useActiveListeners } from '@/hooks/useActiveListeners';

import { RoomHeader } from './RoomHeader';
import { RoomQueue } from './RoomQueue';
import { ParticipantList } from './ParticipantList';
import { RoomChat } from './RoomChat';
import { RoomSearchDrawer } from './RoomSearchDrawer';
import { RoomSettingsModal } from './RoomSettingsModal';

import { AlbumArt } from '@/components/player/AlbumArt';
import { TrackInfo } from '@/components/player/TrackInfo';
import { ProgressBar } from '@/components/player/ProgressBar';
import { VolumeControl } from '@/components/player/VolumeControl';
import { AudioVisualizer } from '@/components/player/AudioVisualizer';

import {
  Play,
  Pause,
  SkipForward,
  Volume2,
  ListMusic,
  Users,
  MessageSquare,
  Search,
  Sparkles,
  Headphones,
  Radio,
} from 'lucide-react';

interface RoomViewProps {
  roomCode: string;
  allSongs: Song[];
  onLeaveRoom: () => void;
}

type TabType = 'queue' | 'people' | 'chat';

export function RoomView({ roomCode, allSongs, onLeaveRoom }: RoomViewProps) {
  const [activeTab, setActiveTab] = useState<TabType>('queue');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const roomHook = useRoom(roomCode);
  const {
    room,
    isLoading,
    user,
    isHost,
    canControl,
    canAddSongs,
    addSong,
    removeSong,
    sendMessage,
    updateSettings,
  } = roomHook;

  const playbackHook = useRoomPlayback({
    room,
    user,
    allSongs,
    isHost,
    canControl,
  });

  const {
    currentSong,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    isBuffering,
    hasStartedAudio,
    startRoomAudio,
    togglePlay,
    seek,
    skipNext,
    setVolume,
    toggleMute,
  } = playbackHook;

  const accentColor = currentSong?.colorAccent || '#f59e0b';
  const participantsCount = room ? Object.values(room.participants).filter((p) => p.online).length : 0;

  // Live "X listening now" presence for this room
  const { activeListenerCount, listenerStatus: listenersStatus } = useActiveListeners({
    enabled: Boolean(room),
    isPlaying,
    currentSongId: currentSong?.id,
    roomCode,
    page: 'room',
  });

  if (isLoading || !room) {
    return (
      <div className="w-full min-h-screen bg-neutral-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="w-12 h-12 border-3 border-amber-400/20 border-t-amber-400 rounded-full animate-spin mb-4" />
        <h3 className="text-lg font-bold text-white">Connecting to Room {roomCode}...</h3>
        <p className="text-xs text-neutral-400 font-mono mt-1">Syncing real-time audio session</p>
      </div>
    );
  }

  return (
    <div className="relative w-full min-h-screen bg-neutral-950 text-white overflow-hidden flex flex-col justify-between select-none">
      {/* Ambient background glow */}
      <div
        className="fixed inset-0 pointer-events-none transition-all duration-1000 blur-[140px] opacity-30"
        style={{
          background: `radial-gradient(circle at 40% 40%, ${accentColor} 0%, transparent 65%)`,
        }}
      />

      {/* Room Header */}
      <RoomHeader
        room={room}
        isHost={isHost}
        participantCount={participantsCount}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onLeaveRoom={onLeaveRoom}
        accentColor={accentColor}
        listenerCount={activeListenerCount}
        listenerStatus={listenersStatus}
      />

      {/* Main Split Grid (Player on Left, Tabbed Side on Right) */}
      <div className="relative z-20 flex-1 grid grid-cols-1 lg:grid-cols-12 max-w-7xl mx-auto w-full p-3 sm:p-6 gap-6 overflow-hidden">
        {/* LEFT COLUMN: Main Synced Player */}
        <section className="lg:col-span-7 flex flex-col items-center justify-center">
          {/* Overlay to unlock audio if browser autoplay blocked */}
          {!hasStartedAudio && (
            <div className="w-full max-w-md mb-4 p-4 rounded-3xl bg-amber-500/15 border border-amber-500/30 text-center shadow-xl animate-pulse">
              <p className="text-xs font-semibold text-amber-300 mb-2 flex items-center justify-center gap-1.5">
                <Headphones className="w-4 h-4" />
                Click below to join live audio stream
              </p>
              <button
                onClick={startRoomAudio}
                className="px-6 py-2.5 rounded-2xl bg-white hover:bg-amber-100 text-neutral-950 font-bold text-xs shadow-lg transition-all active:scale-95"
              >
                ▶ Tune In with Room
              </button>
            </div>
          )}

          {/* Album Art with Synced Glow */}
          <AlbumArt
            currentSong={currentSong}
            isPlaying={isPlaying}
            isBuffering={isBuffering}
          />

          {/* Track Info */}
          <TrackInfo
            currentSong={currentSong}
            isPlaying={isPlaying}
          />

          {/* Audio Visualizer */}
          <div className="my-1">
            <AudioVisualizer
              isPlaying={isPlaying}
              isBuffering={isBuffering}
              accentColor={accentColor}
              barCount={20}
            />
          </div>

          {/* Progress Bar */}
          <ProgressBar
            currentTime={currentTime}
            duration={duration}
            bufferedTime={currentTime}
            onSeek={(t) => {
              if (canControl) seek(t);
            }}
            accentColor={accentColor}
          />

          {/* Synced Player Controls */}
          <div className="flex items-center justify-center gap-4 sm:gap-6 my-3 max-w-md mx-auto">
            {/* Play/Pause Button */}
            <button
              onClick={togglePlay}
              disabled={!canControl}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              title={
                canControl
                  ? isPlaying
                    ? 'Pause'
                    : 'Play'
                  : 'Only host can control playback'
              }
              className={`relative group p-4 sm:p-5 rounded-full shadow-2xl active:scale-95 transition-all ${
                canControl
                  ? 'bg-white text-neutral-950 cursor-pointer'
                  : 'bg-white/40 text-neutral-700 cursor-not-allowed opacity-60'
              }`}
            >
              <div
                className="absolute inset-0 rounded-full blur-md opacity-50 group-hover:opacity-80 transition-opacity"
                style={{ backgroundColor: accentColor }}
              />
              <div className="relative z-10">
                {isPlaying ? (
                  <Pause className="w-7 h-7 fill-current" />
                ) : (
                  <Play className="w-7 h-7 fill-current translate-x-0.5" />
                )}
              </div>
            </button>

            {/* Skip Next Button */}
            <button
              onClick={skipNext}
              disabled={!canControl}
              aria-label="Skip to next track"
              title={canControl ? 'Skip Track' : 'Only host can skip track'}
              className={`p-3 rounded-full transition-all ${
                canControl
                  ? 'text-neutral-300 hover:text-white hover:bg-white/10 active:scale-95'
                  : 'text-neutral-600 cursor-not-allowed'
              }`}
            >
              <SkipForward className="w-6 h-6 fill-current" />
            </button>
          </div>

          {/* Volume Control */}
          <div className="w-full max-w-md flex items-center justify-between px-4 mt-1">
            <VolumeControl
              volume={volume}
              isMuted={isMuted}
              onVolumeChange={setVolume}
              onToggleMute={toggleMute}
              accentColor={accentColor}
            />

            {!canControl && (
              <span className="text-[11px] text-neutral-500 font-mono">
                Host controls playback
              </span>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: Tabbed Panel (Queue, People, Chat) */}
        <section className="lg:col-span-5 flex flex-col h-[480px] lg:h-[560px] bg-neutral-900/80 border border-white/10 rounded-3xl shadow-2xl overflow-hidden backdrop-blur-xl">
          {/* Tabs Navigation */}
          <div className="grid grid-cols-3 border-b border-white/10 bg-neutral-950/40 p-1.5 gap-1 text-xs">
            <button
              onClick={() => setActiveTab('queue')}
              className={`py-2 px-3 rounded-xl font-semibold flex items-center justify-center gap-1.5 transition-all ${
                activeTab === 'queue'
                  ? 'bg-white/15 text-white shadow-sm'
                  : 'text-neutral-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <ListMusic className="w-3.5 h-3.5" />
              <span>Queue ({room.queue.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('people')}
              className={`py-2 px-3 rounded-xl font-semibold flex items-center justify-center gap-1.5 transition-all ${
                activeTab === 'people'
                  ? 'bg-white/15 text-white shadow-sm'
                  : 'text-neutral-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>People ({participantsCount})</span>
            </button>

            <button
              onClick={() => setActiveTab('chat')}
              className={`py-2 px-3 rounded-xl font-semibold flex items-center justify-center gap-1.5 transition-all ${
                activeTab === 'chat'
                  ? 'bg-white/15 text-white shadow-sm'
                  : 'text-neutral-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Chat</span>
            </button>
          </div>

          {/* Active Tab Panel Body */}
          <div className="flex-1 overflow-hidden">
            {activeTab === 'queue' && (
              <RoomQueue
                currentSong={currentSong}
                queue={room.queue}
                allSongs={allSongs}
                currentUserId={user.userId}
                isHost={isHost}
                canAdd={canAddSongs}
                onOpenSearch={() => setIsSearchOpen(true)}
                onRemoveItem={removeSong}
                accentColor={accentColor}
              />
            )}

            {activeTab === 'people' && (
              <ParticipantList
                participants={room.participants}
                currentUserId={user.userId}
                accentColor={accentColor}
              />
            )}

            {activeTab === 'chat' && (
              <RoomChat
                messages={room.messages}
                currentUser={user}
                onSendMessage={sendMessage}
                accentColor={accentColor}
              />
            )}
          </div>
        </section>
      </div>

      {/* Footer Status */}
      <footer className="relative z-20 w-full py-2.5 px-6 text-center text-[11px] font-mono text-neutral-500 border-t border-white/5 backdrop-blur-sm flex items-center justify-between">
        <div>
          LISTENING ROOM • Room Code: <span className="text-amber-400 font-bold">{room.metadata.code}</span>
        </div>
        <div className="flex items-center gap-2">
          <span>Synced by Random Radio Realtime Engine</span>
        </div>
      </footer>

      {/* Search Drawer Modal for Adding Songs */}
      <RoomSearchDrawer
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        allSongs={allSongs}
        onAddSongToQueue={(songId, title) => addSong(songId, title)}
        accentColor={accentColor}
      />

      {/* Room Settings Modal */}
      <RoomSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={room.settings}
        onUpdateSettings={updateSettings}
      />
    </div>
  );
}
