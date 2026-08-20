import {
  getSupabase,
  isSupabaseConfigured,
  ensureSupabaseAuth,
  SUPABASE_URL,
  SUPABASE_BUCKETS,
} from './supabase';
import { getLoFiObjectPath } from './lofi/lofiCore.ts';

export interface UploadProgressCallback {
  (progress: number): void;
}

const AUDIO_EXTENSIONS = ['mp3', 'wav', 'm4a', 'ogg'];
const ARTWORK_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];
const MAX_AUDIO_SIZE = 150 * 1024 * 1024; // 150 MB
const MAX_ARTWORK_SIZE = 10 * 1024 * 1024; // 10 MB
const MAX_LOFI_SIZE = 100 * 1024 * 1024; // 100 MB (converted output is ~1/5 of source)

function safeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_.-]/g, '_');
}

function extensionOf(file: File, fallback: string): string {
  const name = file.name.split('.').pop() || '';
  return name ? name.toLowerCase() : fallback;
}

function assertValidFile(file: File, allowed: string[], maxSize: number, label: string): void {
  const ext = extensionOf(file, '');
  if (!allowed.includes(ext)) {
    throw new Error(
      `Unsupported ${label} format "${ext ? `.${ext}` : '(unknown)'}". ` +
        `Allowed formats: ${allowed.join(', ')}.`
    );
  }
  if (file.size > maxSize) {
    const mb = (size: number) => `${(size / (1024 * 1024)).toFixed(1)} MB`;
    throw new Error(`${label} is too large (${mb(file.size)}). Maximum size is ${mb(maxSize)}.`);
  }
}

/**
 * Supabase object path layout:
 *   music/<songId>/audio.<ext>
 *   artwork/<songId>/cover.<ext>
 * Using the songId keeps paths collision-free regardless of the original filename.
 */
export function getAudioUrl(songId: string): string {
  return `${SUPABASE_URL}/storage/v1/object/public/${SUPABASE_BUCKETS.music}/${safeId(songId)}/audio.mp3`;
}

export function getArtworkUrl(songId: string): string {
  return `${SUPABASE_URL}/storage/v1/object/public/${SUPABASE_BUCKETS.artwork}/${safeId(songId)}/cover.jpg`;
}

function publicUrl(bucket: string, path: string): string {
  return `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${path}`;
}

/**
 * Uploads audio to `music/<songId>/audio.<ext>` in Supabase Storage and
 * returns the public URL. Throws a descriptive error on invalid input.
 */
export async function uploadAudioFile(
  file: File,
  songId: string,
  onProgress?: UploadProgressCallback
): Promise<string> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase Storage is not configured.');
  }
  assertValidFile(file, AUDIO_EXTENSIONS, MAX_AUDIO_SIZE, 'Audio file');

  const ext = extensionOf(file, 'mp3');
  const path = `music/${safeId(songId)}/audio.${ext}`;
  const contentType = file.type || mimeForExtension(ext, 'audio/mpeg');
  await uploadObject(SUPABASE_BUCKETS.music, path, file, contentType, onProgress);
  return publicUrl(SUPABASE_BUCKETS.music, path);
}

/**
 * Uploads artwork to `artwork/<songId>/cover.<ext>` in Supabase Storage and
 * returns the public URL. Throws a descriptive error on invalid input.
 */
export async function uploadArtworkFile(
  file: File,
  songId: string,
  onProgress?: UploadProgressCallback
): Promise<string> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase Storage is not configured.');
  }
  assertValidFile(file, ARTWORK_EXTENSIONS, MAX_ARTWORK_SIZE, 'Artwork');

  const ext = extensionOf(file, 'jpg');
  const path = `artwork/${safeId(songId)}/cover.${ext}`;
  const contentType = file.type || mimeForExtension(ext, 'image/jpeg');
  await uploadObject(SUPABASE_BUCKETS.artwork, path, file, contentType, onProgress);
  return publicUrl(SUPABASE_BUCKETS.artwork, path);
}

async function uploadObject(
  bucket: string,
  path: string,
  file: File,
  contentType: string,
  onProgress?: UploadProgressCallback
): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('Supabase Storage is not configured.');
  await ensureSupabaseAuth();

  if (onProgress) {
    const token = await ensureSupabaseAuth();
    if (!token) {
      throw new Error(
        'Supabase authentication is required to upload. Enable "Anonymous sign-ins" in Supabase Auth.'
      );
    }
    await uploadWithProgress(bucket, path, file, contentType, token, onProgress);
    return;
  }

  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    upsert: true,
    contentType,
  });
  if (error) throw new Error(`Upload failed: ${error.message}`);
}

function uploadWithProgress(
  bucket: string,
  path: string,
  file: File,
  contentType: string,
  token: string,
  onProgress: UploadProgressCallback
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', `${SUPABASE_URL}/storage/v1/object/${bucket}/${path}`, true);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.setRequestHeader('x-upsert', 'true');

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        let msg = `Upload failed (HTTP ${xhr.status}).`;
        try {
          const parsed = JSON.parse(xhr.responseText);
          if (parsed?.message) msg = parsed.message;
        } catch (e) {
          // fall through to generic message
        }
        reject(new Error(msg));
      }
    };
    xhr.onerror = () => reject(new Error('Network error during upload.'));
    xhr.send(file);
  });
}

