'use client';

import React from 'react';
import { VolumeX, Volume, Volume1, Volume2 } from 'lucide-react';

interface VolumeControlProps {
  volume: number;
  isMuted: boolean;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
  accentColor?: string;
}

export function VolumeControl({
  volume,
  isMuted,
  onVolumeChange,
  onToggleMute,
  accentColor = '#f59e0b',
}: VolumeControlProps) {
  const currentLevel = isMuted ? 0 : volume;

  const renderVolumeIcon = () => {
    if (isMuted || currentLevel === 0) {
      return <VolumeX className="w-5 h-5 text-neutral-400" />;
    }
    if (currentLevel < 0.3) {
      return <Volume className="w-5 h-5 text-neutral-300" />;
    }
    if (currentLevel < 0.7) {
      return <Volume1 className="w-5 h-5 text-neutral-300" />;
    }
    return <Volume2 className="w-5 h-5 text-neutral-200" />;
  };

  return (
    <div className="flex items-center gap-2 max-w-[200px] w-full group">
      {/* Mute Button */}
      <button
        onClick={onToggleMute}
        aria-label={isMuted ? 'Unmute' : 'Mute'}
        title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
        className="p-1.5 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
      >
        {renderVolumeIcon()}
      </button>

      {/* Volume Slider */}
      <div className="relative flex-1 flex items-center h-4 cursor-pointer">
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={currentLevel}
          onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
          aria-label="Volume slider"
          className="w-full h-1.5 bg-white/15 rounded-lg appearance-none cursor-pointer accent-amber-400 focus:outline-none"
          style={{
            accentColor: accentColor,
          }}
        />
      </div>

      <span className="text-[11px] font-mono text-neutral-400 w-7 text-right">
        {Math.round(currentLevel * 100)}%
      </span>
    </div>
  );
}
