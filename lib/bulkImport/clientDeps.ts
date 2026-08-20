'use client';

// Browser-side dependency implementations for the bulk import pipeline.
// The single-song upload modal and the bulk importer share these so there is
// exactly one upload implementation in the app.
import { extractMetadataFromFile, computeFileHash, type ExtractedAudioMetadata } from '@/lib/metadata';
import type { ResolveInput, ResolveResult } from '@/lib/metadata/types';
import { upsertSongToFirestore } from '@/lib/firestore';
import { uploadAudioFile, uploadArtworkFile } from '@/lib/storage';
import { isSupabaseConfigured } from '@/lib/supabase';
import { isFirebaseConfigured } from '@/lib/firebase';
import { saveLocalCustomSong } from '@/lib/dataProvider';
import type { Song } from '@/types/music';
import type { AnalyzeDeps } from './analyzeCore';
import type { UploadDeps } from './uploadCore';
import type { EmbeddedAudio, ImportItem, SongPayload } from './types';

function toEmbedded(embedded: ExtractedAudioMetadata): EmbeddedAudio {
  return { ...embedded };
}

/** Converts a provider artwork candidate into an uploadable File (if any). */
export async function resolveArtworkForUpload(
  serverArtwork: ImportItem['serverArtwork'],
  songId: string
): Promise<File | null> {
  if (!serverArtwork) return null;
  const name = `${songId}-cover`;
  if (serverArtwork.dataUrl) {
    return dataUrlToFile(serverArtwork.dataUrl, name, serverArtwork.mime);
  }
  if (serverArtwork.url) {
    try {
      const res = await fetch(serverArtwork.url);
      const blob = await res.blob();
      if (blob.size > 0) return new File([blob], `${name}.jpg`, { type: blob.type || 'image/jpeg' });
    } catch (e) {
      // no artwork — continue without it
    }
  }
  return null;
}

export function dataUrlToFile(dataUrl: string, fallbackName: string, mime?: string): File {
  const [meta, b64] = dataUrl.split(',');
  const m = mime ?? meta.match(/data:([^;]+)/)?.[1] ?? 'image/jpeg';
  const ext = m.includes('png') ? 'png' : m.includes('webp') ? 'webp' : m.includes('gif') ? 'gif' : 'jpg';
  try {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return new File([bytes], `${fallbackName}.${ext}`, { type: m });
  } catch {
    return new File([new Uint8Array()], `${fallbackName}.${ext}`, { type: m });
  }
}

export function buildAnalyzeDeps(): AnalyzeDeps {
  return {
    extractMetadata: async (file) => toEmbedded(await extractMetadataFromFile(file)),
    computeHash: (file) => computeFileHash(file),
    resolveMetadata: async (input: ResolveInput): Promise<ResolveResult> => {
      const res = await fetch('/api/metadata/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new Error(`Metadata resolver failed (HTTP ${res.status})`);
      return (await res.json()) as ResolveResult;
    },
  };
}

export function buildUploadDeps(): UploadDeps {
  return {
    uploadAudio: async (file, songId, onProgress) => {
      if (isSupabaseConfigured) return uploadAudioFile(file, songId, onProgress);
      return URL.createObjectURL(file);
    },
    uploadArtwork: async (file, songId, onProgress) => {
      if (isSupabaseConfigured) return uploadArtworkFile(file, songId, onProgress);
      return URL.createObjectURL(file);
    },
    resolveArtworkFile: (serverArtwork, songId) => resolveArtworkForUpload(serverArtwork, songId),
    saveSong: async (payload) => {
      if (isFirebaseConfigured) {
        await upsertSongToFirestore(payload.id, payload);
      } else {
        saveLocalCustomSong(payload as Song);
      }
    },
    replaceSong: async (songId, payload) => {
      if (isFirebaseConfigured) {
        await upsertSongToFirestore(songId, payload);
      } else {
        saveLocalCustomSong({ ...(payload as Song), id: songId });
      }
    },
  };
}

/** Payload → Song for the local fallback path. */
export function payloadToSong(payload: SongPayload): Song {
  return payload as unknown as Song;
}
