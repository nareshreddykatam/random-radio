import { Song } from '@/types/music';
import { PRODUCTION_SONGS } from '@/data/mockSongs';
import { fetchSongsFromFirestore, addSongToFirestore, deleteSongFromFirestore, updateSongInFirestore } from './firestore';
import { isFirebaseConfigured } from './firebase';

const LOCAL_SONGS_KEY = 'indian_radio_custom_songs';
const LOCAL_DELETED_KEY = 'indian_radio_deleted_ids';

// ─── Read all songs (Firestore → localStorage → production) ───────────────────

export async function getAllSongs(): Promise<Song[]> {
  let songs: Song[] = [...PRODUCTION_SONGS]; // empty in production

  // 1. Firestore songs
  if (isFirebaseConfigured) {
    try {
      const fsSongs = await fetchSongsFromFirestore();
      if (fsSongs.length > 0) {
        songs = [...fsSongs, ...songs];
      }
    } catch (e) {
      console.warn('Firestore unavailable, using local only:', e);
    }
  }

  // 2. Local custom songs (added without Firebase)
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(LOCAL_SONGS_KEY);
      if (raw) {
        const local: Song[] = JSON.parse(raw);
        songs = [...local, ...songs];
      }
    } catch (e) {
      console.error('Failed to parse local songs:', e);
    }
  }

  // 3. Remove soft-deleted IDs
  if (typeof window !== 'undefined') {
    try {
      const delRaw = localStorage.getItem(LOCAL_DELETED_KEY);
      const deletedIds: string[] = delRaw ? JSON.parse(delRaw) : [];
      if (deletedIds.length > 0) {
        songs = songs.filter((s) => !deletedIds.includes(s.id));
      }
    } catch (e) {}
  }

  // 4. Deduplicate by ID
  const seen = new Set<string>();
  return songs.filter((s) => {
    if (seen.has(s.id)) return false;
    seen.add(s.id);
    return true;
  });
}

// ─── Add song (localStorage first, Firestore if available) ────────────────────

export async function saveCustomSong(song: Song): Promise<Song> {
  // Try Firestore
  if (isFirebaseConfigured) {
    try {
      const { id: _id, ...rest } = song;
      const firestoreId = await addSongToFirestore(rest);
      if (firestoreId) {
        return { ...song, id: firestoreId };
      }
    } catch (e) {
      console.warn('Firestore save failed, saving locally:', e);
    }
  }

  // Fallback: localStorage
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(LOCAL_SONGS_KEY);
      const list: Song[] = raw ? JSON.parse(raw) : [];
      // Remove old version if exists
      const filtered = list.filter((s) => s.id !== song.id);
      filtered.unshift(song);
      localStorage.setItem(LOCAL_SONGS_KEY, JSON.stringify(filtered));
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
      const raw = localStorage.getItem(LOCAL_SONGS_KEY);
      const list: Song[] = raw ? JSON.parse(raw) : [];
      const idx = list.findIndex((s) => s.id === id);
      if (idx !== -1) {
        list[idx] = { ...list[idx], ...partial, updatedAt: new Date().toISOString() };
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
      // Remove from local songs list
      const raw = localStorage.getItem(LOCAL_SONGS_KEY);
      const list: Song[] = raw ? JSON.parse(raw) : [];
      localStorage.setItem(LOCAL_SONGS_KEY, JSON.stringify(list.filter((s) => s.id !== id)));

      // Add to deleted IDs to filter out Firestore songs
      const delRaw = localStorage.getItem(LOCAL_DELETED_KEY);
      const delIds: string[] = delRaw ? JSON.parse(delRaw) : [];
      if (!delIds.includes(id)) {
        delIds.push(id);
        localStorage.setItem(LOCAL_DELETED_KEY, JSON.stringify(delIds));
      }
    } catch (e) {}
  }
}

// ─── Duplicate check by file hash ─────────────────────────────────────────────

export async function findDuplicateByHash(fileHash: string): Promise<Song | null> {
  // Check localStorage first
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(LOCAL_SONGS_KEY);
      if (raw) {
        const list: Song[] = JSON.parse(raw);
        const match = list.find((s) => s.fileHash === fileHash);
        if (match) return match;
      }
    } catch (e) {}
  }

  // Check Firestore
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
