'use client';

import React, { useRef, useState, useCallback } from 'react';
import { formatTime } from '@/lib/utils';

interface ProgressBarProps {
  currentTime: number;
  duration: number;
  bufferedTime: number;
  onSeek: (time: number) => void;
  accentColor?: string;
}

export function ProgressBar({
  currentTime,
  duration,
  bufferedTime,
  onSeek,
  accentColor = '#f59e0b',
}: ProgressBarProps) {
  const progressBarRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [hoverPosition, setHoverPosition] = useState<number | null>(null);
  const [hoverTime, setHoverTime] = useState<number>(0);

  const safeDuration = duration > 0 ? duration : 1;
  const currentPercent = Math.min(100, Math.max(0, (currentTime / safeDuration) * 100));
  const bufferedPercent = Math.min(100, Math.max(0, (bufferedTime / safeDuration) * 100));

  const calculateTimeFromEvent = useCallback(
    (e: React.MouseEvent<HTMLDivElement> | MouseEvent | TouchEvent): number => {
      if (!progressBarRef.current || duration <= 0) return 0;
      const rect = progressBarRef.current.getBoundingClientRect();
      const clientX = 'touches' in e ? e.touches[0].clientX : (e as MouseEvent).clientX;
      const pos = (clientX - rect.left) / rect.width;
      const clamped = Math.max(0, Math.min(1, pos));
      return clamped * duration;
    },
    [duration]
  );

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!progressBarRef.current || duration <= 0) return;
    const rect = progressBarRef.current.getBoundingClientRect();
    const pos = (e.clientX - rect.left) / rect.width;
    const clamped = Math.max(0, Math.min(1, pos));
    setHoverPosition(clamped * 100);
    setHoverTime(clamped * duration);
  };

  const handleMouseLeave = () => {
    setHoverPosition(null);
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const time = calculateTimeFromEvent(e);
    onSeek(time);
    setIsDragging(true);

    const onWindowMouseMove = (moveEvent: MouseEvent) => {
      const moveTime = calculateTimeFromEvent(moveEvent);
      onSeek(moveTime);
    };

    const onWindowMouseUp = () => {
      setIsDragging(false);
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
    };

    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const time = calculateTimeFromEvent(e.nativeEvent);
    onSeek(time);
    setIsDragging(true);

    const onWindowTouchMove = (moveEvent: TouchEvent) => {
      const moveTime = calculateTimeFromEvent(moveEvent);
      onSeek(moveTime);
    };

    const onWindowTouchEnd = () => {
      setIsDragging(false);
      window.removeEventListener('touchmove', onWindowTouchMove);
      window.removeEventListener('touchend', onWindowTouchEnd);
    };

    window.addEventListener('touchmove', onWindowTouchMove);
    window.addEventListener('touchend', onWindowTouchEnd);
  };

  return (
    <div className="w-full max-w-md mx-auto px-4 my-2 select-none">
      {/* Slider Container */}
      <div
        ref={progressBarRef}
        role="slider"
        aria-label="Audio progress"
        aria-valuemin={0}
        aria-valuemax={duration}
        aria-valuenow={currentTime}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') onSeek(Math.min(duration, currentTime + 5));
          if (e.key === 'ArrowLeft') onSeek(Math.max(0, currentTime - 5));
        }}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onMouseDown={handleMouseDown}
        onTouchStart={handleTouchStart}
        className="relative group h-6 flex items-center cursor-pointer touch-none"
      >
        {/* Track background */}
        <div className="relative w-full h-1.5 group-hover:h-2.5 rounded-full bg-white/10 transition-all duration-200 overflow-hidden">
          {/* Buffered bar */}
          <div
            className="absolute top-0 bottom-0 left-0 bg-white/20 rounded-full transition-all duration-300"
            style={{ width: `${bufferedPercent}%` }}
          />

          {/* Current progress bar */}
          <div
            className="absolute top-0 bottom-0 left-0 rounded-full transition-all duration-75"
            style={{
              width: `${currentPercent}%`,
              backgroundColor: accentColor,
            }}
          />
        </div>

        {/* Thumb handle */}
        <div
          className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-white shadow-lg transition-transform duration-100 ${
            isDragging || hoverPosition !== null
              ? 'scale-125 opacity-100 ring-4 ring-white/20'
              : 'scale-0 group-hover:scale-100 opacity-0 group-hover:opacity-100'
          }`}
          style={{
            left: `${currentPercent}%`,
          }}
        />

        {/* Hover Time Tooltip */}
        {hoverPosition !== null && (
          <div
            className="absolute -top-7 -translate-x-1/2 px-2 py-0.5 rounded bg-neutral-900 border border-white/20 text-[10px] font-mono text-neutral-200 shadow-xl pointer-events-none transition-opacity"
            style={{ left: `${hoverPosition}%` }}
          >
            {formatTime(hoverTime)}
          </div>
        )}
      </div>

      {/* Timestamps */}
      <div className="flex items-center justify-between text-xs font-mono text-neutral-400 -mt-1 px-0.5">
        <span>{formatTime(currentTime)}</span>
        <span>{formatTime(duration)}</span>
      </div>
    </div>
  );
}
