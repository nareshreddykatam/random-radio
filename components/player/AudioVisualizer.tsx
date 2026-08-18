'use client';

import React from 'react';

interface AudioVisualizerProps {
  isPlaying: boolean;
  isBuffering: boolean;
  barCount?: number;
  accentColor?: string;
}

export function AudioVisualizer({
  isPlaying,
  isBuffering,
  barCount = 16,
  accentColor = '#f59e0b',
}: AudioVisualizerProps) {
  // Pre-generate slightly varying heights & animations for organic motion
  const bars = Array.from({ length: barCount }, (_, i) => {
    const delay = (i % 5) * 0.15;
    const duration = 0.6 + ((i * 37) % 7) * 0.1;
    return { id: i, delay, duration };
  });

  return (
    <div
      className="flex items-end justify-center gap-[3px] h-6 px-2 py-1 select-none pointer-events-none"
      aria-hidden="true"
    >
      {bars.map((bar) => (
        <div
          key={bar.id}
          className="w-1 rounded-full transition-all duration-300"
          style={{
            height: isPlaying ? '100%' : '15%',
            backgroundColor: accentColor,
            opacity: isPlaying ? 0.85 : 0.25,
            animation: isPlaying
              ? `wave-bar ${bar.duration}s ease-in-out infinite alternate ${bar.delay}s`
              : 'none',
          }}
        />
      ))}
    </div>
  );
}
