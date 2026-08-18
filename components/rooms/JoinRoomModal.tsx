'use client';

import React, { useState } from 'react';
import { LogIn, X, AlertCircle } from 'lucide-react';
import { joinRoom, getUserProfile } from '@/lib/roomService';

interface JoinRoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRoomJoined: (roomCode: string) => void;
  initialCode?: string;
  accentColor?: string;
}

export function JoinRoomModal({
  isOpen,
  onClose,
  onRoomJoined,
  initialCode = '',
  accentColor = '#f59e0b',
}: JoinRoomModalProps) {
  const [code, setCode] = useState(initialCode);
  const [userName, setUserName] = useState(() => getUserProfile().name);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) {
      setError('Please enter a 6-digit room code.');
      return;
    }
    if (!userName.trim()) {
      setError('Please enter your name.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await joinRoom(cleanCode, userName);
      if (result) {
        onRoomJoined(cleanCode);
        onClose();
      } else {
        setError(`Room "${cleanCode}" not found. Please check the code and try again.`);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to join room.');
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
              <LogIn className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Join Listening Room</h3>
              <p className="text-xs text-neutral-400 font-mono">
                Enter code to tune in with friends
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
              Room Code *
            </label>
            <input
              type="text"
              required
              maxLength={8}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. 7XK92P"
              className="w-full px-3.5 py-3 rounded-xl bg-white/5 border border-white/10 text-white font-mono text-center tracking-widest text-lg uppercase placeholder-neutral-600 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-neutral-300 font-semibold mb-1">
              Your Name *
            </label>
            <input
              type="text"
              required
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              placeholder="e.g. Rahul"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white placeholder-neutral-500 text-sm focus:outline-none focus:border-amber-500"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-300 flex items-center gap-2 text-xs">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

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
              disabled={isSubmitting || !code.trim() || !userName.trim()}
              className="px-6 py-2.5 rounded-xl bg-white hover:bg-amber-100 text-neutral-950 font-bold transition-all disabled:opacity-50 flex items-center gap-2"
            >
              <LogIn className="w-4 h-4" />
              {isSubmitting ? 'Joining...' : 'Join Room'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
