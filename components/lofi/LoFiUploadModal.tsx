'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  PlusCircle,
  X,
  Music,
  Image as ImageIcon,
  CheckCircle,
  AlertCircle,
  Sparkles,
  ArrowLeft,
  AlertTriangle,
  ChevronDown,
  BadgeCheck,
  Loader2,
  Upload,
  Disc3,
} from 'lucide-react';
import type { LoFiSong, Song } from '@/types/music';
import { isFirebaseConfigured } from '@/lib/firebase';
import { isSupabaseConfigured } from '@/lib/supabase';
import { findDuplicateByHash, findDuplicateByTitleMovie } from '@/lib/dataProvider';
import type { ResolveResult } from '@/lib/metadata/types';
import {
  analyzeFileCore,
  buildAnalyzeDeps,
  buildUploadDeps,
  buildSongPayload,
  uploadItemCore,
  toExistingSongRefs,
  payloadToSong,
  type ImportItem,
  BULK_IMPORT_DEFAULTS,
} from '@/lib/bulkImport';
import { SongMetadataFields } from '@/components/modals/SongMetadataFields';
import {
  buildLoFiSongId,
  buildLoFiDoc,
} from '@/lib/lofi/lofiCore';
import { convertAudioToLoFi, fetchSourceAudioAsFile, disposeFFmpeg } from '@/lib/lofi/converter';
import { uploadLoFiAudioFile } from '@/lib/storage';
import { upsertLoFiSongToFirestore } from '@/lib/lofi/lofiStore';
import { trackLofiEvent } from '@/lib/lofi/analytics';
import { LoFiProgress, type LoFiUiStage } from './LoFiProgress';

interface LoFiUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  allSongs: Song[];
  onSongAdded: (song: Song) => void;
  onLofiAdded: (song: LoFiSong) => void;
  accentColor?: string;
}

interface DuplicateCandidate {
  song: Song;
  reason: 'hash' | 'title-movie';
}

type ModalStage = LoFiUiStage | 'pick' | 'identifying' | 'confirm';

interface LogEntry {
  status: 'pending' | 'done' | 'error';
  text: string;
}

