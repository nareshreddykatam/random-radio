'use client';

import React, { useEffect, useState } from 'react';
import { Pencil, X, Upload, AlertCircle, CheckCircle, Music, Image as ImageIcon } from 'lucide-react';
import { Song } from '@/types/music';
import { isSupabaseConfigured } from '@/lib/supabase';
import { uploadAudioFile, uploadArtworkFile } from '@/lib/storage';
import { updateSong } from '@/lib/dataProvider';
import { SongMetadataFields } from '@/components/modals/SongMetadataFields';

interface EditSongModalProps {
  isOpen: boolean;
  onClose: () => void;
  song: Song | null;
  onSongUpdated?: (updated: Song) => void;
  accentColor?: string;
}

export function EditSongModal({
  isOpen,
  onClose,
  song,
  onSongUpdated,
  accentColor = '#f59e0b',
}: EditSongModalProps) {
  const [draft, setDraft] = useState<Partial<Song>>({});
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [artworkFile, setArtworkFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (song) {
      setDraft({
        title: song.title,
        movie: song.movie,
        album: song.album,
        language: song.language,
        languages: song.languages,
        musicDirectors: song.musicDirectors,
        heroes: song.heroes,
        heroines: song.heroines,
        singers: song.singers,
        lyricists: song.lyricists,
        genre: song.genre,
        year: song.year,
        colorAccent: song.colorAccent,
      });
    }
    setAudioFile(null);
    setArtworkFile(null);
    setStatusMessage(null);
    setErrorMessage(null);
  }, [song]);

  if (!isOpen || !song) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!song || !draft.title?.trim()) {
      setErrorMessage('Title is required.');
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    setStatusMessage('Saving changes...');

    try {
      let finalAudioUrl = song.audioUrl;
      let finalArtworkUrl = song.artworkUrl;

      // Replace audio if a new file was provided
      if (audioFile) {
        if (isSupabaseConfigured) {
          setStatusMessage('Uploading new audio to Supabase Storage...');
          finalAudioUrl = await uploadAudioFile(audioFile, song.id);
        } else {
          finalAudioUrl = URL.createObjectURL(audioFile);
        }
      }

      // Replace artwork if a new file was provided
      if (artworkFile) {
        if (isSupabaseConfigured) {
          setStatusMessage('Uploading new artwork to Supabase Storage...');
          finalArtworkUrl = await uploadArtworkFile(artworkFile, song.id);
        } else {
          finalArtworkUrl = URL.createObjectURL(artworkFile);
        }
      }

      const patch: Partial<Song> = {
        title: draft.title.trim(),
        movie: draft.movie?.trim() || undefined,
        album: draft.album?.trim() || undefined,
        languages: (draft.languages ?? (draft.language ? [draft.language] : [])).filter(Boolean),
        language: draft.languages?.[0] ?? draft.language,
        musicDirectors: draft.musicDirectors ?? [],
        heroes: draft.heroes ?? [],
        heroines: draft.heroines ?? [],
        singers: draft.singers ?? [],
        lyricists: draft.lyricists ?? [],
        genre: draft.genre?.trim() || undefined,
        year: draft.year,
        colorAccent: draft.colorAccent,
        audioUrl: finalAudioUrl,
        artworkUrl: finalArtworkUrl || undefined,
        updatedAt: new Date().toISOString(),
      };

      await updateSong(song.id, patch);

      const updated: Song = { ...song, ...patch, id: song.id };
      onSongUpdated?.(updated);
      setStatusMessage('Changes saved!');
      setTimeout(() => {
        setIsSubmitting(false);
        onClose();
      }, 600);
    } catch (err: any) {
      console.error('Error updating song:', err);
      setErrorMessage(err?.message || 'Failed to update song.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[55] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <div className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity" onClick={onClose} aria-hidden="true" />

      <div className="relative z-10 w-full max-w-lg bg-neutral-900 border border-white/15 rounded-3xl shadow-2xl overflow-hidden p-6 animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/10 text-white">
              <Pencil className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Edit Song</h3>
              <p className="text-xs text-neutral-400 font-mono truncate max-w-[240px]">{song.title}</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close editor" className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <SongMetadataFields value={draft} onChange={setDraft} />

          {/* Replace audio */}
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-2">
            <label className="block text-neutral-300 font-semibold flex items-center gap-1.5">
              <Music className="w-4 h-4 text-amber-400" /> Replace Audio File
            </label>
            <input
              type="file"
              accept="audio/mpeg,audio/wav,audio/mp4,audio/ogg,.mp3,.wav,.m4a,.ogg"
              onChange={(e) => setAudioFile(e.target.files?.[0] ?? null)}
              className="w-full text-xs text-neutral-400 file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-amber-500/20 file:text-amber-300 hover:file:bg-amber-500/30 cursor-pointer"
            />
          </div>

          {/* Replace artwork */}
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-2">
            <label className="block text-neutral-300 font-semibold flex items-center gap-1.5">
              <ImageIcon className="w-4 h-4 text-amber-400" /> Replace Artwork
            </label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              onChange={(e) => setArtworkFile(e.target.files?.[0] ?? null)}
              className="w-full text-xs text-neutral-400 file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-white/10 file:text-neutral-200 hover:file:bg-white/15 cursor-pointer"
            />
          </div>

          {errorMessage && (
            <div className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {statusMessage && (
            <div className="p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 flex items-center gap-2">
              <CheckCircle className="w-4 h-4 flex-shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors">
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl bg-white hover:bg-amber-100 text-neutral-950 font-bold transition-all disabled:opacity-50 flex items-center gap-1.5"
            >
              <Upload className="w-4 h-4" />
              {isSubmitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
