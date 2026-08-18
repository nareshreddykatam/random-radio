'use client';

import React, { useState } from 'react';
import { PlusCircle, X, Upload, Music, Image as ImageIcon, CheckCircle, AlertCircle } from 'lucide-react';
import { Song } from '@/types/music';
import { isFirebaseConfigured } from '@/lib/firebase';
import { addSongToFirestore } from '@/lib/firestore';
import { uploadAudioFile, uploadArtworkFile } from '@/lib/storage';
import { saveLocalCustomSong } from '@/lib/dataProvider';
import { INITIAL_GENRES } from '@/data/mockSongs';

interface SongUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSongAdded: (newSong: Song) => void;
  accentColor?: string;
}

export function SongUploadModal({
  isOpen,
  onClose,
  onSongAdded,
  accentColor = '#f59e0b',
}: SongUploadModalProps) {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [album, setAlbum] = useState('');
  const [genre, setGenre] = useState<string>('Lo-Fi');
  const [audioUrl, setAudioUrl] = useState('');
  const [artworkUrl, setArtworkUrl] = useState('');
  const [colorAccent, setColorAccent] = useState('#f59e0b');

  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [artworkFile, setArtworkFile] = useState<File | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleAudioFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setAudioFile(file);
      if (!title) {
        // Strip extension for title suggestion
        const cleanName = file.name.replace(/\.[^/.]+$/, '');
        setTitle(cleanName);
      }
    }
  };

  const handleArtworkFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setArtworkFile(e.target.files[0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (!title.trim() || !artist.trim()) {
      setErrorMessage('Title and Artist are required.');
      return;
    }

    if (!audioFile && !audioUrl.trim()) {
      setErrorMessage('Please provide an audio file or an audio URL.');
      return;
    }

    setIsSubmitting(true);
    setStatusMessage('Processing track...');

    try {
      let finalAudioUrl = audioUrl.trim();
      let finalArtworkUrl = artworkUrl.trim();

      // Handle Firebase upload if configured and file is provided
      if (isFirebaseConfigured) {
        if (audioFile) {
          setStatusMessage('Uploading audio to Firebase Storage...');
          finalAudioUrl = await uploadAudioFile(audioFile);
        }
        if (artworkFile) {
          setStatusMessage('Uploading artwork to Firebase Storage...');
          finalArtworkUrl = await uploadArtworkFile(artworkFile);
        }
      } else {
        // Local mode
        if (audioFile) {
          finalAudioUrl = URL.createObjectURL(audioFile);
        }
        if (artworkFile) {
          finalArtworkUrl = URL.createObjectURL(artworkFile);
        }
      }

      if (!finalArtworkUrl) {
        // Fallback aesthetic artwork
        finalArtworkUrl =
          'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=800&auto=format&fit=crop&q=80';
      }

      const songData: Song = {
        id: `custom-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        title: title.trim(),
        artist: artist.trim(),
        album: album.trim() || undefined,
        genre: genre || 'General',
        audioUrl: finalAudioUrl,
        artworkUrl: finalArtworkUrl,
        duration: 180,
        colorAccent: colorAccent || '#f59e0b',
        isCustom: true,
      };

      if (isFirebaseConfigured) {
        setStatusMessage('Saving track metadata to Firestore...');
        const docId = await addSongToFirestore({
          title: songData.title,
          artist: songData.artist,
          album: songData.album,
          genre: songData.genre,
          audioUrl: songData.audioUrl,
          artworkUrl: songData.artworkUrl,
          duration: songData.duration,
          colorAccent: songData.colorAccent,
        });
        if (docId) songData.id = docId;
      } else {
        // Persist in localStorage for non-Firebase session
        saveLocalCustomSong(songData);
      }

      setStatusMessage('Song broadcast ready!');
      onSongAdded(songData);

      setTimeout(() => {
        setIsSubmitting(false);
        onClose();
      }, 500);
    } catch (err: any) {
      console.error('Error adding song:', err);
      setErrorMessage(err.message || 'Failed to add song. Please try again.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-md transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Dialog */}
      <div className="relative z-10 w-full max-w-lg bg-neutral-900 border border-white/15 rounded-3xl shadow-2xl overflow-hidden p-6 animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/10 text-white">
              <PlusCircle className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Add Song to Radio</h3>
              <p className="text-xs text-neutral-400 font-mono">
                {isFirebaseConfigured
                  ? 'Firebase Storage & Firestore Connected'
                  : 'Local Browser Broadcast Mode'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close upload modal"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Title & Artist */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-neutral-300 font-semibold mb-1">Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Midnight Horizon"
                className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white placeholder-neutral-500 focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-neutral-300 font-semibold mb-1">Artist *</label>
              <input
                type="text"
                required
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                placeholder="e.g. Solar Echo"
                className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white placeholder-neutral-500 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* Album & Genre */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-neutral-300 font-semibold mb-1">Album</label>
              <input
                type="text"
                value={album}
                onChange={(e) => setAlbum(e.target.value)}
                placeholder="Optional album name"
                className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white placeholder-neutral-500 focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-neutral-300 font-semibold mb-1">Genre</label>
              <select
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-neutral-800 border border-white/10 text-white focus:outline-none focus:border-amber-500"
              >
                {INITIAL_GENRES.filter((g) => g !== 'All').map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Audio Source (File or URL) */}
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-2">
            <label className="block text-neutral-300 font-semibold flex items-center gap-1.5">
              <Music className="w-4 h-4 text-amber-400" />
              Audio Source (File or MP3/WAV URL)
            </label>
            <input
              type="file"
              accept="audio/*"
              onChange={handleAudioFileChange}
              className="w-full text-xs text-neutral-400 file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-amber-500/20 file:text-amber-300 hover:file:bg-amber-500/30 cursor-pointer"
            />
            <div className="flex items-center gap-2">
              <span className="text-neutral-500 text-[10px] uppercase font-mono">or URL:</span>
              <input
                type="url"
                value={audioUrl}
                onChange={(e) => setAudioUrl(e.target.value)}
                placeholder="https://.../track.mp3"
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-white/10 text-white placeholder-neutral-600 text-xs focus:outline-none"
              />
            </div>
          </div>

          {/* Artwork Source (File or URL) */}
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-2">
            <label className="block text-neutral-300 font-semibold flex items-center gap-1.5">
              <ImageIcon className="w-4 h-4 text-amber-400" />
              Cover Artwork (Optional Image or URL)
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={handleArtworkFileChange}
              className="w-full text-xs text-neutral-400 file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-white/10 file:text-neutral-200 hover:file:bg-white/15 cursor-pointer"
            />
            <div className="flex items-center gap-2">
              <span className="text-neutral-500 text-[10px] uppercase font-mono">or URL:</span>
              <input
                type="url"
                value={artworkUrl}
                onChange={(e) => setArtworkUrl(e.target.value)}
                placeholder="https://images.unsplash.com/..."
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-white/10 text-white placeholder-neutral-600 text-xs focus:outline-none"
              />
            </div>
          </div>

          {/* Status and Errors */}
          {errorMessage && (
            <div className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {statusMessage && (
            <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-500/30 text-amber-300 flex items-center gap-2">
              <CheckCircle className="w-4 h-4 flex-shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl bg-white hover:bg-amber-100 text-neutral-950 font-bold transition-all disabled:opacity-50 flex items-center gap-1.5"
            >
              <Upload className="w-4 h-4" />
              {isSubmitting ? 'Adding...' : 'Add to Station'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
