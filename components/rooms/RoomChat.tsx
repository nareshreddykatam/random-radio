'use client';

import React, { useState, useRef, useEffect } from 'react';
import { MessageSquare, Send, Sparkles } from 'lucide-react';
import { RoomChatMessage, UserProfile } from '@/types/room';

interface RoomChatProps {
  messages: RoomChatMessage[];
  currentUser: UserProfile;
  onSendMessage: (text: string) => void;
  accentColor?: string;
}

export function RoomChat({
  messages,
  currentUser,
  onSendMessage,
  accentColor = '#f59e0b',
}: RoomChatProps) {
  const [text, setText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSendMessage(text);
    setText('');
  };

  return (
    <div className="flex flex-col h-full overflow-hidden p-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-amber-400" />
          <h3 className="text-sm font-bold text-white">Live Room Chat</h3>
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto no-scrollbar space-y-2 pr-1">
        {messages.map((msg) => {
          const isMe = msg.userId === currentUser.userId;
          const isSystem = msg.userId === 'system' || msg.type === 'system' || msg.type === 'song_added' || msg.type === 'song_playing';

          if (isSystem) {
            return (
              <div
                key={msg.id}
                className="py-1 px-2.5 rounded-lg bg-white/5 border border-white/5 text-[11px] text-amber-300/90 text-center font-medium my-1"
              >
                {msg.text}
              </div>
            );
          }

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
            >
              <div className="flex items-center gap-1.5 mb-0.5 px-1">
                <span className="text-[10px] font-bold text-neutral-400">
                  {isMe ? 'You' : msg.userName}
                </span>
                <span className="text-[9px] font-mono text-neutral-500">
                  {new Date(msg.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <div
                className={`px-3 py-1.5 rounded-2xl text-xs max-w-[85%] break-words ${
                  isMe
                    ? 'bg-amber-500 text-neutral-950 font-medium rounded-tr-xs'
                    : 'bg-white/10 text-white rounded-tl-xs'
                }`}
              >
                {msg.text}
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Message Input */}
      <form onSubmit={handleSend} className="pt-3 border-t border-white/10 flex items-center gap-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Say something to the room..."
          className="flex-1 px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-amber-500"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          aria-label="Send message"
          className="p-2 rounded-xl bg-white hover:bg-amber-100 text-neutral-950 transition-all disabled:opacity-40 disabled:hover:bg-white"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
