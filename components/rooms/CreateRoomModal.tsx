'use client';

import React, { useState } from 'react';
import { Users, X, Sparkles, Headphones } from 'lucide-react';
import { createRoom, getUserProfile } from '@/lib/roomService';
import { Song } from '@/types/music';

interface CreateRoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRoomCreated: (roomCode: string) => void;
  initialSongId?: string;
  accentColor?: string;
}

export function CreateRoomModal({
  isOpen,
  onClose,
  onRoomCreated,
  initialSongId,
  accentColor = '#f59e0b',
}: CreateRoomModalProps) {
  const [userName, setUserName] = useState(() => getUserProfile().name);
  const [roomName, setRoomName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName.trim()) return;

    setIsSubmitting(true);
    try {
      const result = await createRoom(userName, roomName, initialSongId || 'track-1');
      onRoomCreated(result.roomCode);
      onClose();
    } catch (err) {
      console.error('Failed to create room:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Dialog */}
      <div className="relative z-10 w-full max-w-md bg-neutral-900 border border-white/15 rounded-3xl shadow-2xl overflow-hidden p-6 animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-5">
          <div className="flex items-center gap-2.5">
            <div
              className="p-2 rounded-xl text-neutral-950 font-bold"
              style={{ backgroundColor: accentColor }}
            >
              <Headphones className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Create Listening Room</h3>
              <p className="text-xs text-neutral-400 font-mono">
                Stream synchronized music with friends
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block text-neutral-300 font-semibold mb-1">
              Your Name / Nickname *
            </label>
            <input
              type="text"
              required
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              placeholder="e.g. Naresh"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white placeholder-neutral-500 text-sm focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-neutral-300 font-semibold mb-1">
              Room Name (Optional)
            </label>
            <input
              type="text"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="e.g. Night Drive Sessions"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white placeholder-neutral-500 text-sm focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="p-3 rounded-2xl bg-white/5 border border-white/5 text-[11px] text-neutral-400 space-y-1">
            <p className="font-semibold text-neutral-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              How Listening Rooms Work:
            </p>
            <ul className="list-disc list-inside space-y-0.5 text-neutral-400">
              <li>A short 6-digit room code is generated for you.</li>
              <li>Friends who join will hear the exact same song at the exact same second.</li>
              <li>Anyone in the room can search and add songs to the shared queue.</li>
            </ul>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !userName.trim()}
              className="px-6 py-2.5 rounded-xl bg-white hover:bg-amber-100 text-neutral-950 font-bold transition-all disabled:opacity-50 flex items-center gap-2"
            >
              <Users className="w-4 h-4" />
              {isSubmitting ? 'Creating...' : 'Create & Join Room'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
