'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Upload,
  FolderOpen,
  Music,
  Image as ImageIcon,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  X,
  Loader2,
  ChevronDown,
  Trash2,
  Pencil,
  RefreshCw,
  Pause,
  Play,
  Square,
  BadgeCheck,
  Sparkles,
  FileUp,
} from 'lucide-react';
import { Song } from '@/types/music';
import { isFirebaseConfigured } from '@/lib/firebase';
import { isSupabaseConfigured } from '@/lib/supabase';
import { SongMetadataFields } from '@/components/modals/SongMetadataFields';
import {
  analyzeManyCore,
  buildAnalyzeDeps,
  buildUploadDeps,
  computeSummary,
  createUploadQueue,
  type ImportItem,
  type ImportStatus,
  type ImportSummary,
  type DuplicateChoice,
  type FileSource,
  type UploadQueueHandle,
  type UploadQueueState,
  BULK_IMPORT_DEFAULTS,
  type BulkImportSettings,
  isSupportedAudioFile,
} from '@/lib/bulkImport';

type Phase = 'select' | 'analyzing' | 'review' | 'uploading' | 'summary';

interface BulkImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  allSongs: Song[];
  accentColor?: string;
}

const STATUS_LABEL: Record<ImportStatus, string> = {
  pending: 'Waiting',
  analyzing: 'Analyzing',
  identified: 'Identified',
  'needs-review': 'Needs review',
  duplicate: 'Duplicate',
  ready: 'Ready',
  uploading: 'Uploading',
  uploaded: 'Uploaded',
  failed: 'Failed',
};

