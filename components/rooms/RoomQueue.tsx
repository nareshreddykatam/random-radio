'use client';

import React from 'react';
import Image from 'next/image';
import { ListMusic, Plus, Trash2, Sparkles, Music2, User } from 'lucide-react';
import { Song } from '@/types/music';
import { RoomQueueItem } from '@/types/room';
import { formatTime } from '@/lib/utils';
import { getSongArtistLine, getSongSubtitleLine } from '@/lib/catalogUtils';

interface RoomQueueProps {
  currentSong: Song | null;
  queue: RoomQueueItem[];
  allSongs: Song[];
  currentUserId: string;
  isHost: boolean;
  canAdd: boolean;
  onOpenSearch: () => void;
  onRemoveItem: (itemId: string) => void;
  accentColor?: string;
}

export function RoomQueue({
  currentSong,
  queue,
  allSongs,
  currentUserId,
  isHost,
  canAdd,
  onOpenSearch,
  onRemoveItem,
  accentColor = '#f59e0b',
}: RoomQueueProps) {
  // Map queue items to full song objects
  const queueWithSongData = queue.map((item) => {
    const song = allSongs.find((s) => s.id === item.songId) || {
      id: item.songId,
      title: 'Shared Track',
      movie: 'Listening Room',
      language: 'Hindi',
      genre: 'Music',
      audioUrl: '',
      duration: 180,
    };
    return { item, song };
  });

  return (
    <div className="flex flex-col h-full overflow-hidden p-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-3">
        <div className="flex items-center gap-2">
          <ListMusic className="w-4 h-4 text-amber-400" />
          <h3 className="text-sm font-bold text-white">Shared Queue</h3>
          <span className="text-xs text-neutral-500 font-mono">({queue.length})</span>
        </div>

        {canAdd && (
          <button
            onClick={onOpenSearch}
            className="px-2.5 py-1 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 text-amber-300 text-xs font-semibold flex items-center gap-1 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Songs</span>
          </button>
        )}
      </div>

      {/* Queue List */}
      <div className="flex-1 overflow-y-auto no-scrollbar space-y-3">
        {/* NOW PLAYING CARD */}
        {currentSong && (
          <div>
            <span className="text-[10px] font-mono uppercase tracking-wider text-amber-400 font-bold mb-1.5 block">
              Now Playing
            </span>
            <div className="flex items-center justify-between p-2.5 rounded-2xl bg-white/10 border border-white/15 shadow-md">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="relative w-10 h-10 rounded-xl overflow-hidden bg-neutral-800 flex-shrink-0">
                  {currentSong.artworkUrl ? (
                    <Image
                      src={currentSong.artworkUrl}
                      alt={currentSong.title}
                      fill
                      sizes="40px"
                      className="object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Music2 className="w-5 h-5 text-neutral-400" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <h4 className="text-xs font-bold text-amber-300 truncate">
                    {currentSong.title}
                  </h4>
                  <p className="text-[11px] text-neutral-400 truncate">
                    {getSongArtistLine(currentSong)} • {getSongSubtitleLine(currentSong)}
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono text-neutral-400 pl-2">
                {formatTime(currentSong.duration ?? 0)}
              </span>
            </div>
          </div>
        )}

        {/* UP NEXT LIST */}
        <div>
          <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 font-semibold mb-1.5 block">
            Up Next
          </span>

          {queueWithSongData.length > 0 ? (
            <div className="space-y-1.5">
              {queueWithSongData.map(({ item, song }, idx) => {
                const canRemove = isHost || item.addedBy === currentUserId;
                return (
                  <div
                    key={item.id || idx}
                    className="group flex items-center justify-between p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-transparent hover:border-white/10 transition-all"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="text-xs font-mono text-neutral-500 w-4 text-center">
                        {idx + 1}
                      </span>
                      <div className="relative w-9 h-9 rounded-lg overflow-hidden bg-neutral-800 flex-shrink-0">
                        {song.artworkUrl ? (
                          <Image
                            src={song.artworkUrl}
                            alt={song.title}
                            fill
                            sizes="36px"
                            className="object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Music2 className="w-4 h-4 text-neutral-500" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-semibold text-white truncate">
                          {song.title}
                        </h4>
                        <p className="text-[10px] text-neutral-400 truncate flex items-center gap-1">
                          <span>{getSongArtistLine(song)}</span>
                          <span className="text-neutral-600">•</span>
                          <span className="text-amber-400/80 flex items-center gap-0.5">
                            <User className="w-2.5 h-2.5" />
                            {item.addedByName}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pl-2">
                      <span className="text-xs font-mono text-neutral-500">
                        {formatTime(song.duration ?? 0)}
                      </span>
                      {canRemove && (
                        <button
                          onClick={() => onRemoveItem(item.id)}
                          aria-label="Remove track from queue"
                          title="Remove from queue"
                          className="p-1 rounded-lg text-neutral-500 hover:text-rose-400 hover:bg-white/10 opacity-0 group-hover:opacity-100 transition-all"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-6 text-center border border-dashed border-white/10 rounded-2xl bg-white/5">
              <Sparkles className="w-6 h-6 text-neutral-500 mx-auto mb-2 animate-pulse" />
              <p className="text-xs font-medium text-neutral-300">Shared queue is empty</p>
              <p className="text-[11px] text-neutral-500 mt-0.5">
                Add songs with the button above, or the radio will auto-pick random tracks!
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
