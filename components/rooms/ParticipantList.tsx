'use client';

import React from 'react';
import { Users, Crown, Circle, User } from 'lucide-react';
import { RoomParticipant } from '@/types/room';

interface ParticipantListProps {
  participants: Record<string, RoomParticipant>;
  currentUserId: string;
  accentColor?: string;
}

export function ParticipantList({
  participants,
  currentUserId,
  accentColor = '#f59e0b',
}: ParticipantListProps) {
  const list = Object.values(participants).sort((a, b) => {
    if (a.isHost) return -1;
    if (b.isHost) return 1;
    if (a.online !== b.online) return a.online ? -1 : 1;
    return a.joinedAt - b.joinedAt;
  });

  const onlineCount = list.filter((p) => p.online).length;

  return (
    <div className="flex flex-col h-full overflow-hidden p-4">
      <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-3">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm font-bold text-white">Listeners in Room</h3>
          <span className="text-xs text-neutral-500 font-mono">
            ({onlineCount} online)
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar space-y-1.5">
        {list.map((p) => {
          const isYou = p.userId === currentUserId;
          return (
            <div
              key={p.userId}
              className={`flex items-center justify-between p-2.5 rounded-xl border transition-all ${
                isYou
                  ? 'bg-white/10 border-white/15 shadow-sm'
                  : 'bg-white/5 border-transparent'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {/* Online indicator */}
                <div className="relative">
                  <div
                    className={`w-2.5 h-2.5 rounded-full ${
                      p.online ? 'bg-emerald-400 shadow-sm shadow-emerald-500/50' : 'bg-neutral-600'
                    }`}
                  />
                  {p.online && (
                    <div className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-40" />
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-white truncate">
                      {p.name}
                    </span>
                    {isYou && (
                      <span className="px-1.5 py-0.2 rounded text-[9px] bg-white/10 text-neutral-300 font-mono">
                        You
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Host Badge */}
              {p.isHost && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  <Crown className="w-3 h-3" />
                  Host
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