function StatusBadge({ status }: { status: ImportStatus }) {
  const map: Record<ImportStatus, { cls: string; icon: React.ReactNode }> = {
    pending: { cls: 'bg-white/5 text-neutral-400 border-white/10', icon: <Loader2 className="w-3 h-3 animate-spin" /> },
    analyzing: { cls: 'bg-amber-500/10 text-amber-300 border-amber-500/30', icon: <Loader2 className="w-3 h-3 animate-spin" /> },
    identified: { cls: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30', icon: <CheckCircle2 className="w-3 h-3" /> },
    'needs-review': { cls: 'bg-amber-500/10 text-amber-300 border-amber-500/30', icon: <AlertTriangle className="w-3 h-3" /> },
    duplicate: { cls: 'bg-violet-500/10 text-violet-300 border-violet-500/30', icon: <AlertTriangle className="w-3 h-3" /> },
    ready: { cls: 'bg-white/5 text-neutral-300 border-white/10', icon: <BadgeCheck className="w-3 h-3" /> },
    uploading: { cls: 'bg-amber-500/10 text-amber-300 border-amber-500/30', icon: <Loader2 className="w-3 h-3 animate-spin" /> },
    uploaded: { cls: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30', icon: <CheckCircle2 className="w-3 h-3" /> },
    failed: { cls: 'bg-rose-500/10 text-rose-300 border-rose-500/30', icon: <AlertCircle className="w-3 h-3" /> },
  };
  const m = map[status];
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${m.cls}`}>
      {m.icon}
      {STATUS_LABEL[status]}
    </span>
  );
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function durationLabel(duration?: number): string {
  if (!duration || !isFinite(duration)) return '';
  return `${Math.floor(duration / 60)}:${String(Math.floor(duration % 60)).padStart(2, '0')}`;
}

export function BulkImportModal({
  isOpen,
  onClose,
  allSongs,
  accentColor = '#f59e0b',
}: BulkImportModalProps) {
  const [phase, setPhase] = useState<Phase>('select');
  const [items, setItems] = useState<ImportItem[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [dragActive, setDragActive] = useState(false);
  const [editKey, setEditKey] = useState<string | null>(null);
  const [analyzingCount, setAnalyzingCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [queue, setQueue] = useState<UploadQueueHandle | null>(null);
  const [queueState, setQueueState] = useState<UploadQueueState | null>(null);
  const [settings] = useState<BulkImportSettings>(BULK_IMPORT_DEFAULTS);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const objectUrlsRef = useRef<string[]>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      for (const url of objectUrlsRef.current) URL.revokeObjectURL(url);
      objectUrlsRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      setPhase('select');
      setItems([]);
      setSelectedKeys(new Set());
      setDragActive(false);
      setEditKey(null);
      setError(null);
      setNotice(null);
      setSummary(null);
      setQueue(null);
      setQueueState(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const rememberUrl = useCallback((url?: string) => {
    if (url && url.startsWith('blob:')) objectUrlsRef.current.push(url);
    return url;
  }, []);

  // ─── File intake ───────────────────────────────────────────────────────────
  const intakeFiles = useCallback(
    (fileList: FileList | File[]) => {
      setError(null);
      setNotice(null);

      const sources: FileSource[] = [];
      let unsupported = 0;
      const seen = new Set<string>();

      const files = Array.from(fileList);
      for (const file of files) {
        if (!isSupportedAudioFile(file.name)) {
          unsupported++;
          continue;
        }
        const filePath = (file as unknown as { webkitRelativePath?: string }).webkitRelativePath || file.name;
        const key = `${filePath}::${file.size}::${file.lastModified}`;
        if (seen.has(key)) continue;
        seen.add(key);
        sources.push({ file, filePath });
      }

      if (sources.length === 0) {
        setError('No supported audio files found (MP3, WAV, M4A, OGG).');
        return;
      }

      if (unsupported > 0) setNotice(`${unsupported} unsupported file(s) skipped.`);

      setPhase('analyzing');
      setItems([]);
      setSelectedKeys(new Set());
      setAnalyzingCount(0);

      const onItemDone = () => setAnalyzingCount((c) => c + 1);

      void analyzeManyCore(sources, allSongs, buildAnalyzeDeps(), settings, { onItemDone }).then((results) => {
        if (!mountedRef.current) return;

        const withPreview = results.map((it) => {
          let preview = it.artworkPreviewUrl;
          if (it.artworkFile && typeof URL !== 'undefined') {
            preview = rememberUrl(URL.createObjectURL(it.artworkFile)) ?? preview;
          }
          return { ...it, artworkPreviewUrl: preview };
        });

        setItems(withPreview);
        setAnalyzingCount(withPreview.length);

        // Default selection: identified → selected; needs-review → not; duplicate → only when a non-skip choice is set.
        const selected = new Set<string>();
        for (const it of withPreview) {
          if (it.status === 'identified' || it.status === 'ready') selected.add(it.key);
          if (it.status === 'duplicate' && it.duplicateChoice && it.duplicateChoice !== 'skip') selected.add(it.key);
        }
        setSelectedKeys(selected);
        setPhase('review');
      });
    },
    [allSongs, settings, rememberUrl]
  );

  // ─── Selection / eligibility helpers ───────────────────────────────────────
  const isUploadable = useCallback((it: ImportItem) => {
    if (it.status === 'failed') return false;
    if (it.status === 'duplicate') return it.duplicateChoice !== 'skip';
    if (it.status === 'identified' || it.status === 'ready' || it.status === 'needs-review') return true;
    return false;
  }, []);

  const toggleSelect = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectAll = () => {
    const next = new Set<string>();
    for (const it of items) if (isUploadable(it)) next.add(it.key);
    setSelectedKeys(next);
  };

  const deselectAll = () => setSelectedKeys(new Set());

  const setDuplicateChoice = (key: string, choice: DuplicateChoice) => {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, duplicateChoice: choice } : it)));
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (choice === 'skip') next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const updateDraft = (key: string, draft: Partial<Song>) => {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, draft: draft as ImportItem['draft'] } : it)));
  };

  const removeItem = (key: string) => {
    setItems((prev) => prev.filter((it) => it.key !== key));
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  };

  const retryFailed = () => {
    const pendingItems = items.map((it) =>
      it.status === 'failed' ? { ...it, status: 'pending' as const, progress: 0, error: undefined } : it
    );
    setItems(pendingItems);
    startUpload(pendingItems);
  };

  // ─── Upload orchestration ──────────────────────────────────────────────────
  const startUpload = (batch: ImportItem[]) => {
    const q = createUploadQueue(batch, buildUploadDeps(), settings);
    q.subscribe((list, st) => {
      setItems(list);
      setQueueState(st);
      if (st.completed) {
        if (st.cancelled) {
          setPhase('review');
        } else {
          setSummary(computeSummary(list));
          setPhase('summary');
        }
      }
    });
    setQueue(q);
    setPhase('uploading');
    q.start();
  };

  const beginUpload = () => {
    const eligible = items.filter((it) => selectedKeys.has(it.key) && isUploadable(it));
    if (eligible.length === 0) {
      setError('Select at least one song to upload.');
      return;
    }
    setError(null);
    const pendingItems = items.map((it) =>
      eligible.some((e) => e.key === it.key)
        ? { ...it, status: 'pending' as const, progress: 0, error: undefined }
        : it
    );
    setItems(pendingItems);
    startUpload(pendingItems);
  };

  const eligibleCount = items.filter((it) => selectedKeys.has(it.key) && isUploadable(it)).length;
  const summaryCounts = computeSummary(items);

  if (!isOpen) return null;

  // ─── Render: SELECT ────────────────────────────────────────────────────────
  const renderSelect = () => (
    <div className="space-y-4">
      <div
        className={`p-6 rounded-2xl border-2 border-dashed transition-colors ${
          dragActive ? 'border-amber-500/60 bg-amber-500/10' : 'border-white/15 bg-white/5'
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          intakeFiles(e.dataTransfer.files);
        }}
      >
        <div className="flex flex-col items-center text-center cursor-pointer" onClick={() => fileInputRef.current?.click()}>
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3" style={{ backgroundColor: `${accentColor}33` }}>
            <FileUp className="w-7 h-7 text-white" />
          </div>
          <p className="text-sm font-semibold text-white">Drop your music here</p>
          <p className="text-[11px] text-neutral-400 mt-1 max-w-sm">
            Select many files at once, or drag a folder with your music library. Every song is analyzed automatically —
            metadata and artwork are detected, never invented.
          </p>
          <p className="text-[10px] text-neutral-600 mt-2 font-mono">MP3 · WAV · M4A · OGG</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white hover:bg-amber-100 text-neutral-950 text-xs font-bold transition-colors"
        >
          <Upload className="w-4 h-4" />
          Choose Music Files
        </button>
        <button
          type="button"
          onClick={() => folderInputRef.current?.click()}
          className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-bold transition-colors"
        >
          <FolderOpen className="w-4 h-4" />
          Choose Folder
        </button>
      </div>

      <div className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-start gap-2">
        <Sparkles className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
        <p className="text-[11px] text-neutral-400">
          Automatic pipeline per song: embedded tags → filename → MusicBrainz → iTunes → TMDB → cross-check → confidence →
          artwork. Duplicates are detected and skipped by default.
        </p>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="audio/mpeg,audio/wav,audio/mp4,audio/ogg,.mp3,.wav,.m4a,.ogg"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) intakeFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        className="hidden"
        {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
        onChange={(e) => {
          if (e.target.files) intakeFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors text-xs"
        >
          Cancel
        </button>
      </div>
    </div>
  );

  // ─── Render: ANALYZING ─────────────────────────────────────────────────────
  const renderAnalyzing = () => {
    const total = items.length > 0 ? items.length : analyzingCount;
    const pct = items.length > 0 ? Math.round((items.filter((i) => i.status !== 'analyzing').length / items.length) * 100) : 0;
    return (
      <div className="space-y-4 py-4">
        <div className="flex items-center gap-3">
          <Loader2 className="w-5 h-5 text-amber-400 animate-spin" />
          <div>
            <p className="text-sm font-semibold text-white">Analyzing your songs…</p>
            <p className="text-[11px] text-neutral-400">
              Reading tags, computing fingerprints, checking MusicBrainz, iTunes &amp; TMDB.
            </p>
          </div>
        </div>
        <div className="h-2 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${pct}%`, backgroundColor: accentColor }}
          />
        </div>
        <p className="text-[11px] font-mono text-neutral-500 text-right">
          {items.length > 0 ? `${items.filter((i) => i.status !== 'analyzing').length} / ${items.length}` : `${analyzingCount} analyzed`}
        </p>
        {notice && <p className="text-[11px] text-neutral-400">{notice}</p>}
      </div>
    );
  };

  // ─── Render: REVIEW ────────────────────────────────────────────────────────
  const renderReview = () => (
    <div className="space-y-3">
      {/* Summary chips */}
      <div className="flex flex-wrap gap-2">
        <Chip label="Ready" value={summaryCounts.identified} color="text-emerald-300" />
        <Chip label="Need review" value={summaryCounts.needsReview} color="text-amber-300" />
        <Chip label="Duplicates" value={summaryCounts.duplicates} color="text-violet-300" />
        <Chip label="Failed" value={summaryCounts.failed} color="text-rose-300" />
      </div>

      {error && (
        <div className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-300 flex items-center gap-2 text-xs">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Select all / deselect */}
      <div className="flex items-center justify-between">
        <p className="text-[11px] text-neutral-400">
          {items.length} song{items.length !== 1 ? 's' : ''} detected · {eligibleCount} selected for upload
        </p>
        <div className="flex items-center gap-2">
          <button type="button" onClick={selectAll} className="text-[11px] text-neutral-300 hover:text-white hover:bg-white/10 px-2 py-1 rounded-lg transition-colors">
            Select All
          </button>
          <button type="button" onClick={deselectAll} className="text-[11px] text-neutral-300 hover:text-white hover:bg-white/10 px-2 py-1 rounded-lg transition-colors">
            Deselect All
          </button>
        </div>
      </div>

      {/* Song rows */}
      <div className="space-y-1.5">
        {items.map((it) => (
          <div key={it.key} className="rounded-2xl bg-white/5 border border-white/10 overflow-hidden">
            <div className="flex items-center gap-3 p-2.5">
              {/* Select checkbox */}
              <input
                type="checkbox"
                checked={selectedKeys.has(it.key)}
                disabled={!isUploadable(it)}
                onChange={() => toggleSelect(it.key)}
                className="w-4 h-4 rounded accent-amber-400 flex-shrink-0"
                aria-label={`Select ${it.fileName}`}
              />

              {/* Artwork */}
              {it.artworkPreviewUrl ? (
                <img
                  src={it.artworkPreviewUrl}
                  alt=""
                  className="w-10 h-10 rounded-lg object-cover border border-white/10 bg-white/5 flex-shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center flex-shrink-0">
                  <ImageIcon className="w-4 h-4 text-neutral-600" />
                </div>
              )}

              {/* Info */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-bold text-white truncate">{it.draft?.title || it.fileName}</p>
                  {it.duplicate && it.duplicateChoice === 'skip' && (
                    <span className="text-[9px] font-mono text-violet-300 bg-violet-500/10 border border-violet-500/30 rounded-full px-1.5 py-0.5 flex-shrink-0">
                      already in library
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-neutral-400 truncate">
                  {it.draft?.movie || (it.draft?.languages?.length ? it.draft.languages.join(', ') : '') || 'Unknown'}
                  {it.draft?.year ? ` • ${it.draft.year}` : ''}
                </p>
                <p className="text-[9px] text-neutral-600 font-mono truncate">
                  {it.fileName} · {formatBytes(it.fileSize)}
                  {durationLabel(it.duration) ? ` · ${durationLabel(it.duration)}` : ''}
                </p>
              </div>

              {/* Status + actions */}
              <div className="flex items-center gap-1.5 flex-shrink-0">
                {it.status === 'uploading' && (
                  <div className="w-16 h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <div className="h-full bg-amber-400" style={{ width: `${it.progress}%` }} />
                  </div>
                )}
                <StatusBadge status={it.status} />
                <button
                  type="button"
                  onClick={() => setEditKey(editKey === it.key ? null : it.key)}
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-amber-300 hover:bg-white/10 transition-colors"
                  title="Edit metadata"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removeItem(it.key)}
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                  title="Remove from import"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Duplicate choices */}
            {it.duplicate && (
              <div className="px-3 pb-2.5 flex items-center gap-2 flex-wrap">
                <span className="text-[10px] text-neutral-500 font-mono">
                  Duplicate of “{it.duplicate.existingTitle}”{it.duplicate.existingMovie ? ` (${it.duplicate.existingMovie})` : ''} —{' '}
                  {it.duplicate.reason === 'hash' ? 'same file' : it.duplicate.reason === 'provider-id' ? 'same provider' : 'same title + movie'}
                </span>
                <div className="flex gap-1.5">
                  {(['skip', 'upload-as-new', 'replace'] as DuplicateChoice[]).map((choice) => (
                    <button
                      key={choice}
                      type="button"
                      onClick={() => setDuplicateChoice(it.key, choice)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors ${
                        it.duplicateChoice === choice
                          ? 'bg-amber-500/25 text-amber-300 border-amber-500/40'
                          : 'bg-white/5 text-neutral-400 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {choice === 'skip' ? 'Skip' : choice === 'replace' ? 'Replace' : 'Upload as New'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Metadata editor (optional) */}
            {editKey === it.key && (
              <div className="px-3 pb-3 border-t border-white/10 pt-3">
                <SongMetadataFields
                  value={(it.draft ?? {}) as Partial<Song>}
                  onChange={(next) => updateDraft(it.key, next)}
                />
              </div>
            )}

            {/* Failed detail */}
            {it.error && it.status === 'failed' && (
              <div className="px-3 pb-2.5 flex items-center gap-2 text-[10px] text-rose-300">
                <AlertCircle className="w-3 h-3 flex-shrink-0" />
                <span className="truncate">{it.error}</span>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Footer actions */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors text-xs"
        >
          Close
        </button>
        <button
          type="button"
          onClick={beginUpload}
          disabled={eligibleCount === 0}
          className="px-5 py-2.5 rounded-xl bg-white hover:bg-amber-100 text-neutral-950 font-bold text-xs transition-all disabled:opacity-50 flex items-center gap-1.5"
        >
          <Upload className="w-4 h-4" />
          Upload {eligibleCount} Song{eligibleCount !== 1 ? 's' : ''}
        </button>
      </div>
    </div>
  );

  // ─── Render: UPLOADING ─────────────────────────────────────────────────────
  const renderUploading = () => {
    const total = queueState?.totalCount ?? items.length;
    const done = queueState?.doneCount ?? items.filter((i) => i.status === 'uploaded' || i.status === 'failed').length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    const isPaused = Boolean(queueState?.paused);

    return (
      <div className="space-y-4 py-2">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-white">
            Uploading {done} / {total}
          </p>
          <p className="text-[11px] font-mono text-neutral-400">{pct}%</p>
        </div>
        <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full rounded-full transition-all duration-300" style={{ width: `${pct}%`, backgroundColor: accentColor }} />
        </div>

        {/* Per-song progress */}
        <div className="space-y-1.5 max-h-64 overflow-y-auto no-scrollbar pr-1">
          {items.map((it) => (
            <div key={it.key} className="flex items-center gap-2.5 p-2 rounded-xl bg-white/5 border border-white/10">
              <StatusBadge status={it.status} />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold text-white truncate">{it.draft?.title || it.fileName}</p>
                <div className="h-1.5 bg-white/10 rounded-full overflow-hidden mt-1">
                  <div
                    className="h-full rounded-full transition-all duration-200"
                    style={{ width: `${it.status === 'uploaded' ? 100 : it.status === 'failed' ? 100 : it.progress}%`, backgroundColor: it.status === 'failed' ? '#f43f5e' : accentColor }}
                  />
                </div>
              </div>
              <span className="text-[10px] font-mono text-neutral-400 flex-shrink-0">
                {it.status === 'uploaded' ? '100%' : it.status === 'failed' ? 'Failed' : `${it.progress}%`}
              </span>
            </div>
          ))}
        </div>

        {error && (
          <div className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-300 flex items-center gap-2 text-xs">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Controls */}
        <div className="flex items-center justify-center gap-2">
          {isPaused ? (
            <button
              type="button"
              onClick={() => queue?.resume()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-amber-100 text-neutral-950 text-xs font-bold transition-colors"
            >
              <Play className="w-4 h-4" /> Resume
            </button>
          ) : (
            <button
              type="button"
              onClick={() => queue?.pause()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-bold transition-colors"
            >
              <Pause className="w-4 h-4" /> Pause
            </button>
          )}
          <button
            type="button"
            onClick={() => queue?.cancel()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-bold transition-colors"
          >
            <Square className="w-4 h-4" /> Cancel
          </button>
        </div>

        <p className="text-[10px] font-mono text-neutral-600 text-center">
          {isSupabaseConfigured
            ? 'Audio → Supabase Storage · Artwork → Supabase Storage · Metadata → Firestore'
            : isFirebaseConfigured
            ? 'Firestore connected · Supabase not configured (audio stays local)'
            : 'Local browser mode (no backend)'}
        </p>
      </div>
    );
  };

  // ─── Render: SUMMARY ───────────────────────────────────────────────────────
  const renderSummary = () => {
    const s = summary ?? summaryCounts;
    const failed = s.failed;
    const needsReview = s.needsReview;
    return (
      <div className="space-y-4 py-2">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center bg-emerald-500/15 border border-emerald-500/30">
            <CheckCircle2 className="w-6 h-6 text-emerald-400" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">Import complete</h3>
            <p className="text-[11px] text-neutral-400">Your library has been updated automatically.</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <SummaryStat label="Uploaded" value={s.uploaded} color="text-emerald-300" />
          <SummaryStat label="Need review" value={needsReview} color="text-amber-300" />
          <SummaryStat label="Duplicates skipped" value={s.duplicates} color="text-violet-300" />
          <SummaryStat label="Failed" value={failed} color="text-rose-300" />
        </div>

        <div className="flex flex-col gap-2">
          {failed > 0 && (
            <button
              type="button"
              onClick={retryFailed}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 text-amber-300 text-xs font-bold transition-colors"
            >
              <RefreshCw className="w-4 h-4" /> Retry Failed ({failed})
            </button>
          )}
          {needsReview > 0 && (
            <button
              type="button"
              onClick={() => setPhase('review')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-bold transition-colors"
            >
              <AlertTriangle className="w-4 h-4" /> Review Unidentified ({needsReview})
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-amber-100 text-neutral-950 text-xs font-bold transition-colors"
          >
            <Music className="w-4 h-4" /> Done
          </button>
        </div>
      </div>
    );
  };

  const titles: Record<Phase, string> = {
    select: 'Import Your Music',
    analyzing: 'Analyzing…',
    review: 'Review & Upload',
    uploading: 'Uploading…',
    summary: 'Import Complete',
  };

  return (
    <div className="fixed inset-0 z-[58] flex items-center justify-center p-3 sm:p-6 md:p-10">
      <div className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity" onClick={onClose} aria-hidden="true" />

      <div className="relative z-10 w-full max-w-3xl bg-neutral-900 border border-white/15 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[88vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl" style={{ backgroundColor: `${accentColor}33` }}>
              <FileUp className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">{titles[phase]}</h3>
              <p className="text-[10px] font-mono text-neutral-500">
                {isFirebaseConfigured || isSupabaseConfigured
                  ? isSupabaseConfigured
                    ? 'Firestore + Supabase Storage connected'
                    : 'Firestore connected (Supabase not configured)'
                  : 'Local browser mode'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {phase === 'review' && items.length > 0 && (
              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-neutral-400 font-mono">
                <ChevronDown className="w-3 h-3" />
                {eligibleCount} selected
              </span>
            )}
            <button onClick={onClose} aria-label="Close import" className="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-4 sm:p-5">
          {phase === 'select' && renderSelect()}
          {phase === 'analyzing' && renderAnalyzing()}
          {phase === 'review' && renderReview()}
          {phase === 'uploading' && renderUploading()}
          {phase === 'summary' && renderSummary()}
        </div>

        {/* Footer hint */}
        {phase !== 'uploading' && (
          <div className="px-5 py-2.5 border-t border-white/10 text-center">
            <p className="text-[10px] font-mono text-neutral-600 flex items-center justify-center gap-1">
              <Sparkles className="w-3 h-3" />
              Bulk import reuses the same automatic identification &amp; storage pipeline as single-song uploads.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function Chip({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-medium bg-white/5 border border-white/10 text-neutral-300">
      <span className={`font-bold ${color}`}>{value}</span>
      <span className="text-neutral-500">{label}</span>
    </span>
  );
}

function SummaryStat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
      <p className={`text-lg font-black ${color}`}>{value}</p>
      <p className="text-[10px] text-neutral-400 font-mono">{label}</p>
    </div>
  );
}