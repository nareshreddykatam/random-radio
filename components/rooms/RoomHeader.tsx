'use client';

import React, { useState } from 'react';
import {
  Share2,
  Copy,
  Check,
  Users,
  Settings,
  LogOut,
  Radio,
  Sparkles,
} from 'lucide-react';
import { RoomState } from '@/types/room';
import type { ListenerStatus } from '@/hooks/useActiveListeners';

interface RoomHeaderProps {
  room: RoomState;
  isHost: boolean;
  participantCount: number;
  onOpenSettings?: () => void;
  onLeaveRoom: () => void;
  accentColor?: string;
  listenerCount?: number;
  listenerStatus?: ListenerStatus;
}

export function RoomHeader({
  room,
  isHost,
  participantCount,
  onOpenSettings,
  onLeaveRoom,
  accentColor = '#f59e0b',
  listenerCount = 0,
  listenerStatus = 'idle',
}: RoomHeaderProps) {
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    const roomUrl = `${window.location.origin}/room/${room.metadata.code}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Join my listening room: ${room.metadata.name}`,
          text: `Listen to synchronized music with me on Random Radio! Room code: ${room.metadata.code}`,
          url: roomUrl,
        });
        return;
      } catch (e) {}
    }

    try {
      await navigator.clipboard.writeText(roomUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {}
  };

  return (
    <header className="relative z-30 w-full flex items-center justify-between px-4 sm:px-8 py-3.5 backdrop-blur-md border-b border-white/10">
      {/* Left: Room Brand & Code */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-white/10 border border-white/10 shadow-lg flex-shrink-0">
          <Radio className="w-5 h-5 text-white" />
          <span
            className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-emerald-400 border-2 border-neutral-900 animate-pulse"
          />
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-black text-white tracking-wide truncate max-w-[160px] sm:max-w-xs">
              {room.metadata.name}
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase font-bold tracking-widest bg-amber-500/20 text-amber-300 border border-amber-500/30 flex-shrink-0">
              {room.metadata.code}
            </span>
          </div>
          <p className="text-[11px] text-neutral-400 font-mono flex items-center gap-2">
            <span className="flex items-center gap-1 text-emerald-400 font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              Synced Session
            </span>
            {isHost && <span>• You are Host</span>}
          </p>
        </div>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        {/* Share Button */}
        <button
          onClick={handleShare}
          aria-label="Share room link"
          title="Share room link or copy code"
          className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white transition-all flex items-center gap-1.5 text-xs font-medium shadow-md"
        >
          {copied ? (
            <>
              <Check className="w-4 h-4 text-emerald-400" />
              <span className="text-emerald-400 font-semibold">Copied!</span>
            </>
          ) : (
            <>
              <Share2 className="w-4 h-4 text-amber-400" />
              <span className="hidden sm:inline">Share</span>
            </>
          )}
        </button>

        {/* Global listeners pill */}
        {listenerStatus === 'available' && (
          <div
            className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-neutral-300 flex items-center gap-1.5 text-xs font-mono"
            title="People listening right now"
            aria-label={`${listenerCount} listening now`}
          >
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
            </span>
            <span className="text-xs font-bold text-neutral-200 tabular-nums">{listenerCount}</span>
          </div>
        )}
        {listenerStatus === 'unavailable' && (
          <div
            className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-neutral-500 flex items-center gap-1.5 text-xs font-mono"
            title="Listener count unavailable"
            aria-label="Listener count unavailable"
          >
            <span className="relative inline-flex rounded-full h-2 w-2 bg-neutral-500" />
          </div>
        )}

        {/* Participants count pill */}
        <div className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-neutral-300 flex items-center gap-1.5 text-xs font-mono">
          <Users className="w-4 h-4 text-neutral-400" />
          <span>{participantCount}</span>
        </div>

        {/* Host Settings */}
        {isHost && onOpenSettings && (
          <button
            onClick={onOpenSettings}
            aria-label="Room settings"
            title="Room Settings"
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 hover:text-white transition-colors"
          >
            <Settings className="w-4 h-4" />
          </button>
        )}

        {/* Leave Room Button */}
        <button
          onClick={onLeaveRoom}
          aria-label="Leave room"
          title="Leave Room (Back to Solo Radio)"
          className="p-2 sm:px-3 sm:py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-300 hover:text-rose-200 transition-colors flex items-center gap-1.5 text-xs font-medium"
        >
          <LogOut className="w-4 h-4" />
          <span className="hidden md:inline">Exit Room</span>
        </button>
      </div>
    </header>
  );
}
