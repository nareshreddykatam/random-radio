'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Disc3, Music2 } from 'lucide-react';
import { Song } from '@/types/music';
import { getSongArtistLine } from '@/lib/catalogUtils';

interface AlbumArtProps {
  currentSong: Song | null;
  isPlaying: boolean;
  isBuffering: boolean;
}

export function AlbumArt({ currentSong, isPlaying, isBuffering }: AlbumArtProps) {
  const [imageError, setImageError] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  const artworkUrl = currentSong?.artworkUrl;
  const accentColor = currentSong?.colorAccent || '#6366f1';

  return (
    <div className="relative group flex items-center justify-center w-full max-w-[280px] sm:max-w-[340px] md:max-w-[380px] lg:max-w-[420px] aspect-square mx-auto my-4 sm:my-6 transition-transform duration-500">
      {/* Ambient background bloom matching track color */}
      <div
        className={`absolute inset-0 rounded-3xl blur-2xl sm:blur-3xl opacity-40 transition-all duration-1000 ${
          isPlaying ? 'scale-105 opacity-60 animate-glow-pulse' : 'scale-95 opacity-25'
        }`}
        style={{
          backgroundColor: accentColor,
        }}
      />

      {/* Outer vinyl disc peeking behind on playback */}
      <div
        className={`absolute -right-4 sm:-right-8 top-1/2 -translate-y-1/2 w-[85%] h-[85%] rounded-full bg-neutral-900 border-4 border-neutral-800 shadow-2xl flex items-center justify-center transition-all duration-700 pointer-events-none hidden sm:flex ${
          isPlaying ? 'translate-x-6 sm:translate-x-10 rotate-45 opacity-90' : 'translate-x-0 opacity-0'
        }`}
      >
        <div className="w-full h-full rounded-full border-8 border-neutral-950 flex items-center justify-center animate-spin-slow">
          <div className="w-16 h-16 rounded-full bg-neutral-800 border-2 border-neutral-700 flex items-center justify-center">
            <Disc3 className="w-8 h-8 text-neutral-500" />
          </div>
        </div>
      </div>

      {/* Main Album Card */}
      <div className="relative z-10 w-full h-full rounded-2xl sm:rounded-3xl overflow-hidden border border-white/10 shadow-2xl bg-neutral-900/90 backdrop-blur-md flex items-center justify-center">
        {artworkUrl && !imageError ? (
          <div className="relative w-full h-full">
            <Image
              src={artworkUrl}
              alt={currentSong?.title || 'Album artwork'}
              fill
              priority
              sizes="(max-width: 640px) 280px, (max-width: 768px) 340px, 420px"
              className={`object-cover transition-all duration-700 ${
                isLoaded ? 'opacity-100 scale-100' : 'opacity-0 scale-105'
              } ${isPlaying ? 'scale-100' : 'scale-95 brightness-90'}`}
              onLoad={() => setIsLoaded(true)}
              onError={() => setImageError(true)}
            />
            {/* Gloss overlay */}
            <div className="absolute inset-0 bg-gradient-to-tr from-black/40 via-transparent to-white/10 pointer-events-none" />
          </div>
        ) : (
          /* Fallback Artwork */
          <div
            className="w-full h-full flex flex-col items-center justify-center p-6 text-center"
            style={{
              background: `linear-gradient(135deg, ${accentColor}22 0%, #171717 100%)`,
            }}
          >
            <div
              className="w-20 h-20 rounded-2xl flex items-center justify-center mb-4 shadow-lg"
              style={{ backgroundColor: `${accentColor}33` }}
            >
              <Music2 className="w-10 h-10 text-white" />
            </div>
            <p className="text-white font-semibold text-lg line-clamp-1">
              {currentSong?.title || 'Random Radio'}
            </p>
            <p className="text-neutral-400 text-sm mt-1">
              {currentSong ? getSongArtistLine(currentSong) : 'Broadcasting Live'}
            </p>
          </div>
        )}

        {/* Buffering pulse indicator */}
        {isBuffering && (
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm flex flex-col items-center justify-center z-20 transition-opacity">
            <div className="w-12 h-12 border-3 border-white/20 border-t-white rounded-full animate-spin mb-2" />
            <span className="text-xs font-medium text-neutral-300 tracking-wider uppercase">
              Tuning in...
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
