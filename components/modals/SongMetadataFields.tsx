'use client';

import React from 'react';
import { Song } from '@/types/music';
import { SECONDARY_GENRES, SUPPORTED_LANGUAGES } from '@/data/mockSongs';

interface SongMetadataFieldsProps {
  value: Partial<Song>;
  onChange: (next: Partial<Song>) => void;
}

function ListInput({
  label,
  value,
  onChange,
  placeholder,
  hint,
}: {
  label: string;
  value: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
  hint?: string;
}) {
  return (
    <div>
      <label className="block text-neutral-300 font-semibold mb-1">{label}</label>
      <input
        type="text"
        value={value.join(', ')}
        onChange={(e) =>
          onChange(
            e.target.value
              .split(/[,/&;]+/)
              .map((s) => s.trim())
              .filter(Boolean)
          )
        }
        placeholder={placeholder}
        className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white placeholder-neutral-500 focus:outline-none focus:border-amber-500 text-xs"
      />
      {hint && <p className="text-[10px] text-neutral-500 mt-0.5">{hint}</p>}
    </div>
  );
}

/**
 * Shared, fully-editable metadata form for both upload (with detection) and
 * edit-in-library flows. All values map directly to the Song model.
 */
export function SongMetadataFields({ value, onChange }: SongMetadataFieldsProps) {
  const set = (patch: Partial<Song>) => onChange({ ...value, ...patch });

  return (
    <div className="space-y-3">
      {/* Title & Movie */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-neutral-300 font-semibold mb-1">Title *</label>
          <input
            type="text"
            required
            value={value.title ?? ''}
            onChange={(e) => set({ title: e.target.value })}
            placeholder="e.g. Hukum"
            className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white placeholder-neutral-500 focus:outline-none focus:border-amber-500 text-xs"
          />
        </div>
        <div>
          <label className="block text-neutral-300 font-semibold mb-1">Movie</label>
          <input
            type="text"
            value={value.movie ?? ''}
            onChange={(e) => set({ movie: e.target.value })}
            placeholder="e.g. Jailer"
            className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white placeholder-neutral-500 focus:outline-none focus:border-amber-500 text-xs"
          />
        </div>
      </div>

      {/* Album & Year */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-neutral-300 font-semibold mb-1">Album</label>
          <input
            type="text"
            value={value.album ?? ''}
            onChange={(e) => set({ album: e.target.value })}
            placeholder="Optional"
            className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white placeholder-neutral-500 focus:outline-none focus:border-amber-500 text-xs"
          />
        </div>
        <div>
          <label className="block text-neutral-300 font-semibold mb-1">Year</label>
          <input
            type="number"
            min={1900}
            max={2100}
            value={value.year ?? ''}
            onChange={(e) => {
              const n = e.target.value ? parseInt(e.target.value, 10) : undefined;
              set({ year: n && !isNaN(n) ? n : undefined });
            }}
            placeholder="e.g. 2023"
            className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white placeholder-neutral-500 focus:outline-none focus:border-amber-500 text-xs"
          />
        </div>
      </div>

      {/* Language */}
      <div>
        <label className="block text-neutral-300 font-semibold mb-1">Language(s)</label>
        <input
          type="text"
          value={(value.languages ?? (value.language ? [value.language] : [])).join(', ')}
          onChange={(e) =>
            set({
              languages: e.target.value
                .split(/[,/&;]+/)
                .map((s) => s.trim())
                .filter(Boolean),
              language: e.target.value.split(/[,/&;]+/)[0]?.trim() || undefined,
            })
          }
          placeholder="e.g. Tamil, Telugu"
          className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white placeholder-neutral-500 focus:outline-none focus:border-amber-500 text-xs"
        />
        <div className="flex flex-wrap gap-1 mt-1.5">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const langs = value.languages ?? (value.language ? [value.language] : []);
            const active = langs.some((l) => l.toLowerCase() === lang.toLowerCase());
            return (
              <button
                key={lang}
                type="button"
                onClick={() => {
                  const next = active
                    ? langs.filter((l) => l.toLowerCase() !== lang.toLowerCase())
                    : [...langs, lang];
                  set({ languages: next, language: next[0] ?? undefined });
                }}
                className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition-colors ${
                  active
                    ? 'bg-amber-500/25 text-amber-300 border border-amber-500/40'
                    : 'bg-white/5 text-neutral-400 border border-white/10 hover:bg-white/10'
                }`}
              >
                {lang}
              </button>
            );
          })}
        </div>
      </div>

      <ListInput
        label="Music Directors"
        value={value.musicDirectors ?? []}
        onChange={(v) => set({ musicDirectors: v })}
        placeholder="e.g. Anirudh Ravichander, Devi Sri Prasad"
      />
      <ListInput
        label="Singers"
        value={value.singers ?? []}
        onChange={(v) => set({ singers: v })}
        placeholder="e.g. Sid Sriram, Arijit Singh"
      />
      <ListInput
        label="Heroes"
        value={value.heroes ?? []}
        onChange={(v) => set({ heroes: v })}
        placeholder="e.g. Rajinikanth, Vijay"
      />
      <ListInput
        label="Heroines"
        value={value.heroines ?? []}
        onChange={(v) => set({ heroines: v })}
        placeholder="e.g. Nayanthara"
      />
      <ListInput
        label="Lyricists"
        value={value.lyricists ?? []}
        onChange={(v) => set({ lyricists: v })}
        placeholder="e.g. Vivek"
      />

      {/* Genre */}
      <div>
        <label className="block text-neutral-300 font-semibold mb-1">Genre</label>
        <input
          type="text"
          list="song-genres"
          value={value.genre ?? ''}
          onChange={(e) => set({ genre: e.target.value })}
          placeholder="e.g. Mass, Melody, Romantic"
          className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white placeholder-neutral-500 focus:outline-none focus:border-amber-500 text-xs"
        />
        <datalist id="song-genres">
          {SECONDARY_GENRES.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
      </div>
    </div>
  );
}
