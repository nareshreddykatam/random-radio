// Lo-Fi Firestore access. Separate `lofiSongs` collection — normal songs and
// Lo-Fi versions are never mixed at the data layer.
import { collection, query, orderBy, getDocs, setDoc, deleteDoc, doc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '@/lib/firebase';
import { ensureSignedIn, ensureAuthReady } from '@/lib/auth';
import type { LoFiSong } from '@/types/music';
import { sanitizeForFirestore } from '@/lib/sanitize';
import { LOFI_COLLECTION, validateLoFiDoc } from './lofiCore.ts';

export type LofiCatalogStatus = 'loading' | 'ready' | 'error';

/** Maps a Firestore document into a playable Lo-Fi song (audioUrl ← lofiAudioUrl). */
export function docToLoFiSong(id: string, data: Record<string, any>): LoFiSong {
  return {
    id,
    title: data.title ?? 'Untitled',
    movie: data.movie ?? undefined,
    language: data.language ?? undefined,
    languages: Array.isArray(data.languages) ? data.languages : undefined,
    musicDirectors: Array.isArray(data.musicDirectors) ? data.musicDirectors : undefined,
    heroes: Array.isArray(data.heroes) ? data.heroes : undefined,
    heroines: Array.isArray(data.heroines) ? data.heroines : undefined,
    singers: Array.isArray(data.singers) ? data.singers : undefined,
    lyricists: Array.isArray(data.lyricists) ? data.lyricists : undefined,
    album: data.album ?? undefined,
    year: typeof data.year === 'number' ? data.year : undefined,
    genre: data.genre ?? undefined,
    audioUrl: data.lofiAudioUrl ?? data.audioUrl ?? '',
    lofiAudioUrl: data.lofiAudioUrl ?? '',
    artworkUrl: data.artworkUrl ?? undefined,
    duration: typeof data.duration === 'number' ? data.duration : undefined,
    colorAccent: data.colorAccent ?? undefined,
    isCustom: data.isCustom ?? true,
    version: 'lofi',
    sourceSongId: data.sourceSongId ?? '',
    originalTitle: data.originalTitle ?? data.title ?? 'Untitled',
    createdAt: data.createdAt?.toDate?.()?.toISOString() ?? undefined,
    updatedAt: data.updatedAt?.toDate?.()?.toISOString() ?? undefined,
  };
}

export async function fetchLoFiSongsFromFirestore(): Promise<LoFiSong[]> {
  if (!isFirebaseConfigured || !db) return [];
  try {
    await ensureAuthReady();
    const q = query(collection(db, LOFI_COLLECTION), orderBy('title', 'asc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToLoFiSong(d.id, d.data() as Record<string, any>));
  } catch (err) {
    console.error('Firestore fetchLoFiSongs error:', err);
    return [];
  }
}

/** Upserts a Lo-Fi song with its deterministic id (lofi-<sourceSongId>). */
export async function upsertLoFiSongToFirestore(song: LoFiSong): Promise<string> {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not configured');
  validateLoFiDoc(song);
  await ensureSignedIn();
  const { audioUrl, ...rest } = song;
  void audioUrl; // stored as lofiAudioUrl only; player maps it at runtime
  const payload = sanitizeForFirestore({
    ...rest,
    createdAt: song.createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  }) as Record<string, any>;
  await setDoc(doc(db, LOFI_COLLECTION, song.id), payload, { merge: true });
  return song.id;
}

export async function deleteLoFiSongFromFirestore(id: string): Promise<void> {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not configured');
  await ensureSignedIn();
  await deleteDoc(doc(db, LOFI_COLLECTION, id));
}

/**
 * Streams the `lofiSongs` collection. Waits for anonymous auth like the normal
 * catalog subscription. `onStatus` reports whether the stream is live ('ready')
 * or failed ('error').
 */
export function subscribeLoFiSongsFromFirestore(
  onSongs: (songs: LoFiSong[]) => void,
  onStatus?: (status: LofiCatalogStatus) => void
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
      const q = query(collection(firestore, LOFI_COLLECTION), orderBy('title', 'asc'));
      unsub = onSnapshot(
        q,
        (snap) => {
          onStatus?.('ready');
          onSongs(snap.docs.map((d) => docToLoFiSong(d.id, d.data() as Record<string, any>)));
        },
        (err) => {
          console.error('Firestore lofiSongs listener error:', err);
          onStatus?.('error');
          onSongs([]);
        }
      );
    } catch (err) {
      console.error('Firestore lofi subscription setup failed:', err);
      onStatus?.('error');
      onSongs([]);
    }
  });

  return () => {
    cancelled = true;
    if (unsub) unsub();
  };
}