'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  PlusCircle,
  X,
  Upload,
  Music,
  Image as ImageIcon,
  CheckCircle,
  AlertCircle,
  Sparkles,
  ScanSearch,
  ArrowLeft,
  AlertTriangle,
  ChevronDown,
  BadgeCheck,
  Loader2,
} from 'lucide-react';
import { Song } from '@/types/music';
import { isFirebaseConfigured } from '@/lib/firebase';
import { isSupabaseConfigured } from '@/lib/supabase';
import { upsertSongToFirestore } from '@/lib/firestore';
import { uploadAudioFile, uploadArtworkFile } from '@/lib/storage';
import { saveLocalCustomSong, findDuplicateByHash, findDuplicateByTitleMovie } from '@/lib/dataProvider';
import {
  computeFileHash,
  extractMetadataFromFile,
  suggestFromCatalog,
  buildSongId,
  ExtractedAudioMetadata,
} from '@/lib/metadata';
import { ResolveResult } from '@/lib/metadata/types';
import { SongMetadataFields } from './SongMetadataFields';

interface SongUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSongAdded: (newSong: Song) => void;
  allSongs?: Song[];
  accentColor?: string;
}

interface DuplicateCandidate {
  song: Song;
  reason: 'hash' | 'title-movie';
}

type UploadStage = 'pick' | 'identifying' | 'confirm' | 'uploading';

interface LogEntry {
  status: 'pending' | 'done' | 'error';
  text: string;
}

function dataUrlToFile(dataUrl: string, fallbackName: string, mime?: string): File {
  const [meta, b64] = dataUrl.split(',');
  const m = mime ?? meta.match(/data:([^;]+)/)?.[1] ?? 'image/jpeg';
  const ext = m.includes('png') ? 'png' : m.includes('webp') ? 'webp' : m.includes('gif') ? 'gif' : 'jpg';
  try {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return new File([bytes], `${fallbackName}.${ext}`, { type: m });
  } catch {
    return new File([new Uint8Array()], `${fallbackName}.${ext}`, { type: m });
  }
}

function buildDraftFromResolution(
  resolution: ResolveResult | null,
  embedded: ExtractedAudioMetadata,
  fileName: string
): Partial<Song> {
  const draft: Partial<Song> = {};
  const r = resolution?.metadata;

  if (r?.title?.value) draft.title = r.title.value;
  if (r?.movie?.value) draft.movie = r.movie.value;
  if (r?.album?.value) draft.album = r.album.value;
  if (r?.languages?.value?.length) {
    draft.languages = r.languages.value;
    draft.language = r.languages.value[0];
  }
  if (r?.musicDirectors?.value?.length) draft.musicDirectors = r.musicDirectors.value;
  if (r?.heroes?.value?.length) draft.heroes = r.heroes.value;
  if (r?.heroines?.value?.length) draft.heroines = r.heroines.value;
  if (r?.singers?.value?.length) draft.singers = r.singers.value;
  if (r?.lyricists?.value?.length) draft.lyricists = r.lyricists.value;
  if (r?.genre?.value) draft.genre = r.genre.value;
  if (r?.year) draft.year = r.year.value;

  // Fill anything still missing from embedded tags.
  if (!draft.title && embedded.title) draft.title = embedded.title;
  if (!draft.album && embedded.album) draft.album = embedded.album;
  if (!draft.singers?.length && embedded.singers?.length) draft.singers = embedded.singers;
  if (!draft.musicDirectors?.length && embedded.composer) draft.musicDirectors = [embedded.composer];
  if (!draft.genre && embedded.genre) draft.genre = embedded.genre;
  if (!draft.year && embedded.year) draft.year = embedded.year;

  // Last resort: filename-derived title.
  if (!draft.title) {
    draft.title = fileName.replace(/\.[^/.]+$/, '').trim() || 'Untitled';
  }

  return draft;
}

