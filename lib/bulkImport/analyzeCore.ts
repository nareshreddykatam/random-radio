// Core analysis pipeline for a batch of audio files. Browser-agnostic: all
// side-effectful work (tag parsing, hashing, provider lookup) is injected via
// `deps`, which keeps this module fully testable in Node.
import type { ResolveInput, ResolveResult } from '../metadata/types.ts';
import {
  BULK_IMPORT_DEFAULTS,
  type BulkImportSettings,
  type EmbeddedAudio,
  type ExistingSongRef,
  type FileSource,
  type ImportItem,
} from './types.ts';
import { detectDuplicate, normalizeDraftLanguages, toExistingSongRefs } from './duplicates.ts';
import { buildDraftFromResolution, decideStatus, suggestFromLibrary } from './mapping.ts';

export interface AnalyzeDeps {
  extractMetadata: (file: File) => Promise<EmbeddedAudio>;
  computeHash: (file: File) => Promise<string>;
  resolveMetadata: (input: ResolveInput) => Promise<ResolveResult>;
}

export interface AnalyzeCallbacks {
  onItemDone?: (item: ImportItem) => void;
  onProgress?: (key: string, progress: number) => void;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function fileSourceKey(file: File, filePath: string): string {
  return `${filePath}::${file.size}::${file.lastModified}`;
}

/**
 * Analyzes a single source file:
 *   embedded tags → fingerprint/hash → metadata resolver → draft → artwork →
 *   duplicate check → status decision.
 */
export async function analyzeFileCore(
  source: FileSource,
  existing: ExistingSongRef[],
  deps: AnalyzeDeps,
  settings: BulkImportSettings = BULK_IMPORT_DEFAULTS,
  callbacks?: AnalyzeCallbacks
): Promise<ImportItem> {
  const { file, filePath } = source;
  const key = fileSourceKey(file, filePath);

  const item: ImportItem = {
    key,
    fileName: file.name,
    filePath,
    fileSize: file.size,
    file,
    status: 'analyzing',
    progress: 0,
    retryCount: 0,
  };

  if (file.size > settings.maxFileSizeBytes) {
    item.status = 'failed';
    item.error = `File exceeds ${Math.round(settings.maxFileSizeBytes / (1024 * 1024))} MB limit.`;
    callbacks?.onItemDone?.(item);
    return item;
  }

  callbacks?.onProgress?.(key, 8);

  // 1. Embedded audio tags (+ duration).
  let embedded: EmbeddedAudio = {};
  try {
    embedded = await deps.extractMetadata(file);
  } catch (e) {
    embedded = {};
  }
  item.embedded = embedded;
  if (embedded.duration) item.duration = embedded.duration;
  callbacks?.onProgress?.(key, 30);

  // 2. SHA-256 fingerprint for hash-based duplicate detection.
  let hash = '';
  try {
    hash = await deps.computeHash(file);
  } catch (e) {
    hash = '';
  }
  item.fileHash = hash || undefined;
  callbacks?.onProgress?.(key, 45);

  // 3. Metadata providers (MusicBrainz → iTunes → TMDB) via the existing
  //    resolver — never a second independent identification system.
  let resolution: ResolveResult | null = null;
  try {
    resolution = await deps.resolveMetadata({
      fileName: file.name,
      duration: embedded.duration,
      embedded: {
        title: embedded.title,
        artist: embedded.singers?.[0],
        artists: embedded.singers,
        album: embedded.album,
        albumArtist: embedded.artists?.[0],
        year: embedded.year,
        genre: embedded.genre,
        composer: embedded.composer,
        lyricist: embedded.lyricist,
        publisher: embedded.publisher,
        track: embedded.track,
      },
    });
  } catch (e) {
    resolution = null;
  }
  item.resolution = resolution ?? undefined;
  callbacks?.onProgress?.(key, 80);

  // 4. Editable draft (provider → embedded → filename), enriched from the
  //    existing library, languages normalized to consistent stored values.
  let draft = buildDraftFromResolution(resolution, embedded, file.name);
  draft = normalizeDraftLanguages(draft);
  draft = suggestFromLibrary(draft, existing);
  if (hash) draft.fileHash = hash;
  item.draft = draft;

  // 5. Artwork: embedded picture wins, otherwise provider artwork.
  item.artworkFile = embedded.picture ?? null;
  item.serverArtwork = resolution?.artwork ?? null;
  item.artworkPreviewUrl = resolution?.artwork?.dataUrl ?? resolution?.artwork?.url ?? undefined;

  // 6. Duplicate detection (hash → title+movie → provider id).
  const duplicate = detectDuplicate(draft, existing);
  item.duplicate = duplicate ?? undefined;
  if (duplicate) {
    item.duplicateChoice = settings.duplicateDefault;
    item.status = 'duplicate';
  } else {
    item.status = decideStatus(resolution, draft);
  }

  item.progress = 100;
  callbacks?.onProgress?.(key, 100);
  callbacks?.onItemDone?.(item);
  return item;
}

/**
 * Analyzes many files with controlled concurrency (default 3) so external
 * metadata providers are not flooded. Respects the resolver's own 1 req/sec
 * MusicBrainz throttle (server-side) and adds a light client-side stagger.
 */
export async function analyzeManyCore(
  sources: FileSource[],
  allSongs: Array<{ id: string; title: string; movie?: string; fileHash?: string; providerId?: string }>,
  deps: AnalyzeDeps,
  settings: BulkImportSettings = BULK_IMPORT_DEFAULTS,
  callbacks?: AnalyzeCallbacks
): Promise<ImportItem[]> {
  const existing = toExistingSongRefs(allSongs);
  const items: ImportItem[] = [];
  const queue = [...sources];
  const concurrency = Math.max(1, Math.min(settings.analysisConcurrency, queue.length));

  const worker = async () => {
    while (queue.length > 0) {
      const source = queue.shift()!;
      // Light client-side pacing between provider calls (~350ms apart) to
      // complement the server-side MusicBrainz 1 req/sec throttle.
      const item = await analyzeFileCore(source, existing, deps, settings, callbacks);
      items.push(item);
      await sleep(250);
    }
  };

  const workers = Array.from({ length: concurrency }, () => worker());
  await Promise.all(workers);
  return items;
}
