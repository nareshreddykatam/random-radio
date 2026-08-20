import {
  collection,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
  where,
  serverTimestamp,
  onSnapshot,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from './firebase';
import { ensureSignedIn, ensureAuthReady } from './auth';
import { Song } from '@/types/music';
import { sanitizeForFirestore } from './sanitize';

const SONGS_COLLECTION = 'songs';

/**
 * Validate the fields Firestore documents must always have. Throws with a clear
 * message instead of letting an invalid document reach the Firestore SDK.
 */
export function validateSongForFirestore(data: any, requireId: boolean): void {
  if (!data || typeof data !== 'object') {
    throw new Error('Cannot save song: data must be an object.');
  }
  if (requireId && (typeof data.id !== 'string' || data.id.trim() === '')) {
    throw new Error('Cannot save song: id is required.');
  }
  if (typeof data.title !== 'string' || data.title.trim() === '') {
    throw new Error('Cannot save song: title is required.');
  }
  if (typeof data.audioUrl !== 'string' || data.audioUrl.trim() === '') {
    throw new Error('Cannot save song: audioUrl is required.');
  }
}

// ─── Map Firestore doc to Song ────────────────────────────────────────────────

function docToSong(id: string, data: Record<string, any>): Song {
  return {
    id,
    title: data.title ?? 'Untitled',
    movie: data.movie ?? undefined,
    language: data.language ?? undefined,
    languages: Array.isArray(data.languages) ? data.languages : (data.language ? [data.language] : undefined),
    musicDirectors: Array.isArray(data.musicDirectors) ? data.musicDirectors : undefined,
    heroes: Array.isArray(data.heroes) ? data.heroes : undefined,
    heroines: Array.isArray(data.heroines) ? data.heroines : undefined,
    singers: Array.isArray(data.singers) ? data.singers : undefined,
    lyricists: Array.isArray(data.lyricists) ? data.lyricists : undefined,
    album: data.album ?? undefined,
    year: typeof data.year === 'number' ? data.year : undefined,
    genre: data.genre ?? undefined,
    audioUrl: data.audioUrl ?? '',
    artworkUrl: data.artworkUrl ?? undefined,
    duration: typeof data.duration === 'number' ? data.duration : undefined,
    colorAccent: data.colorAccent ?? undefined,
    isCustom: data.isCustom ?? false,
    fileHash: data.fileHash ?? undefined,
    providerId: data.providerId ?? undefined,
    createdAt: data.createdAt?.toDate?.()?.toISOString() ?? undefined,
    updatedAt: data.updatedAt?.toDate?.()?.toISOString() ?? undefined,
  };
}

// ─── Fetch all songs ──────────────────────────────────────────────────────────

export async function fetchSongsFromFirestore(): Promise<Song[]> {
  if (!isFirebaseConfigured || !db) return [];
  try {
    await ensureAuthReady();
    const q = query(collection(db, SONGS_COLLECTION), orderBy('title', 'asc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToSong(d.id, d.data() as Record<string, any>));
  } catch (err) {
    console.error('Firestore fetchSongs error:', err);
    return [];
  }
}

// ─── Add song ─────────────────────────────────────────────────────────────────

export async function addSongToFirestore(song: Omit<Song, 'id'>): Promise<string | null> {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not configured');
  validateSongForFirestore(song, false);
  await ensureSignedIn();
  const payload = sanitizeForFirestore({
    ...song,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }) as Record<string, any>;
  const docRef = await addDoc(collection(db, SONGS_COLLECTION), payload);
  return docRef.id;
}

// ─── Upsert song with an explicit id (used by upload flow for storage path parity) ──

export async function upsertSongToFirestore(id: string, song: Omit<Song, 'id'>): Promise<string> {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not configured');
  validateSongForFirestore({ ...song, id }, true);
  await ensureSignedIn();
  const payload = sanitizeForFirestore({
    ...song,
    createdAt: song.createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  }) as Record<string, any>;
  await setDoc(doc(db, SONGS_COLLECTION, id), payload, { merge: true });
  return id;
}

// ─── Update song metadata ─────────────────────────────────────────────────────

export async function updateSongInFirestore(id: string, partial: Partial<Omit<Song, 'id'>>): Promise<void> {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not configured');
  if (!id || typeof id !== 'string' || id.trim() === '') {
    throw new Error('Cannot update song: id is required.');
  }
  await ensureSignedIn();
  const payload = sanitizeForFirestore({
    ...partial,
    updatedAt: serverTimestamp(),
  }) as Record<string, any>;
  await updateDoc(doc(db, SONGS_COLLECTION, id), payload);
}

// ─── Delete song ──────────────────────────────────────────────────────────────

export async function deleteSongFromFirestore(id: string): Promise<void> {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not configured');
  await ensureSignedIn();
  await deleteDoc(doc(db, SONGS_COLLECTION, id));
}

// ─── Duplicate check by file hash ─────────────────────────────────────────────

export async function getSongByHash(fileHash: string): Promise<Song | null> {
  if (!isFirebaseConfigured || !db) return null;
  try {
    await ensureAuthReady();
    const q = query(collection(db, SONGS_COLLECTION), where('fileHash', '==', fileHash));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    return docToSong(d.id, d.data() as Record<string, any>);
  } catch {
    return null;
  }
}

// ─── Duplicate check by title + movie ─────────────────────────────────────────

export async function findDuplicateInFirestore(title: string, movie?: string): Promise<Song | null> {
  if (!isFirebaseConfigured || !db) return null;
  try {
    await ensureAuthReady();
    const t = title.toLowerCase().trim();
    const q = query(collection(db, SONGS_COLLECTION));
    const snap = await getDocs(q);
    const match = snap.docs
      .map((d) => docToSong(d.id, d.data() as Record<string, any>))
      .find((s) => {
        const sameTitle = s.title.toLowerCase().trim() === t;
        if (!movie) return sameTitle;
        return sameTitle && (s.movie ?? '').toLowerCase().trim() === movie.toLowerCase().trim();
      });
    return match ?? null;
  } catch {
    return null;
  }
}

// ─── Realtime subscription ─────────────────────────────────────────────────────

export type CatalogStatus = 'loading' | 'ready' | 'error';

/**
 * Streams the Firestore `songs` collection. Waits for anonymous auth to
 * complete before opening the listener so reads run as an authenticated user.
 * `onStatus` reports whether the stream is live ('ready') or failed ('error').
 */
export function subscribeSongsFromFirestore(
  onSongs: (songs: Song[]) => void,
  onStatus?: (status: CatalogStatus) => void
): () => void {
  if (!isFirebaseConfigured || !db) {
    onSongs([]);
    onStatus?.('error');
    return () => {};
  }

  const firestore = db;
  onStatus?.('loading');

  let cancelled = false;
  let unsub: (() => void) | null = null;

  void ensureAuthReady().then(() => {
    if (cancelled) return;
    try {
      const q = query(collection(firestore, SONGS_COLLECTION), orderBy('title', 'asc'));
      unsub = onSnapshot(
        q,
        (snap) => {
          onStatus?.('ready');
          onSongs(snap.docs.map((d) => docToSong(d.id, d.data() as Record<string, any>)));
        },
        (err) => {
          console.error('Firestore songs listener error:', err);
          onStatus?.('error');
          onSongs([]);
        }
      );
    } catch (err) {
      console.error('Firestore subscription setup failed:', err);
      onStatus?.('error');
      onSongs([]);
    }
  });

  return () => {
    cancelled = true;
    if (unsub) unsub();
  };
}
