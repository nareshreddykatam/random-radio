'use client';

import React from 'react';
import { Settings, X, Shield, Users, Radio } from 'lucide-react';
import { RoomSettings } from '@/types/room';

interface RoomSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: RoomSettings;
  onUpdateSettings: (settings: Partial<RoomSettings>) => void;
}

export function RoomSettingsModal({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
}: RoomSettingsModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-md"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md bg-neutral-900 border border-white/15 rounded-3xl shadow-2xl p-6 animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/10 text-white">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Room Settings</h3>
              <p className="text-xs text-neutral-400 font-mono">
                Host permission controls
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4 text-xs">
          {/* Allow anyone to add songs */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-white/5 border border-white/5">
            <div>
              <h4 className="font-semibold text-white">Allow anyone to add songs</h4>
              <p className="text-[11px] text-neutral-400 mt-0.5">
                All participants can search and queue songs
              </p>
            </div>
            <button
              onClick={() =>
                onUpdateSettings({ allowEveryoneToAdd: !settings.allowEveryoneToAdd })
              }
              className={`w-11 h-6 rounded-full p-1 transition-colors flex items-center ${
                settings.allowEveryoneToAdd ? 'bg-amber-500 justify-end' : 'bg-neutral-700 justify-start'
              }`}
            >
              <div className="w-4 h-4 rounded-full bg-white shadow-md" />
            </button>
          </div>

          {/* Allow anyone to control playback */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-white/5 border border-white/5">
            <div>
              <h4 className="font-semibold text-white">Allow anyone to control playback</h4>
              <p className="text-[11px] text-neutral-400 mt-0.5">
                Listeners can play, pause, seek, and skip
              </p>
            </div>
            <button
              onClick={() =>
                onUpdateSettings({
                  allowEveryoneToControl: !settings.allowEveryoneToControl,
                })
              }
              className={`w-11 h-6 rounded-full p-1 transition-colors flex items-center ${
                settings.allowEveryoneToControl ? 'bg-amber-500 justify-end' : 'bg-neutral-700 justify-start'
              }`}
            >
              <div className="w-4 h-4 rounded-full bg-white shadow-md" />
            </button>
          </div>
        </div>

        <div className="mt-6 pt-3 border-t border-white/10 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-white hover:bg-amber-100 text-neutral-950 font-bold text-xs"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
