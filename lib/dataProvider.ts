import { Song } from '@/types/music';
import { DEV_SAMPLE_SONGS } from '@/data/mockSongs';
import {
  fetchSongsFromFirestore,
  addSongToFirestore,
  deleteSongFromFirestore,
  updateSongInFirestore,
  subscribeSongsFromFirestore,
} from './firestore';
import { sanitizeForFirestore } from './sanitize';
import { CatalogStatus } from './firestore';
import { isFirebaseConfigured } from './firebase';

const LOCAL_SONGS_KEY = 'indian_radio_custom_songs';
const LOCAL_DELETED_KEY = 'indian_radio_deleted_ids';

export function isDevelopment(): boolean {
  return process.env.NODE_ENV === 'development';
}

// Demo samples are fully isolated from the production catalog. They only load
// when explicitly enabled AND in development AND the real catalog is empty.
const DEMO_SAMPLES_ENABLED = process.env.NEXT_PUBLIC_ENABLE_DEMO_SONGS === 'true';

function readLocalSongs(): Song[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_SONGS_KEY);
    return raw ? (JSON.parse(raw) as Song[]) : [];
  } catch (e) {
    console.error('Failed to parse local songs:', e);
    return [];
  }
}

function readDeletedIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_DELETED_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch (e) {
    return [];
  }
}

/**
 * Merge the source of truth (Firestore) with local custom songs and
 * development fallback samples, then deduplicate by id.
 */
export function mergeSongs(firestoreSongs: Song[]): Song[] {
  let songs: Song[] = [...firestoreSongs];

  // Development fallback: ONLY when demo samples are explicitly enabled
  // (NEXT_PUBLIC_ENABLE_DEMO_SONGS=true), Firebase is not the source, and the
  // real catalog has no data. Never shown in production.
  if (songs.length === 0 && isDevelopment() && DEMO_SAMPLES_ENABLED) {
    songs = [...DEV_SAMPLE_SONGS];
  }

  // Local custom songs (added without Firebase / offline uploads)
  songs = [...readLocalSongs(), ...songs];

  // Remove soft-deleted IDs
  const deletedIds = readDeletedIds();
  if (deletedIds.length > 0) {
    songs = songs.filter((s) => !deletedIds.includes(s.id));
  }

  // Deduplicate by ID
  const seen = new Set<string>();
  return songs.filter((s) => {
    if (!s || !s.id || seen.has(s.id)) return false;
    seen.add(s.id);
    return true;
  });
}

// ─── Read all songs (one-shot) ────────────────────────────────────────────────

export async function getAllSongs(): Promise<Song[]> {
  let firestoreSongs: Song[] = [];

  if (isFirebaseConfigured) {
    try {
      firestoreSongs = await fetchSongsFromFirestore();
    } catch (e) {
      console.warn('Firestore unavailable, using local only:', e);
    }
  }

  return mergeSongs(firestoreSongs);
}

/**
 * Realtime catalog subscription.
 *
 * - With Firebase configured: streams Firestore `songs` collection and re-emits
 *   whenever a song is added/changed/deleted (no page reload needed). The
 *   stream opens only after anonymous auth completes so reads are authenticated.
 * - Without Firebase: loads local/mock songs once and reacts to localStorage
 *   changes from this or other tabs.
 *
 * `onStatus` reports 'loading' | 'ready' | 'error' so the UI can handle the
 * catalog load state cleanly instead of surfacing a raw Firebase error.
 */