export function LoFiUploadModal({
  isOpen,
  onClose,
  allSongs,
  onSongAdded,
  onLofiAdded,
  accentColor = '#a78bfa',
}: LoFiUploadModalProps) {
  const [stage, setStage] = useState<ModalStage>('pick');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [artworkFile, setArtworkFile] = useState<File | null>(null);
  const [serverArtwork, setServerArtwork] = useState<ResolveResult['artwork']>(null);
  const [draft, setDraft] = useState<Partial<Song>>({});
  const [resolution, setResolution] = useState<ResolveResult | null>(null);
  const [fileHash, setFileHash] = useState('');
  const [duration, setDuration] = useState<number | undefined>(undefined);
  const [duplicate, setDuplicate] = useState<DuplicateCandidate | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [showDetails, setShowDetails] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [converted, setConverted] = useState<LoFiSong | null>(null);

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
    setProgress(0);
    setMessage('');
    setErrorMessage(null);
    setBusy(false);
    setConverted(null);
  }, []);

  useEffect(() => {
    if (isOpen) reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // ─── Step 1: pick → identify (reuses the bulk metadata pipeline) ──────────
  const handleAudioFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setAudioFile(file);
    setStage('identifying');
    setLog([
      { status: 'pending', text: 'Reading audio tags…' },
      { status: 'pending', text: 'Computing file fingerprint…' },
      { status: 'pending', text: 'Querying metadata providers…' },
    ]);

    try {
      const item = await analyzeFileCore(
        { file, filePath: file.name },
        toExistingSongRefs(allSongs),
        buildAnalyzeDeps(),
        BULK_IMPORT_DEFAULTS
      );
      setDuration(item.duration);
      setFileHash(item.fileHash ?? '');
      setResolution(item.resolution ?? null);
      setDraft((item.draft ?? {}) as Partial<Song>);
      setArtworkFile(item.artworkFile ?? null);
      setServerArtwork(item.serverArtwork ?? null);
      const identified = item.status === 'identified';
      setLog([
        { status: 'done', text: item.embedded?.title || item.embedded?.album ? 'Audio tags found' : 'No audio tags found' },
        { status: 'done', text: 'File fingerprint computed' },
        { status: identified ? 'done' : 'error', text: identified ? 'Song identified' : 'Could not confidently identify this song.' },
      ]);
      setStage('confirm');
    } catch (err) {
      console.error('Analysis failed:', err);
      setErrorMessage('Analysis failed. Please try again.');
      setStage('pick');
    }
  };

  // ─── Duplicate check vs the normal catalog ─────────────────────────────────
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

  // ─── The full job: store original FIRST, then convert ──────────────────────
  const runJob = async (sourceOverride?: Song) => {
    setBusy(true);
    setErrorMessage(null);

    try {
      let source: Song;
      let convertFile: File | null;

      if (sourceOverride) {
        // Duplicate resolution: use the existing catalog song as the source.
        source = sourceOverride;
        setStage('analyzing');
        setProgress(4);
        setMessage('Fetching original audio…');
        convertFile = await fetchSourceAudioAsFile(source.audioUrl, `${source.id}.mp3`);
        trackLofiEvent('lofi_conversion_started', { sourceSongId: source.id, mode: 'upload-uses-existing' });
      } else {
        if (!audioFile || !draft.title?.trim()) throw new Error('Please choose an audio file and confirm a title.');
        // 1) Upload & persist the ORIGINAL first (byte-for-byte unchanged).
        setStage('analyzing');
        setProgress(6);
        setMessage('Storing original song in your library…');
        const item: ImportItem = {
          key: `${audioFile.name}::${audioFile.size}::${audioFile.lastModified}`,
          fileName: audioFile.name,
          filePath: audioFile.name,
          fileSize: audioFile.size,
          file: audioFile,
          status: 'pending',
          progress: 0,
          retryCount: 0,
          draft: draft as ImportItem['draft'],
          artworkFile,
          serverArtwork,
          fileHash: fileHash || undefined,
          duration,
        };
        const deps = buildUploadDeps();
        const result = await uploadItemCore(deps, item, BULK_IMPORT_DEFAULTS, (p) => {
          if (p >= 40 && p < 60) setProgress(8 + ((p - 40) / 60) * 10);
        });
        if (result.status === 'failed') throw new Error(result.error || 'Failed to store the original song.');
        const payload = buildSongPayload(result, { audioUrl: result.uploadedAudioUrl!, artworkUrl: result.uploadedArtworkUrl });
        source = payloadToSong(payload);
        onSongAdded(source);
        convertFile = audioFile;
        trackLofiEvent('lofi_conversion_started', { sourceSongId: source.id, mode: 'upload' });
      }

      // 2) Convert (browser FFmpeg WASM).
      setMessage('Applying Lo-Fi effects…');
      const { blob } = await convertAudioToLoFi(convertFile, {
        onProgress: ({ phase, progress: p }) => {
          setStage(phase === 'encoding' ? 'encoding' : 'converting');
          setProgress(phase === 'encoding' ? 85 + p * 0.08 : 12 + p * 0.7);
          setMessage(phase === 'encoding' ? 'Encoding…' : 'Applying Lo-Fi effects…');
        },
      });

      // 3) Upload the Lo-Fi file to its own bucket.
      setStage('uploading');
      setProgress(94);
      setMessage('Uploading Lo-Fi version…');
      const lofiId = buildLoFiSongId(source.id);
      const lofiFile = new File([blob], 'lofi.mp3', { type: 'audio/mpeg' });
      const url = await uploadLoFiAudioFile(lofiFile, lofiId, (p) => setProgress(94 + p * 0.05));

      // 4) Save the Lo-Fi doc in its own collection.
      setStage('saving');
      setProgress(99.5);
      setMessage('Saving to Lo-Fi library…');
      const doc = buildLoFiDoc(source, lofiId, url);
      await upsertLoFiSongToFirestore(doc);

      setStage('done');
      setProgress(100);
      setConverted(doc);
      onLofiAdded(doc);
      trackLofiEvent('lofi_conversion_completed', { sourceSongId: source.id, mode: 'upload' });
    } catch (err: any) {
      console.error('Lo-Fi job failed:', err);
      setErrorMessage(err?.message || 'Something went wrong. Please try again.');
      setStage('failed');
      trackLofiEvent('lofi_conversion_failed', { mode: 'upload', error: String(err?.message) });
    } finally {
      setBusy(false);
      disposeFFmpeg().catch(() => {});
    }
  };

  const handleConfirm = async () => {
    setErrorMessage(null);
    if (!audioFile) return setErrorMessage('Please choose an audio file.');
    if (!draft.title?.trim()) return setErrorMessage('Title is required.');
    const found = await checkDuplicates();
    if (found) {
      setDuplicate(found);
      return;
    }
    await runJob();
  };

  if (!isOpen) return null;

  const identified = Boolean(resolution?.metadata?.identified);
  const previewArtwork = artworkFile
    ? artworkFile.type.startsWith('image/')
      ? URL.createObjectURL(artworkFile)
      : null
    : serverArtwork?.dataUrl || serverArtwork?.url || null;

  // ─── Render: pick ───────────────────────────────────────────────────────────
  const renderPick = () => (
    <div className="space-y-4 text-xs">
      <div
        className="p-5 rounded-2xl bg-white/5 border-2 border-dashed border-white/15 hover:border-violet-400/40 transition-colors cursor-pointer"
        onClick={() => document.getElementById('lofi-audio-input')?.click()}
      >
        <div className="flex flex-col items-center text-center">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center mb-3" style={{ backgroundColor: `${accentColor}33` }}>
            <Music className="w-6 h-6 text-white" />
          </div>
          <p className="text-sm font-semibold text-white">Choose audio file (MP3/WAV)</p>
          <p className="text-[11px] text-neutral-400 mt-1">
            The original is stored in your library first, then converted to Lo-Fi — the original file is never modified.
          </p>
          <input
            id="lofi-audio-input"
            type="file"
            accept="audio/mpeg,audio/wav,audio/mp4,audio/ogg,.mp3,.wav,.m4a,.ogg"
            className="hidden"
            onChange={handleAudioFileChange}
          />
        </div>
      </div>
      <div className="flex items-center justify-end gap-2 pt-1">
        <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors">
          Cancel
        </button>
      </div>
    </div>
  );

  // ─── Render: identifying ────────────────────────────────────────────────────
  const renderIdentifying = () => (
    <div className="space-y-3">
      <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
        <div className="flex items-center gap-2 mb-3">
          <Loader2 className="w-4 h-4 text-violet-400 animate-spin" />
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
                <Loader2 className="w-3.5 h-3.5 text-violet-400 animate-spin flex-shrink-0" />
              )}
              <span className={entry.status === 'pending' ? 'text-neutral-300' : ''}>{entry.text}</span>
            </div>
          ))}
        </div>
      </div>
      <p className="text-[10px] text-neutral-600 font-mono">Metadata is detected, never invented.</p>
    </div>
  );

  // ─── Render: confirm ────────────────────────────────────────────────────────
  const renderConfirm = () => (
    <div className="space-y-4">
      <div className={identified ? 'p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25' : 'p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30'}>
        <div className="flex items-center gap-2 mb-1.5">
          {identified ? <BadgeCheck className="w-4 h-4 text-emerald-400" /> : <AlertTriangle className="w-4 h-4 text-amber-400" />}
          <span className={`text-xs font-bold ${identified ? 'text-emerald-300' : 'text-amber-300'}`}>
            {identified ? 'Song identified' : 'Could not confidently identify this song.'}
          </span>
        </div>
        <p className="text-[10px] text-neutral-400">Confirm the title below — the original is stored first, then converted.</p>
      </div>

      <div className="flex items-center gap-3">
        {previewArtwork ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewArtwork} alt="Artwork" className="w-16 h-16 rounded-xl object-cover border border-white/10 bg-white/5" />
        ) : (
          <div className="w-16 h-16 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center">
            <ImageIcon className="w-6 h-6 text-neutral-600" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white truncate">{draft.title || 'Untitled'}</p>
          {draft.movie && <p className="text-xs text-neutral-400 truncate">{draft.movie}</p>}
          <p className="text-[10px] text-neutral-600 mt-0.5 truncate">
            {audioFile?.name}
            {duration ? ` • ${Math.floor(duration / 60)}:${String(Math.floor(duration % 60)).padStart(2, '0')}` : ''}
          </p>
        </div>
      </div>

      <div className="p-3 rounded-2xl bg-white/3 border border-white/10">
        <button
          type="button"
          onClick={() => setShowDetails((v) => !v)}
          className="w-full flex items-center justify-between text-[11px] font-semibold text-neutral-300"
        >
          <span className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-violet-400" />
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
          disabled={!audioFile || !draft.title?.trim() || busy}
          className="px-5 py-2 rounded-xl text-neutral-950 font-bold transition-all disabled:opacity-50 flex items-center gap-1.5"
          style={{ backgroundColor: accentColor }}
        >
          <Disc3 className="w-4 h-4" />
          Store + Convert to Lo-Fi
        </button>
      </div>
    </div>
  );

  const isProgressStage = stage === 'analyzing' || stage === 'converting' || stage === 'encoding' || stage === 'uploading' || stage === 'saving' || stage === 'done' || stage === 'failed';

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
        <div className="fixed inset-0 bg-black/75 backdrop-blur-md transition-opacity" onClick={onClose} aria-hidden="true" />

        <div className="relative z-10 w-full max-w-lg bg-neutral-900 border border-white/15 rounded-3xl shadow-2xl overflow-hidden p-6 animate-in fade-in zoom-in-95 duration-200">
          <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-violet-500/20 text-violet-300 border border-violet-500/30">
                <Disc3 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">
                  {stage === 'pick' ? 'Add Music to Lo-Fi' : stage === 'identifying' ? 'Identifying…' : stage === 'confirm' ? 'Confirm & Convert' : 'Creating Lo-Fi…'}
                </h3>
                <p className="text-xs text-neutral-400 font-mono">
                  {isFirebaseConfigured || isSupabaseConfigured
                    ? isSupabaseConfigured
                      ? 'Original → Firestore + Supabase • Lo-Fi → separate library'
                      : 'Firestore connected (Supabase not configured)'
                    : 'Local browser mode (Firebase not configured)'}
                </p>
              </div>
            </div>
            <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10">
              <X className="w-5 h-5" />
            </button>
          </div>

          {stage === 'pick' && renderPick()}
          {stage === 'identifying' && renderIdentifying()}
          {stage === 'confirm' && renderConfirm()}
          {isProgressStage && <LoFiProgress stage={stage} progress={progress} message={message} error={errorMessage ?? undefined} accentColor={accentColor} />}

          {isProgressStage && (
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className="px-4 py-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-50"
              >
                {stage === 'done' ? 'Close' : 'Cancel'}
              </button>
              {stage === 'failed' && (
                <button
                  type="button"
                  onClick={() => {
                    if (audioFile) runJob();
                    else setStage('pick');
                  }}
                  disabled={busy}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-neutral-950 disabled:opacity-50"
                  style={{ backgroundColor: accentColor }}
                >
                  Retry
                </button>
              )}
            </div>
          )}

          <div className="mt-4 pt-3 border-t border-white/10 text-center">
            <p className="text-[10px] font-mono text-neutral-600 flex items-center justify-center gap-1">
              <Sparkles className="w-3 h-3" />
              Conversion runs in your browser — the original file stays untouched.
            </p>
          </div>
        </div>
      </div>

      {/* Duplicate dialog (normal catalog) */}
      {duplicate && (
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
                  {duplicate.reason === 'hash' ? 'Same audio already in your library' : 'Same title + movie already in your library'}
                </p>
              </div>
            </div>
            <p className="text-xs text-neutral-400 mb-4">
              You can convert the <span className="text-white font-semibold">{duplicate.song.title}</span> that already
              exists instead of uploading the file again.
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setDuplicate(null);
                  runJob(duplicate.song);
                }}
                className="w-full px-4 py-2.5 rounded-xl text-xs font-bold text-neutral-950"
                style={{ backgroundColor: accentColor }}
              >
                Use Existing & Convert
              </button>
              <button
                type="button"
                onClick={() => {
                  setDuplicate(null);
                  runJob();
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
      )}

      {/* Success toast */}
      {converted && stage === 'done' && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[70] px-4 py-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-2 shadow-xl animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle className="w-4 h-4 text-emerald-400" />
          Lo-Fi version of “{converted.title}” added to your Lo-Fi library.
        </div>
      )}
    </>
  );
}