/**
 * Best-effort deletion of a song's audio + artwork in Supabase Storage.
 * Derives object paths from the standard `music/<id>/audio.*` /
 * `artwork/<id>/cover.*` layout and from the song's stored URLs. Never throws.
 */
export async function deleteSongFiles(songId: string, audioUrl?: string, artworkUrl?: string): Promise<void> {
  if (!isSupabaseConfigured) return;
  const supabase = getSupabase();
  if (!supabase) return;
  await ensureSupabaseAuth();

  const id = safeId(songId);
  const candidates: { bucket: string; path: string }[] = [];
  for (const ext of AUDIO_EXTENSIONS) candidates.push({ bucket: SUPABASE_BUCKETS.music, path: `${id}/audio.${ext}` });
  for (const ext of ARTWORK_EXTENSIONS) candidates.push({ bucket: SUPABASE_BUCKETS.artwork, path: `${id}/cover.${ext}` });

  const urlToObject = (url?: string): { bucket: string; path: string } | null => {
    if (!url) return null;
    try {
      const u = new URL(url);
      if (!SUPABASE_URL || u.hostname !== new URL(SUPABASE_URL).hostname) return null;
      const marker = '/object/';
      const idx = u.pathname.indexOf(marker);
      if (idx === -1) return null;
      const rest = decodeURIComponent(u.pathname.slice(idx + marker.length).split('?')[0]);
      const segs = rest.split('/');
      if (segs[0] === 'public') segs.shift();
      const bucket = segs.shift();
      if (!bucket || segs.length === 0) return null;
      return { bucket, path: segs.join('/') };
    } catch (e) {
      return null;
    }
  };

  const audioObject = urlToObject(audioUrl);
  const artworkObject = urlToObject(artworkUrl);
  if (audioObject) candidates.push(audioObject);
  if (artworkObject) candidates.push(artworkObject);

  const seen = new Set<string>();
  await Promise.all(
    candidates.map(async ({ bucket, path }) => {
      const key = `${bucket}/${path}`;
      if (seen.has(key)) return;
      seen.add(key);
      try {
        await supabase.storage.from(bucket).remove([path]);
      } catch (e) {
        // File may not exist or auth unavailable — ignore
      }
    })
  );
}

/**
 * Uploads the converted Lo-Fi audio to `lofi-music/<lofiSongId>/lofi.mp3` in
 * Supabase Storage and returns the public URL. Uses `upsert` so "Recreate"
 * overwrites the same object. Throws a descriptive error on invalid input.
 */
export async function uploadLoFiAudioFile(
  file: File,
  lofiSongId: string,
  onProgress?: UploadProgressCallback
): Promise<string> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase Storage is not configured.');
  }
  assertValidFile(file, ['mp3'], MAX_LOFI_SIZE, 'Lo-Fi audio file');

  const path = getLoFiObjectPath(lofiSongId);
  const contentType = file.type || 'audio/mpeg';
  await uploadObject(SUPABASE_BUCKETS.lofiMusic, path, file, contentType, onProgress);
  return publicUrl(SUPABASE_BUCKETS.lofiMusic, path);
}

/**
 * Best-effort deletion of a Lo-Fi song's audio in Supabase Storage. Derives
 * the object path from the standard `lofi-music/<id>/lofi.mp3` layout and from
 * the stored URL. Never throws.
 */
export async function deleteLoFiFiles(lofiSongId: string, lofiAudioUrl?: string): Promise<void> {
  if (!isSupabaseConfigured) return;
  const supabase = getSupabase();
  if (!supabase) return;
  await ensureSupabaseAuth();

  const candidates: { bucket: string; path: string }[] = [
    { bucket: SUPABASE_BUCKETS.lofiMusic, path: getLoFiObjectPath(lofiSongId) },
  ];

  const urlToObject = (url?: string): { bucket: string; path: string } | null => {
    if (!url) return null;
    try {
      const u = new URL(url);
      if (!SUPABASE_URL || u.hostname !== new URL(SUPABASE_URL).hostname) return null;
      const marker = '/object/';
      const idx = u.pathname.indexOf(marker);
      if (idx === -1) return null;
      const rest = decodeURIComponent(u.pathname.slice(idx + marker.length).split('?')[0]);
      const segs = rest.split('/');
      if (segs[0] === 'public') segs.shift();
      const bucket = segs.shift();
      if (!bucket || segs.length === 0) return null;
      return { bucket, path: segs.join('/') };
    } catch (e) {
      return null;
    }
  };

  const obj = urlToObject(lofiAudioUrl);
  if (obj) candidates.push(obj);

  const seen = new Set<string>();
  await Promise.all(
    candidates.map(async ({ bucket, path }) => {
      const key = `${bucket}/${path}`;
      if (seen.has(key)) return;
      seen.add(key);
      try {
        await supabase.storage.from(bucket).remove([path]);
      } catch (e) {
        // File may not exist or auth unavailable — ignore
      }
    })
  );
}

function mimeForExtension(ext: string, fallback: string): string {
  const map: Record<string, string> = {
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    m4a: 'audio/mp4',
    ogg: 'audio/ogg',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
  };
  return map[ext] ?? fallback;
}