export function SongUploadModal({
  isOpen,
  onClose,
  onSongAdded,
  allSongs = [],
  accentColor = '#f59e0b',
}: SongUploadModalProps) {
  const [stage, setStage] = useState<UploadStage>('pick');

  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [artworkFile, setArtworkFile] = useState<File | null>(null);
  const [serverArtwork, setServerArtwork] = useState<ResolveResult['artwork']>(null);

  const [draft, setDraft] = useState<Partial<Song>>({});
  const [resolution, setResolution] = useState<ResolveResult | null>(null);

  const [fileHash, setFileHash] = useState<string>('');
  const [duration, setDuration] = useState<number | undefined>(undefined);

  const [duplicate, setDuplicate] = useState<DuplicateCandidate | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [showDetails, setShowDetails] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const reset = useCallback(() => {
    setStage('pick');
    setAudioFile(null);
    setArtworkFile(null);
    setServerArtwork(null);
    setDraft({});
    setResolution(null);
    setFileHash('');
    setDuration(undefined);
    setDuplicate(null);
    setLog([]);
    setShowDetails(false);
    setIsSubmitting(false);
    setStatusMessage(null);
    setErrorMessage(null);
  }, []);

  useEffect(() => {
    if (isOpen) reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const pushLog = useCallback((entry: LogEntry) => {
    setLog((prev) => [...prev.map((l) => (l.status === 'pending' ? { ...l, status: 'done' as const } : l)), entry]);
  }, []);

  // ─── Step 1: pick file → automatic identification ─────────────────────────
  const handleAudioFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setAudioFile(file);
    setStage('identifying');

    // 1. Embedded tags
    setLog([{ status: 'pending', text: 'Reading audio tags…' }]);
    let embedded: ExtractedAudioMetadata = {};
    try {
      embedded = await extractMetadataFromFile(file);
    } catch {
      embedded = {};
    }
    if (embedded.duration) setDuration(embedded.duration);
    if (embedded.title || embedded.singers?.length || embedded.album) {
      pushLog({ status: 'done', text: 'Audio tags found' });
    }

    // 2. Fingerprint + hash-based duplicate check
    pushLog({ status: 'pending', text: 'Computing file fingerprint…' });
    let hash = '';
    try {
      hash = await computeFileHash(file);
      setFileHash(hash);
    } catch {}
    try {
      const dupByHash = await findDuplicateByHash(hash);
      if (dupByHash) setDuplicate({ song: dupByHash, reason: 'hash' });
    } catch {}

    // 3. Metadata providers (MusicBrainz → iTunes → TMDB)
    pushLog({ status: 'pending', text: 'Querying MusicBrainz, iTunes & TMDB…' });
    let resolution: ResolveResult | null = null;
    try {
      const res = await fetch('/api/metadata/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          duration: embedded.duration,
          embedded: {
            title: embedded.title,
            artist: embedded.singers?.[0],
            artists: embedded.singers,
            album: embedded.album,
            albumArtist: embedded.artists?.[0],
            year: embedded.year,
            genre: embedded.genre,
            composer: embedded.composer,
            lyricist: embedded.lyricist,
            publisher: embedded.publisher,
            track: embedded.track,
          },
        }),
      });
      if (res.ok) resolution = await res.json();
    } catch {}
    setResolution(resolution);

    // 4. Build editable draft + enrich from existing library.
    const draft = buildDraftFromResolution(resolution, embedded, file.name);
    setDraft(suggestFromCatalog(allSongs, draft));

    // 5. Artwork: embedded picture wins, otherwise use the provider artwork.
    setArtworkFile(embedded.picture ?? null);
    setServerArtwork(resolution?.artwork ?? null);

    const identified = Boolean(resolution?.metadata?.identified);
    pushLog({
      status: identified ? 'done' : 'error',
      text: identified ? 'Song identified' : 'Could not confidently identify this song.',
    });
    setStage('confirm');
  };

  // ─── Duplicate check before submit ─────────────────────────────────────────
  const checkDuplicates = useCallback(async (): Promise<DuplicateCandidate | null> => {
    const title = draft.title?.trim();
    const movie = draft.movie?.trim();
    if (fileHash) {
      try {
        const byHash = await findDuplicateByHash(fileHash);
        if (byHash) return { song: byHash, reason: 'hash' };
      } catch {}
    }
    if (title) {
      const byTitleMovie = findDuplicateByTitleMovie(allSongs, title, movie);
      if (byTitleMovie) return { song: byTitleMovie, reason: 'title-movie' };
    }
    return null;
  }, [draft.title, draft.movie, fileHash, allSongs]);

  if (!isOpen) return null;

  // ─── Step 2: confirm & upload ──────────────────────────────────────────────
  const handleConfirm = async () => {
    setErrorMessage(null);

    if (!audioFile) {
      setErrorMessage('Please choose an audio file.');
      return;
    }
    if (!draft.title?.trim()) {
      setErrorMessage('Title is required. Edit the details below.');
      return;
    }

    const found = await checkDuplicates();
    if (found) {
      setDuplicate(found);
      return;
    }

    await performUpload();
  };

  const resolveArtworkForUpload = async (songId: string): Promise<File | null> => {
    if (artworkFile) return artworkFile;
    const sa = serverArtwork;
    if (!sa) return null;
    const name = `${songId}-cover`;
    if (sa.dataUrl) return dataUrlToFile(sa.dataUrl, name, sa.mime);
    if (sa.url) {
      try {
        const res = await fetch(sa.url);
        const blob = await res.blob();
        if (blob.size > 0) return new File([blob], `${name}.jpg`, { type: blob.type || 'image/jpeg' });
      } catch {}
    }
    return null;
  };

  const performUpload = async () => {
    if (!audioFile || !draft.title?.trim()) return;
    setIsSubmitting(true);
    setStage('uploading');
    setStatusMessage('Preparing upload...');

    try {
      const songId = buildSongId({ title: draft.title, movie: draft.movie });

      let finalAudioUrl = '';
      let finalArtworkUrl = '';

      if (isSupabaseConfigured) {
        setStatusMessage('Uploading audio to Supabase Storage...');
        finalAudioUrl = await uploadAudioFile(audioFile, songId);

        const artwork = await resolveArtworkForUpload(songId);
        if (artwork) {
          setStatusMessage('Uploading artwork to Supabase Storage...');
          finalArtworkUrl = await uploadArtworkFile(artwork, songId);
        }
      } else {
        finalAudioUrl = URL.createObjectURL(audioFile);
        if (artworkFile) finalArtworkUrl = URL.createObjectURL(artworkFile);
        else if (serverArtwork?.dataUrl) finalArtworkUrl = serverArtwork.dataUrl;
      }

      const songData: Song = {
        id: songId,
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
        audioUrl: finalAudioUrl,
        artworkUrl: finalArtworkUrl || undefined,
        duration: duration ?? draft.duration,
        colorAccent: draft.colorAccent,
        fileHash: fileHash || undefined,
        isCustom: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      if (isFirebaseConfigured) {
        setStatusMessage('Saving song metadata to Firestore...');
        await upsertSongToFirestore(songId, {
          title: songData.title,
          movie: songData.movie,
          album: songData.album,
          languages: songData.languages,
          language: songData.language,
          musicDirectors: songData.musicDirectors,
          heroes: songData.heroes,
          heroines: songData.heroines,
          singers: songData.singers,
          lyricists: songData.lyricists,
          genre: songData.genre,
          year: songData.year,
          audioUrl: songData.audioUrl,
          artworkUrl: songData.artworkUrl,
          duration: songData.duration,
          colorAccent: songData.colorAccent,
          fileHash: songData.fileHash,
          isCustom: true,
        });
      } else {
        saveLocalCustomSong(songData);
      }

      setStatusMessage('Song added to your library!');
      onSongAdded(songData);

      setTimeout(() => {
        setIsSubmitting(false);
        reset();
        onClose();
      }, 700);
    } catch (err: any) {
      console.error('Error adding song:', err);
      setErrorMessage(err?.message || 'Failed to add song. Please try again.');
      setIsSubmitting(false);
      setStage('confirm');
    }
  };

  // ─── Render helpers ────────────────────────────────────────────────────────
  const identified = Boolean(resolution?.metadata?.identified);
  const previewArtwork = artworkFile
    ? artworkFile.type.startsWith('image/')
      ? URL.createObjectURL(artworkFile)
      : null
    : serverArtwork?.dataUrl || serverArtwork?.url || null;

  const renderPick = () => (
    <div className="space-y-4 text-xs">
      <div
        className="p-5 rounded-2xl bg-white/5 border-2 border-dashed border-white/15 hover:border-amber-500/40 transition-colors"
        onClick={() => document.getElementById('song-audio-input')?.click()}
      >
        <div className="flex flex-col items-center text-center cursor-pointer">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center mb-3" style={{ backgroundColor: `${accentColor}33` }}>
            <Music className="w-6 h-6 text-white" />
          </div>
          <p className="text-sm font-semibold text-white">Choose audio file (MP3/WAV)</p>
          <p className="text-[11px] text-neutral-400 mt-1">
            Tags, filename, MusicBrainz, iTunes &amp; TMDB are checked automatically — no typing needed.
          </p>
          <input
            id="song-audio-input"
            type="file"
            accept="audio/mpeg,audio/wav,audio/mp4,audio/ogg,.mp3,.wav,.m4a,.ogg"
            className="hidden"
            onChange={handleAudioFileChange}
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
        >
          Cancel
        </button>
      </div>
    </div>
  );

  const renderIdentifying = () => (
    <div className="space-y-3">
      <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
        <div className="flex items-center gap-2 mb-3">
          <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
          <span className="text-sm font-semibold text-white">Identifying your song…</span>
        </div>
        <div className="space-y-2">
          {log.map((entry, i) => (
            <div key={i} className="flex items-center gap-2 text-[11px] text-neutral-400">
              {entry.status === 'done' ? (
                <CheckCircle className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
              ) : entry.status === 'error' ? (
                <AlertCircle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
              ) : (
                <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin flex-shrink-0" />
              )}
              <span className={entry.status === 'pending' ? 'text-neutral-300' : ''}>{entry.text}</span>
            </div>
          ))}
        </div>
      </div>
      <p className="text-[10px] text-neutral-600 font-mono">This can take a few seconds while providers are checked.</p>
    </div>
  );

  const renderConfirm = () => (
    <div className="space-y-4">
      {/* Identification verdict */}
      <div className={identified ? 'p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25' : 'p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30'}>
        <div className="flex items-center gap-2 mb-1.5">
          {identified ? (
            <BadgeCheck className="w-4 h-4 text-emerald-400" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          )}
          <span className={`text-xs font-bold ${identified ? 'text-emerald-300' : 'text-amber-300'}`}>
            {identified ? 'Song identified' : 'Could not confidently identify this song.'}
          </span>
        </div>
        {identified && resolution?.metadata.overallConfidence ? (
          <p className="text-[10px] text-neutral-400">
            {Math.round(resolution.metadata.overallConfidence * 100)}% confidence
          </p>
        ) : (
          <p className="text-[10px] text-neutral-400">
            Confirm the title below, or edit the details — nothing is invented.
          </p>
        )}
        {resolution && resolution.metadata.sourcesUsed.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap mt-2">
            {resolution.metadata.sourcesUsed.map((s) => (
              <span
                key={s}
                className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-white/10 text-neutral-300 border border-white/10"
              >
                {s}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* File + artwork summary */}
      <div className="flex items-center gap-3">
        {previewArtwork ? (
          <img
            src={previewArtwork}
            alt="Artwork"
            className="w-16 h-16 rounded-xl object-cover border border-white/10 bg-white/5"
          />
        ) : (
          <div className="w-16 h-16 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center">
            <ImageIcon className="w-6 h-6 text-neutral-600" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white truncate">{draft.title || 'Untitled'}</p>
          {draft.movie && <p className="text-xs text-neutral-400 truncate">{draft.movie}</p>}
          {draft.languages?.length ? (
            <p className="text-[11px] text-neutral-500 truncate">
              {draft.languages.join(', ')}
              {draft.year ? ` • ${draft.year}` : ''}
            </p>
          ) : draft.year ? (
            <p className="text-[11px] text-neutral-500">{draft.year}</p>
          ) : null}
          <p className="text-[10px] text-neutral-600 flex items-center gap-1 mt-0.5 truncate">
            <Music className="w-3 h-3 flex-shrink-0" />
            {audioFile?.name}
            {duration ? ` • ${Math.floor(duration / 60)}:${String(Math.floor(duration % 60)).padStart(2, '0')}` : ''}
          </p>
        </div>
      </div>

      {/* Editable metadata (collapsible, optional) */}
      <div className="p-3 rounded-2xl bg-white/3 border border-white/10">
        <button
          type="button"
          onClick={() => setShowDetails((v) => !v)}
          className="w-full flex items-center justify-between text-[11px] font-semibold text-neutral-300"
        >
          <span className="flex items-center gap-1.5">
            <ScanSearch className="w-3.5 h-3.5 text-amber-400" />
            Edit details (optional)
          </span>
          <ChevronDown className={`w-4 h-4 transition-transform ${showDetails ? 'rotate-180' : ''}`} />
        </button>
        {showDetails && (
          <div className="mt-3">
            <SongMetadataFields value={draft} onChange={setDraft} />
          </div>
        )}
      </div>

      {errorMessage && (
        <div className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={() => {
            setStage('pick');
            setAudioFile(null);
            setDraft({});
            setDuplicate(null);
            setResolution(null);
            setArtworkFile(null);
            setServerArtwork(null);
          }}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Different file
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={!audioFile || !draft.title?.trim() || isSubmitting}
          className="px-5 py-2 rounded-xl bg-white hover:bg-amber-100 text-neutral-950 font-bold transition-all disabled:opacity-50 flex items-center gap-1.5"
        >
          <Upload className="w-4 h-4" />
          Upload Song
        </button>
      </div>
    </div>
  );

  const renderUploading = () => (
    <div className="py-6 text-center space-y-4">
      <div className="w-12 h-12 border-3 border-amber-500/20 border-t-amber-400 rounded-full animate-spin mx-auto" />
      <p className="text-sm font-semibold text-white">{statusMessage || 'Uploading...'}</p>
      {isSupabaseConfigured ? (
        <p className="text-[11px] text-neutral-500 font-mono">
          Music catalog → Firestore • Audio &amp; Artwork → Supabase Storage
        </p>
      ) : (
        <p className="text-[11px] text-neutral-500 font-mono">Local browser mode (no Supabase)</p>
      )}
    </div>
  );

  const renderDuplicate = () => {
    if (!duplicate) return null;
    const d = duplicate.song;
    return (
      <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md" onClick={() => setDuplicate(null)} />
        <div className="relative z-10 w-full max-w-sm bg-neutral-900 border border-amber-500/30 rounded-3xl shadow-2xl p-6 animate-in fade-in zoom-in-95 duration-200">
          <div className="flex items-center gap-2.5 mb-4">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Possible duplicate found</h3>
              <p className="text-[11px] text-neutral-400 font-mono">
                {duplicate.reason === 'hash' ? 'Same audio file detected' : 'Same title + movie detected'}
              </p>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-white/5 border border-white/10 mb-4">
            <p className="text-sm font-bold text-white">{d.title}</p>
            {d.movie && <p className="text-xs text-neutral-400 mt-0.5">{d.movie}</p>}
            {d.musicDirectors?.length ? (
              <p className="text-[11px] text-neutral-500 mt-0.5">{d.musicDirectors.slice(0, 2).join(', ')}</p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                onSongAdded(d);
                reset();
                onClose();
              }}
              className="w-full px-4 py-2.5 rounded-xl bg-white hover:bg-amber-100 text-neutral-950 text-xs font-bold transition-colors"
            >
              Use Existing Song
            </button>
            <button
              type="button"
              onClick={() => {
                setDuplicate(null);
                performUpload();
              }}
              className="w-full px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 text-amber-300 text-xs font-bold transition-colors"
            >
              Add Anyway
            </button>
            <button
              type="button"
              onClick={() => setDuplicate(null)}
              className="w-full px-4 py-2.5 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 text-xs font-semibold transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
        <div className="fixed inset-0 bg-black/75 backdrop-blur-md transition-opacity" onClick={onClose} aria-hidden="true" />

        <div className="relative z-10 w-full max-w-lg bg-neutral-900 border border-white/15 rounded-3xl shadow-2xl overflow-hidden p-6 animate-in fade-in zoom-in-95 duration-200">
          <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-white/10 text-white">
                <PlusCircle className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">
                  {stage === 'pick' ? 'Add Song to Library' : stage === 'identifying' ? 'Identifying…' : stage === 'confirm' ? 'Confirm Song' : 'Uploading...'}
                </h3>
                <p className="text-xs text-neutral-400 font-mono">
                  {isFirebaseConfigured || isSupabaseConfigured
                    ? isSupabaseConfigured
                      ? 'Firestore + Supabase Storage connected'
                      : 'Firestore connected (Supabase not configured)'
                    : 'Local browser mode (Firebase not configured)'}
                </p>
              </div>
            </div>
            <button onClick={onClose} aria-label="Close upload modal" className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10">
              <X className="w-5 h-5" />
            </button>
          </div>

          {stage === 'pick' && renderPick()}
          {stage === 'identifying' && renderIdentifying()}
          {stage === 'confirm' && renderConfirm()}
          {stage === 'uploading' && renderUploading()}

          <div className="mt-4 pt-3 border-t border-white/10 text-center">
            <p className="text-[10px] font-mono text-neutral-600 flex items-center justify-center gap-1">
              <Sparkles className="w-3 h-3" />
              Metadata is detected, never invented — you confirm every field before saving.
            </p>
          </div>
        </div>
      </div>

      {renderDuplicate()}
    </>
  );
}