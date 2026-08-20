// Pure Lo-Fi domain logic — no Firebase/Supabase/browser imports, so it loads
// in the Node test runner.
import type { LoFiSong, Song } from '@/types/music';

export const LOFI_COLLECTION = 'lofiSongs';
export const LOFI_BUCKET = 'lofi-music';
export const LOFI_VERSION = 'lofi' as const;

export type LofiJobStatus =
  | 'queued'
  | 'fetching-source'
  | 'converting'
  | 'uploading'
  | 'saving'
  | 'done'
  | 'failed';

export interface LofiJob {
  key: string;            // source song id (or file key)
  sourceSongId: string;
  status: LofiJobStatus;
  progress: number;       // 0–100
  lofiSongId?: string;
  error?: string;
  retryCount: number;
}

/** Storage-path-safe id. */
export function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_.-]/g, '_');
}

/** Deterministic Lo-Fi song id derived from the source song id. One per source. */
export function buildLoFiSongId(sourceSongId: string): string {
  return `lofi-${sourceSongId}`;
}

/** Object path inside the `lofi-music` bucket. */
export function getLoFiObjectPath(lofiSongId: string, ext = 'mp3'): string {
  return `${sanitizeId(lofiSongId)}/lofi.${ext}`;
}

/** Download filename, e.g. "Hukum - LoFi.mp3". */
export function buildLoFiFileName(title: string): string {
  const clean = (title || 'Untitled').trim().replace(/[\\/:*?"<>|]/g, '');
  return `${clean || 'Lo-Fi'} - LoFi.mp3`;
}

/** Maps a normal Song onto a Lo-Fi Firestore document (defined fields only). */
export function buildLoFiDoc(
  source: Song,
  lofiSongId: string,
  lofiAudioUrl: string,
  now = new Date().toISOString()
): LoFiSong {
  const doc: LoFiSong = {
    id: lofiSongId,
    title: source.title || 'Untitled',
    originalTitle: source.title || 'Untitled',
    version: LOFI_VERSION,
    sourceSongId: source.id,
    audioUrl: lofiAudioUrl,
    lofiAudioUrl,
    isCustom: true,
    createdAt: now,
    updatedAt: now,
  };

  if (source.movie) doc.movie = source.movie;
  if (source.language) doc.language = source.language;
  if (source.languages?.length) doc.languages = [...source.languages];
  if (source.musicDirectors?.length) doc.musicDirectors = [...source.musicDirectors];
  if (source.singers?.length) doc.singers = [...source.singers];
  if (source.heroes?.length) doc.heroes = [...source.heroes];
  if (source.heroines?.length) doc.heroines = [...source.heroines];
  if (source.lyricists?.length) doc.lyricists = [...source.lyricists];
  if (source.album) doc.album = source.album;
  if (typeof source.year === 'number') doc.year = source.year;
  if (source.genre) doc.genre = source.genre;
  if (source.artworkUrl) doc.artworkUrl = source.artworkUrl;
  if (typeof source.duration === 'number') doc.duration = source.duration;
  if (source.colorAccent) doc.colorAccent = source.colorAccent;

  return doc;
}

/**
 * Validates a Lo-Fi document before it reaches Firestore. Required fields:
 * id, title, lofiAudioUrl, sourceSongId. Throws with a clear message.
 */
export function validateLoFiDoc(doc: any): void {
  if (!doc || typeof doc !== 'object') throw new Error('Cannot save Lo-Fi: data must be an object.');
  if (typeof doc.id !== 'string' || doc.id.trim() === '') throw new Error('Cannot save Lo-Fi: id is required.');
  if (typeof doc.title !== 'string' || doc.title.trim() === '') throw new Error('Cannot save Lo-Fi: title is required.');
  if (typeof doc.lofiAudioUrl !== 'string' || doc.lofiAudioUrl.trim() === '') {
    throw new Error('Cannot save Lo-Fi: lofiAudioUrl is required.');
  }
  if (typeof doc.sourceSongId !== 'string' || doc.sourceSongId.trim() === '') {
    throw new Error('Cannot save Lo-Fi: sourceSongId is required.');
  }
}

/** Type guard + playable mapping (the player only knows `audioUrl`). */
export function toPlayableSong(lofi: LoFiSong): Song {
  return { ...lofi, audioUrl: lofi.lofiAudioUrl || lofi.audioUrl };
}

/** Finds the Lo-Fi version for a source song, if one already exists. */
export function findLoFiBySourceId(lofiSongs: LoFiSong[], sourceSongId: string): LoFiSong | null {
  return lofiSongs.find((l) => l.sourceSongId === sourceSongId) ?? null;
}

export function lofiExistsForSource(lofiSongs: LoFiSong[], sourceSongId: string): boolean {
  return findLoFiBySourceId(lofiSongs, sourceSongId) !== null;
}

/**
 * Guarantees the two catalogs never mix: returns the normal-only and lo-fi-only
 * subsets. A song is Lo-Fi iff version === 'lofi' (checked by id set overlap too).
 */
export function separateCatalogs(normalSongs: Song[], lofiSongs: LoFiSong[]): {
  normalOnly: Song[];
  lofiOnly: LoFiSong[];
} {
  const lofiIds = new Set(lofiSongs.map((l) => l.id));
  const normalOnly = normalSongs.filter((s) => !lofiIds.has(s.id));
  const lofiOnly = lofiSongs.filter((l) => l.version === 'lofi' && !normalSongs.some((n) => n.id === l.id));
  return { normalOnly, lofiOnly };
}

/** Sorts newest first by createdAt (fallback to id). */
export function sortLoFiByRecent(lofiSongs: LoFiSong[]): LoFiSong[] {
  return [...lofiSongs].sort((a, b) => {
    const at = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const bt = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (at !== bt) return bt - at;
    return b.id.localeCompare(a.id);
  });
}

// ─── Conversion job state (pure, testable) ───────────────────────────────────

export function createLofiJob(sourceSongId: string, key = sourceSongId): LofiJob {
  return {
    key,
    sourceSongId,
    status: 'queued',
    progress: 0,
    retryCount: 0,
    lofiSongId: buildLoFiSongId(sourceSongId),
  };
}

export function updateLofiJob(
  job: LofiJob,
  patch: Partial<Pick<LofiJob, 'status' | 'progress' | 'error' | 'lofiSongId' | 'retryCount'>>
): LofiJob {
  return { ...job, ...patch };
}

export function failLofiJob(job: LofiJob, error: string): LofiJob {
  return { ...job, status: 'failed', error, progress: job.progress };
}

export function retryLofiJob(job: LofiJob): LofiJob {
  return { ...job, status: 'queued', error: undefined, progress: 0, retryCount: job.retryCount + 1 };
}

/** Whether a failure is likely transient (network-ish) and worth auto-retrying. */
export function isTransientLofiError(message: string): boolean {
  return /network|timeout|timed\s*out|abort|connection|fetch|quota|worker|wasm/i.test(message);
}

export const LOFI_RETRYABLE_STATUSES: readonly LofiJobStatus[] = [
  'queued',
  'fetching-source',
  'converting',
  'uploading',
  'saving',
  'failed',
] as const;

export function isLofiJobDone(job: LofiJob): boolean {
  return job.status === 'done';
}

export function isLofiJobActive(job: LofiJob): boolean {
  return (
    job.status === 'queued' ||
    job.status === 'fetching-source' ||
    job.status === 'converting' ||
    job.status === 'uploading' ||
    job.status === 'saving'
  );
}