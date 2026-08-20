// Shared types + constants for the bulk import pipeline.
// NOTE: This module contains NO value imports from '@/*' so it can be loaded
// directly by the Node test runner (type-only imports are erased by Node's
// native TypeScript support).
import type { ResolveResult } from '../metadata/types.ts';

export type ImportStatus =
  | 'pending'
  | 'analyzing'
  | 'identified'
  | 'needs-review'
  | 'duplicate'
  | 'ready'
  | 'uploading'
  | 'uploaded'
  | 'failed';

export type DuplicateReason = 'hash' | 'title-movie' | 'provider-id';

export type DuplicateChoice = 'skip' | 'replace' | 'upload-as-new';

/** Structural subset of the extracted audio tags (mirrors ExtractedAudioMetadata). */
export interface EmbeddedAudio {
  title?: string;
  movie?: string;
  album?: string;
  singers?: string[];
  musicDirectors?: string[];
  artists?: string[];
  genre?: string;
  year?: number;
  duration?: number;
  picture?: File | null;
  composer?: string;
  lyricist?: string;
  publisher?: string;
  track?: number;
}

/** Editable metadata draft produced by analysis (subsets Song). */
export interface ImportDraft {
  title?: string;
  movie?: string;
  album?: string;
  language?: string;
  languages?: string[];
  musicDirectors?: string[];
  heroes?: string[];
  heroines?: string[];
  singers?: string[];
  lyricists?: string[];
  genre?: string;
  year?: number;
  duration?: number;
  colorAccent?: string;
  fileHash?: string;
  providerId?: string;
}

export interface DuplicateInfo {
  existingSongId: string;
  existingTitle: string;
  existingMovie?: string;
  reason: DuplicateReason;
}

export interface ImportItem {
  key: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  /** The selected File object — kept for the import session so retries never require reselecting. */
  file: File;
  status: ImportStatus;
  progress: number;
  embedded?: EmbeddedAudio;
  resolution?: ResolveResult;
  draft?: ImportDraft;
  artworkFile?: File | null;
  serverArtwork?: ResolveResult['artwork'];
  artworkPreviewUrl?: string;
  fileHash?: string;
  duration?: number;
  duplicate?: DuplicateInfo;
  duplicateChoice?: DuplicateChoice;
  error?: string;
  retryCount: number;
  uploadedSongId?: string;
  uploadedAudioUrl?: string;
  uploadedArtworkUrl?: string;
}

export interface FileSource {
  file: File;
  filePath: string;
}

/** Plain, structurally-compatible Song payload built before persisting. */
export interface SongPayload {
  id: string;
  title: string;
  movie?: string;
  album?: string;
  language?: string;
  languages?: string[];
  musicDirectors?: string[];
  heroes?: string[];
  heroines?: string[];
  singers?: string[];
  lyricists?: string[];
  genre?: string;
  year?: number;
  audioUrl: string;
  artworkUrl?: string;
  duration?: number;
  colorAccent?: string;
  isCustom: boolean;
  fileHash?: string;
  providerId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ExistingSongRef {
  id: string;
  title: string;
  movie?: string;
  album?: string;
  languages?: string[];
  musicDirectors?: string[];
  singers?: string[];
  genre?: string;
  year?: number;
  fileHash?: string;
  providerId?: string;
}

export interface BulkImportSettings {
  analysisConcurrency: number;
  uploadConcurrency: number;
  autoRetryCount: number;
  duplicateDefault: DuplicateChoice;
  maxFileSizeBytes: number;
  maxArtworkSizeBytes: number;
}

export const BULK_IMPORT_DEFAULTS: BulkImportSettings = {
  analysisConcurrency: 3,
  uploadConcurrency: 3,
  autoRetryCount: 2,
  duplicateDefault: 'skip',
  maxFileSizeBytes: 150 * 1024 * 1024,
  maxArtworkSizeBytes: 10 * 1024 * 1024,
};

export const SUPPORTED_AUDIO_EXTENSIONS = ['mp3', 'wav', 'm4a', 'ogg'] as const;

export function isSupportedAudioFile(name: string): boolean {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return (SUPPORTED_AUDIO_EXTENSIONS as readonly string[]).includes(ext);
}

export interface ImportSummary {
  total: number;
  identified: number;
  needsReview: number;
  duplicates: number;
  uploaded: number;
  failed: number;
  skipped: number;
  pending: number;
}
