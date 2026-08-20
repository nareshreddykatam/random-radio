// Controlled-concurrency upload queue for bulk imports.
// Browser-agnostic: storage/Firestore side effects are injected via `deps` so
// the queue (concurrency, pause/cancel, retry, partial failures) is testable
// in Node with fake deps.
import {
  BULK_IMPORT_DEFAULTS,
  type BulkImportSettings,
  type ImportItem,
  type SongPayload,
} from './types.ts';
import { buildSongPayload, buildSongIdPure } from './mapping.ts';

export interface UploadDeps {
  uploadAudio: (file: File, songId: string, onProgress: (p: number) => void) => Promise<string>;
  uploadArtwork: (file: File, songId: string, onProgress: (p: number) => void) => Promise<string>;
  /** Turns the provider artwork candidate into an uploadable File (null = none). */
  resolveArtworkFile: (serverArtwork: ImportItem['serverArtwork'], songId: string) => Promise<File | null>;
  /** Persists a song document (idempotent upsert by id). */
  saveSong: (payload: SongPayload) => Promise<void>;
  /** Replaces the audio of an existing song record (duplicate "Replace" choice). */
  replaceSong: (songId: string, payload: SongPayload) => Promise<void>;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const TRANSIENT_RE = /network|timeout|abort|connection|fetch|quota/i;

function isTransientError(message: string): boolean {
  return TRANSIENT_RE.test(message);
}

/**
 * Uploads one item:
 *   1. generate/confirm songId
 *   2. upload audio → music/<songId>/audio.<ext>
 *   3. upload artwork (when available) → artwork/<songId>/cover.<ext>
 *   4. build payload + persist Firestore document (or local fallback)
 *   5. mark uploaded
 *
 * Retains the audio URL on the item if the document write fails so a retry can
 * skip the (expensive) re-upload and only retry the idempotent write.
 */
export async function uploadItemCore(
  deps: UploadDeps,
  item: ImportItem,
  settings: BulkImportSettings = BULK_IMPORT_DEFAULTS,
  onProgress?: (p: number) => void
): Promise<ImportItem> {
  const draft = item.draft ?? {};
  const title = (draft.title ?? '').trim();

  // Duplicates default to SKIP (never create hundreds of duplicate records).
  const choice = item.duplicate ? (item.duplicateChoice ?? settings.duplicateDefault) : undefined;
  if (item.duplicate && (!choice || choice === 'skip')) {
    return { ...item, status: 'duplicate', progress: 0, error: undefined };
  }

  if (!title) {
    return { ...item, status: 'failed', error: 'Title is required to upload.', progress: 0 };
  }

  const songId =
    item.duplicate && choice === 'replace' && item.duplicate
      ? item.duplicate.existingSongId
      : item.uploadedSongId ?? buildSongIdPure({ title, movie: draft.movie });

  let audioUrl = item.uploadedAudioUrl;
  let artworkUrl = item.uploadedArtworkUrl;
  let partial: Partial<ImportItem> = {};

  try {
    if (!audioUrl) {
      audioUrl = await deps.uploadAudio(item.file, songId!, (p) => onProgress?.(Math.round(p * 0.75)));
      partial.uploadedAudioUrl = audioUrl;
    }
    onProgress?.(78);

    if (!artworkUrl) {
      // Embedded picture wins; otherwise resolve provider artwork.
      let art: File | null = item.artworkFile ?? null;
      if (!art) {
        try {
          art = await deps.resolveArtworkFile(item.serverArtwork, songId!);
        } catch (e) {
          art = null;
        }
      }
      if (art) {
        try {
          artworkUrl = await deps.uploadArtwork(art, songId!, (p) =>
            onProgress?.(78 + Math.round(p * 0.17))
          );
          partial.uploadedArtworkUrl = artworkUrl;
        } catch (e) {
          // Artwork is optional — never fail the whole song because of it.
          console.warn('Artwork upload failed, continuing without it:', e);
        }
      }
    }
    onProgress?.(96);

    const payload = buildSongPayload({ ...item, uploadedSongId: songId, uploadedAudioUrl: audioUrl, uploadedArtworkUrl: artworkUrl }, { audioUrl, artworkUrl });
    if (item.duplicate && choice === 'replace') {
      await deps.replaceSong(songId!, payload);
    } else {
      await deps.saveSong(payload);
    }

    onProgress?.(100);
    return {
      ...item,
      status: 'uploaded',
      uploadedSongId: songId,
      uploadedAudioUrl: audioUrl,
      uploadedArtworkUrl: artworkUrl,
      progress: 100,
      error: undefined,
      retryCount: 0,
    };
  } catch (e) {
    const message = (e as Error)?.message || 'Upload failed.';
    return {
      ...item,
      ...partial,
      status: 'failed',
      error: message,
      retryCount: item.retryCount + 1,
      progress: partial.uploadedAudioUrl ? 80 : item.progress,
    };
  }
}

export interface UploadQueueState {
  running: boolean;
  paused: boolean;
  cancelled: boolean;
  completed: boolean;
  doneCount: number;
  totalCount: number;
}

export interface UploadQueueHandle {
  start: () => void;
  pause: () => void;
  resume: () => void;
  cancel: () => void;
  retry: (key: string) => void;
  subscribe: (cb: (items: ImportItem[], state: UploadQueueState) => void) => () => void;
  getItems: () => ImportItem[];
}

/**
 * Creates an upload queue over a batch of items. Items with status
 * `ready`/`needs-review`/`pending`/`failed` (for retry) and duplicates with a
 * non-skip choice are eligible. Controlled concurrency (default 3), pause stops
 * starting new uploads (in-flight finish), cancel stops pending work, and
 * transient failures are auto-retried up to `autoRetryCount`.
 */
export function createUploadQueue(
  initialItems: ImportItem[],
  deps: UploadDeps,
  settings: BulkImportSettings = BULK_IMPORT_DEFAULTS
): UploadQueueHandle {
  let items: ImportItem[] = initialItems.map((it) => ({ ...it }));
  let listeners: Array<(items: ImportItem[], state: UploadQueueState) => void> = [];
  let running = false;
  let paused = false;
  let cancelled = false;
  let completed = false;

  const doneCount = () => items.filter((i) => i.status === 'uploaded' || i.status === 'failed' || i.status === 'duplicate').length;

  const state = (): UploadQueueState => ({
    running,
    paused,
    cancelled,
    completed,
    doneCount: doneCount(),
    totalCount: items.length,
  });

  const emit = () => {
    const snap = [...items];
    const s = state();
    for (const cb of listeners) cb(snap, s);
  };

  const eligible = (it: ImportItem) => {
    if (cancelled) return false;
    if (it.status === 'uploaded' || it.status === 'duplicate') return false;
    if (it.status === 'uploading' || it.status === 'pending' || it.status === 'ready' || it.status === 'needs-review' || it.status === 'failed') return true;
    return false;
  };

  const setItem = (key: string, patch: Partial<ImportItem>) => {
    const idx = items.findIndex((i) => i.key === key);
    if (idx === -1) return;
    items[idx] = { ...items[idx], ...patch };
    emit();
  };

  const run = async () => {
    if (running) return;
    running = true;
    completed = false;
    cancelled = false;
    paused = false;

    // Convert eligible items (ready / needs-review / failed-for-retry) into
    // pending so the worker pool picks them up.
    items = items.map((it) => {
      if (it.status === 'ready' || it.status === 'needs-review' || it.status === 'failed') {
        return { ...it, status: 'pending' as const, progress: 0 };
      }
      return it;
    });
    emit();

    const pending = items.filter((it) => it.status === 'pending').map((it) => it.key);
    const workers = Array.from({ length: Math.min(settings.uploadConcurrency, pending.length) }, async () => {
      while (!cancelled) {
        while (paused && !cancelled) {
          await sleep(120);
        }
        if (cancelled) break;

        const idx = items.findIndex((it) => it.status === 'pending');
        if (idx === -1) break;
        const item = items[idx];

        setItem(item.key, { status: 'uploading', progress: 0, error: undefined });

        // Auto-retry transient failures up to autoRetryCount extra attempts.
        let result: ImportItem = item;
        const maxAttempts = 1 + settings.autoRetryCount;
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
          result = await uploadItemCore(
            deps,
            { ...items[items.findIndex((i) => i.key === item.key)] },
            settings,
            (p) => setItem(item.key, { progress: p })
          );
          if (result.status !== 'failed' || !isTransientError(result.error ?? '')) break;
          if (attempt < maxAttempts - 1) {
            setItem(item.key, { status: 'uploading', progress: 90, error: undefined });
            await sleep(800 * (attempt + 1));
          }
        }
        setItem(item.key, result);
      }
    });

    await Promise.all(workers);

    if (cancelled) {
      // Return unfinished items to a retryable state.
      for (const it of items) {
        if (it.status === 'pending' || it.status === 'uploading') {
          it.status = 'ready';
          it.progress = 0;
          it.error = 'Cancelled.';
        }
      }
    }

    running = false;
    completed = true;
    emit();
  };

  return {
    start() {
      run();
    },
    pause() {
      paused = true;
      emit();
    },
    resume() {
      paused = false;
      emit();
    },
    cancel() {
      cancelled = true;
      paused = false;
    },
    retry(key: string) {
      const idx = items.findIndex((i) => i.key === key);
      if (idx === -1) return;
      items[idx] = { ...items[idx], status: 'pending', error: undefined, progress: 0 };
      emit();
      if (!running) run();
    },
    subscribe(cb) {
      listeners.push(cb);
      cb([...items], state());
      return () => {
        listeners = listeners.filter((l) => l !== cb);
      };
    },
    getItems() {
      return [...items];
    },
  };
}
