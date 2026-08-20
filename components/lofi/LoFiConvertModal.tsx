'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X, Sparkles, Play, Download, RefreshCw, AlertTriangle, ArrowUpRight, Music2, Loader2, BadgeCheck } from 'lucide-react';
import type { LoFiSong, Song } from '@/types/music';
import { getSongArtistLine, getSongSubtitleLine, getArtworkForSong } from '@/lib/catalogUtils';
import { formatTime } from '@/lib/utils';
import {
  buildLoFiSongId,
  buildLoFiDoc,
  findLoFiBySourceId,
} from '@/lib/lofi/lofiCore';
import { convertAudioToLoFi, fetchSourceAudioAsFile, disposeFFmpeg } from '@/lib/lofi/converter';
import { LOFI_AUDIO_CONFIG, LEGACY_LOFI_AUDIO_CONFIG } from '@/lib/lofi/audioConfig';
import { uploadLoFiAudioFile } from '@/lib/storage';
import { upsertLoFiSongToFirestore } from '@/lib/lofi/lofiStore';
import { downloadLoFiBlob } from '@/lib/lofi/download';
import { trackLofiEvent } from '@/lib/lofi/analytics';
import { LoFiProgress, type LoFiUiStage } from './LoFiProgress';

interface LoFiConvertModalProps {
  isOpen: boolean;
  onClose: () => void;
  song: Song | null;
  allSongs: Song[];
  lofiSongs: LoFiSong[];
  onConverted: (song: LoFiSong) => void;
  onViewOriginal?: (song: Song) => void;
  accentColor?: string;
}

type ConvertStage = LoFiUiStage | 'exists';