export function subscribeSongs(
  onSongs: (songs: Song[]) => void,
  onStatus?: (status: CatalogStatus) => void
): () => void {
  let unsubFirestore: (() => void) | null = null;
  let emitLatest = () => {};
  let cancelled = false;

  const emit = (firestoreSongs: Song[]) => {
    emitLatest = () => onSongs(mergeSongs(firestoreSongs));
    onSongs(mergeSongs(firestoreSongs));
  };

  onStatus?.('loading');

  if (isFirebaseConfigured) {
    unsubFirestore = subscribeSongsFromFirestore((fsSongs) => emit(fsSongs), (status) => {
      if (cancelled) return;
      onStatus?.(status);
    });
  } else {
    emit([]);
    onStatus?.('ready');
  }

  // Re-emit when local custom songs change (e.g. offline uploads, another tab).
  const onStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_SONGS_KEY || e.key === LOCAL_DELETED_KEY) {
      emitLatest();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }

  return () => {
    cancelled = true;
    if (unsubFirestore) unsubFirestore();
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

// ─── Add song (Firestore first, localStorage fallback) ───────────────────────

export async function saveCustomSong(song: Song): Promise<Song> {
  if (isFirebaseConfigured) {
    try {
      const { id, ...rest } = song;
      const firestoreId = await addSongToFirestore(rest);
      if (firestoreId) {
        return { ...song, id: firestoreId };
      }
    } catch (e) {
      console.warn('Firestore save failed, saving locally:', e);
    }
  }

  saveLocalCustomSong(song);
  return song;
}

// ─── Save to localStorage only (kept for compatibility) ──────────────────────

export function saveLocalCustomSong(song: Song): Song {
  if (typeof window !== 'undefined') {
    try {
      const clean = sanitizeForFirestore(song) ?? song;
      const list = readLocalSongs();
      const filtered = list.filter((s) => s.id !== song.id);
      filtered.unshift(clean);
      localStorage.setItem(LOCAL_SONGS_KEY, JSON.stringify(filtered));
      window.dispatchEvent(new StorageEvent('storage', { key: LOCAL_SONGS_KEY }));
    } catch (e) {
      console.error('localStorage save failed:', e);
    }
  }
  return song;
}

// ─── Update song metadata ─────────────────────────────────────────────────────

export async function updateSong(id: string, partial: Partial<Song>): Promise<void> {
  if (isFirebaseConfigured) {
    try {
      await updateSongInFirestore(id, partial);
      return;
    } catch (e) {
      console.warn('Firestore update failed, updating locally:', e);
    }
  }

  if (typeof window !== 'undefined') {
    try {
      const list = readLocalSongs();
      const idx = list.findIndex((s) => s.id === id);
      if (idx !== -1) {
        const merged = sanitizeForFirestore({
          ...list[idx],
          ...partial,
          updatedAt: new Date().toISOString(),
        }) ?? { ...list[idx], ...partial, updatedAt: new Date().toISOString() };
        list[idx] = merged;
        localStorage.setItem(LOCAL_SONGS_KEY, JSON.stringify(list));
      }
    } catch (e) {}
  }
}

// ─── Delete song ──────────────────────────────────────────────────────────────

export async function deleteSong(id: string): Promise<void> {
  if (isFirebaseConfigured) {
    try {
      await deleteSongFromFirestore(id);
    } catch (e) {
      console.warn('Firestore delete failed:', e);
    }
  }

  if (typeof window !== 'undefined') {
    try {
      const list = readLocalSongs();
      localStorage.setItem(LOCAL_SONGS_KEY, JSON.stringify(list.filter((s) => s.id !== id)));

      const delIds = readDeletedIds();
      if (!delIds.includes(id)) {
        delIds.push(id);
        localStorage.setItem(LOCAL_DELETED_KEY, JSON.stringify(delIds));
      }
    } catch (e) {}
  }
}

// ─── Duplicate check by file hash ─────────────────────────────────────────────

export async function findDuplicateByHash(fileHash: string): Promise<Song | null> {
  const local = readLocalSongs().find((s) => s.fileHash === fileHash);
  if (local) return local;

  if (isFirebaseConfigured) {
    try {
      const { getSongByHash } = await import('./firestore');
      return await getSongByHash(fileHash);
    } catch (e) {}
  }

  return null;
}

// ─── Find duplicates by title + movie ────────────────────────────────────────

export function findDuplicateByTitleMovie(songs: Song[], title: string, movie?: string): Song | null {
  const t = title.toLowerCase().trim();
  const m = (movie ?? '').toLowerCase().trim();
  return songs.find((s) => {
    const sameTitle = s.title.toLowerCase().trim() === t;
    if (!m) return sameTitle;
    return sameTitle && (s.movie ?? '').toLowerCase().trim() === m;
  }) ?? null;
}
