import {
  collection,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from './firebase';
import { Song } from '@/types/music';

const SONGS_COLLECTION = 'songs';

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
    createdAt: data.createdAt?.toDate?.()?.toISOString() ?? undefined,
    updatedAt: data.updatedAt?.toDate?.()?.toISOString() ?? undefined,
  };
}

// ─── Fetch all songs ──────────────────────────────────────────────────────────

export async function fetchSongsFromFirestore(): Promise<Song[]> {
  if (!isFirebaseConfigured || !db) return [];
  try {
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
  const docRef = await addDoc(collection(db, SONGS_COLLECTION), {
    ...song,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return docRef.id;
}

// ─── Update song metadata ─────────────────────────────────────────────────────

export async function updateSongInFirestore(id: string, partial: Partial<Omit<Song, 'id'>>): Promise<void> {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not configured');
  await updateDoc(doc(db, SONGS_COLLECTION, id), {
    ...partial,
    updatedAt: serverTimestamp(),
  });
}

// ─── Delete song ──────────────────────────────────────────────────────────────

export async function deleteSongFromFirestore(id: string): Promise<void> {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not configured');
  await deleteDoc(doc(db, SONGS_COLLECTION, id));
}

// ─── Duplicate check by file hash ─────────────────────────────────────────────

export async function getSongByHash(fileHash: string): Promise<Song | null> {
  if (!isFirebaseConfigured || !db) return null;
  try {
    const q = query(collection(db, SONGS_COLLECTION), where('fileHash', '==', fileHash));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    return docToSong(d.id, d.data() as Record<string, any>);
  } catch {
    return null;
  }
}