export function LoFiConvertModal({
  isOpen,
  onClose,
  song,
  allSongs,
  lofiSongs,
  onConverted,
  onViewOriginal,
  accentColor = '#a78bfa',
}: LoFiConvertModalProps) {
  const [stage, setStage] = useState<ConvertStage>('pick');
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmRecreate, setConfirmRecreate] = useState(false);
  const [busy, setBusy] = useState(false);
  // Dev-only A/B switch ("Original vs Current vs New"). Always false in prod.
  const [useLegacyForAB, setUseLegacyForAB] = useState(false);
  const isDev = process.env.NODE_ENV !== 'production';

  const existingRef = useRef<LoFiSong | null>(null);
  existingRef.current = song ? findLoFiBySourceId(lofiSongs, song.id) : null;

  const reset = useCallback(() => {
    setStage('pick');
    setProgress(0);
    setMessage('');
    setError(null);
    setConfirmRecreate(false);
    setBusy(false);
  }, []);

  useEffect(() => {
    if (isOpen) reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && song && existingRef.current) setStage('exists');
    else if (isOpen && song) setStage('pick');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, song?.id]);

  if (!isOpen || !song) return null;

  const lofiId = buildLoFiSongId(song.id);
  const existing = existingRef.current;
  const artwork = getArtworkForSong(song, allSongs);

  const performConversion = async () => {
    setBusy(true);
    setError(null);
    setStage('analyzing');
    setProgress(3);
    setMessage('Downloading original audio…');
    trackLofiEvent('lofi_conversion_started', { sourceSongId: song.id, mode: 'convert' });

    try {
      setProgress(6);
      const file = await fetchSourceAudioAsFile(song.audioUrl, `${song.id}.mp3`);

      setMessage('Applying Lo-Fi effects…');
      const { blob } = await convertAudioToLoFi(file, {
        config: useLegacyForAB ? LEGACY_LOFI_AUDIO_CONFIG : LOFI_AUDIO_CONFIG,
        onProgress: ({ phase, progress: p }) => {
          setStage(phase === 'encoding' ? 'encoding' : 'converting');
          setProgress(p);
          setMessage(phase === 'encoding' ? 'Encoding…' : 'Applying Lo-Fi effects…');
        },
      });

      setStage('uploading');
      setProgress(88);
      setMessage('Uploading Lo-Fi version…');
      const lofiFile = new File([blob], 'lofi.mp3', { type: 'audio/mpeg' });
      const url = await uploadLoFiAudioFile(lofiFile, lofiId, (p) => setProgress(88 + p * 0.1));

      setStage('saving');
      setProgress(99);
      setMessage('Saving to Lo-Fi library…');
      const doc = buildLoFiDoc(song, lofiId, url);
      await upsertLoFiSongToFirestore(doc);

      setStage('done');
      setProgress(100);
      onConverted(doc);
      trackLofiEvent('lofi_conversion_completed', { sourceSongId: song.id, mode: 'convert' });
    } catch (err: any) {
      console.error('Lo-Fi conversion failed:', err);
      setError(err?.message || 'Conversion failed. Please try again.');
      setStage('failed');
      trackLofiEvent('lofi_conversion_failed', { sourceSongId: song.id, mode: 'convert', error: String(err?.message) });
    } finally {
      setBusy(false);
      disposeFFmpeg().catch(() => {});
    }
  };

  const handleDownload = async () => {
    if (!existing) return;
    try {
      await downloadLoFiBlob(existing.lofiAudioUrl, existing.title);
      trackLofiEvent('lofi_downloaded', { lofiSongId: existing.id, via: 'convert-modal' });
    } catch (err: any) {
      setError(err?.message || 'Download failed.');
    }
  };

  const renderExists = () => (
    <div className="space-y-4">
      <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-start gap-2.5">
        <BadgeCheck className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
        <div>
          <p className="text-xs font-bold text-emerald-300">Lo-Fi version already exists</p>
          <p className="text-[11px] text-neutral-400 mt-0.5">
            Recreating will regenerate it from the original and replace this version.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {artwork ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={artwork} alt={song.title} className="w-16 h-16 rounded-xl object-cover border border-white/10 bg-white/5" />
        ) : (
          <div className="w-16 h-16 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center">
            <Music2 className="w-6 h-6 text-violet-400" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white truncate">{song.title}</p>
          <p className="text-xs text-neutral-400 truncate">{getSongArtistLine(song)}</p>
          <p className="text-[11px] text-neutral-500 truncate">
            {getSongSubtitleLine(song)} • {formatTime(song.duration ?? 0)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleDownload}
          className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          Download
        </button>
        <button
          type="button"
          onClick={() => onViewOriginal?.(song)}
          className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white transition-colors"
        >
          <ArrowUpRight className="w-3.5 h-3.5" />
          View Original
        </button>
      </div>

      <button
        type="button"
        onClick={() => setConfirmRecreate(true)}
        disabled={busy}
        className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-neutral-950 transition-colors disabled:opacity-50"
        style={{ backgroundColor: accentColor }}
      >
        <RefreshCw className="w-3.5 h-3.5" />
        Recreate Lo-Fi Version
      </button>
    </div>
  );

  const renderPick = () => (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        {artwork ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={artwork} alt={song.title} className="w-16 h-16 rounded-xl object-cover border border-white/10 bg-white/5" />
        ) : (
          <div className="w-16 h-16 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center">
            <Music2 className="w-6 h-6 text-violet-400" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white truncate">{song.title}</p>
          <p className="text-xs text-neutral-400 truncate">{getSongArtistLine(song)}</p>
          <p className="text-[11px] text-neutral-500 truncate">
            {getSongSubtitleLine(song)} • {formatTime(song.duration ?? 0)}
          </p>
        </div>
      </div>

      <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
        <div className="flex items-center gap-2 mb-2">
          <Sparkles className="w-4 h-4 text-violet-400" />
          <p className="text-xs font-bold text-white">Lo-Fi recipe</p>
        </div>
        <ul className="text-[11px] text-neutral-400 space-y-1">
          <li>
            • Tempo slowed to ~{Math.round((1 - LOFI_AUDIO_CONFIG.tempoMultiplier) * 100)}% for a
            gentle, chill feel
          </li>
          <li>
            • Pitch dropped ~{Math.abs(LOFI_AUDIO_CONFIG.pitchSemitones)} semitone
            {Math.abs(LOFI_AUDIO_CONFIG.pitchSemitones) > 1 ? 's' : ''} (warm &amp; mellow)
          </li>
          <li>• Highs rolled off for that tape-like finish</li>
          <li>• Gentle compression + subtle vintage character</li>
          <li>• Normalized to prevent clipping</li>
        </ul>
        {isDev && (
          <label className="mt-2.5 flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={useLegacyForAB}
              onChange={(e) => setUseLegacyForAB(e.target.checked)}
              className="accent-violet-500"
            />
            <span className="text-[10px] text-amber-300/80 font-mono">
              Dev A/B: use legacy aggressive settings (0.9x / −2 st)
            </span>
          </label>
        )}
      </div>

      <p className="text-[10px] text-neutral-600 font-mono">
        Runs entirely in your browser (FFmpeg WASM) — no audio ever leaves your device until you save it.
      </p>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <div className="fixed inset-0 bg-black/80 backdrop-blur-md" onClick={onClose} aria-hidden="true" />

      <div className="relative z-10 w-full max-w-md bg-neutral-900 border border-white/15 rounded-3xl shadow-2xl overflow-hidden p-6 animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-violet-500/20 text-violet-300 border border-violet-500/30">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                {stage === 'exists' ? 'Lo-Fi Version' : stage === 'done' ? 'Converted!' : stage === 'failed' ? 'Conversion failed' : 'Create Lo-Fi Version'}
              </h3>
              <p className="text-xs text-neutral-400 font-mono">Originals are never modified</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {existing && renderExists()}
        {stage === 'pick' && !existing && renderPick()}
        {stage === 'pick' && !existing && (
          <div className="mt-4 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={performConversion}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold text-neutral-950 transition-all disabled:opacity-50"
              style={{ backgroundColor: accentColor }}
            >
              <Sparkles className="w-4 h-4" />
              Convert to Lo-Fi
            </button>
          </div>
        )}

        {stage === 'exists' && (
          <div className="mt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              Close
            </button>
          </div>
        )}

        {stage !== 'pick' && stage !== 'exists' && (
          <LoFiProgress stage={stage} progress={progress} message={message} error={error ?? undefined} accentColor={accentColor} />
        )}

        {(stage === 'analyzing' || stage === 'converting' || stage === 'encoding' || stage === 'uploading' || stage === 'saving' || stage === 'failed') && (
          <div className="mt-4 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-4 py-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-50"
            >
              {stage === 'failed' ? 'Close' : 'Cancel'}
            </button>
            {stage === 'failed' && (
              <button
                type="button"
                onClick={performConversion}
                disabled={busy}
                className="px-5 py-2 rounded-xl text-xs font-bold text-neutral-950 disabled:opacity-50"
                style={{ backgroundColor: accentColor }}
              >
                Retry
              </button>
            )}
          </div>
        )}

        {stage === 'done' && (
          <div className="mt-4 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-neutral-950 text-xs font-bold"
              style={{ backgroundColor: accentColor }}
            >
              Done
            </button>
          </div>
        )}
      </div>

      {/* Recreate confirmation */}
      {confirmRecreate && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/80 backdrop-blur-md" onClick={() => setConfirmRecreate(false)} />
          <div className="relative z-10 w-full max-w-sm bg-neutral-900 border border-violet-500/30 rounded-3xl shadow-2xl p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center gap-2.5 mb-4">
              <div className="p-2 rounded-xl bg-violet-500/20 text-violet-300 border border-violet-500/30">
                <RefreshCw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Recreate Lo-Fi version?</h3>
                <p className="text-[11px] text-neutral-400 font-mono">Replaces the current version</p>
              </div>
            </div>
            <p className="text-xs text-neutral-400 mb-4">
              The existing Lo-Fi file for <span className="text-white font-semibold">{song.title}</span> will be
              regenerated from the original and replaced.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmRecreate(false)}
                className="flex-1 px-4 py-2.5 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 text-xs font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmRecreate(false);
                  performConversion();
                }}
                className="flex-1 px-4 py-2.5 rounded-xl text-xs font-bold text-neutral-950"
                style={{ backgroundColor: accentColor }}
              >
                Recreate
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}