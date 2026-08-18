'use client';

import React from 'react';
import { Keyboard, X } from 'lucide-react';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { key: 'Space', desc: 'Play / Pause playback' },
  { key: '→', desc: 'Next randomized track' },
  { key: '←', desc: 'Previous track (or replay from start)' },
  { key: 'M', desc: 'Toggle Mute' },
  { key: 'S', desc: 'Reshuffle upcoming queue' },
  { key: 'F or L', desc: 'Favorite / Unfavorite current track' },
  { key: 'Q', desc: 'Toggle Queue Drawer' },
  { key: '/ or Ctrl+K', desc: 'Open Song Search' },
  { key: 'Esc', desc: 'Close any active modal or drawer' },
];

export function ShortcutsModal({ isOpen, onClose }: ShortcutsModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-md transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Dialog */}
      <div className="relative z-10 w-full max-w-md bg-neutral-900 border border-white/15 rounded-3xl shadow-2xl overflow-hidden p-6 animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/10 text-white">
              <Keyboard className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-white">Keyboard Controls</h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Close shortcuts"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2.5">
          {SHORTCUTS.map((s) => (
            <div
              key={s.key}
              className="flex items-center justify-between py-1.5 px-2 rounded-lg bg-white/5 text-xs"
            >
              <span className="text-neutral-300 font-medium">{s.desc}</span>
              <kbd className="px-2 py-1 rounded bg-white/10 text-amber-300 font-mono font-bold text-[11px] border border-white/10 shadow-sm">
                {s.key}
              </kbd>
            </div>
          ))}
        </div>

        <div className="mt-5 pt-3 border-t border-white/10 text-center">
          <p className="text-[11px] font-mono text-neutral-500">
            Shortcuts are automatically disabled when typing in search or input fields
          </p>
        </div>
      </div>
    </div>
  );
}
