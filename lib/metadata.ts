import { Song } from '@/types/music';

// ─────────────────────────────────────────────────────────────────────────────
// Metadata extraction & suggestion helpers for the smart upload flow.
// Order of detection: ID3 tags → filename → existing catalog → manual input.
// ─────────────────────────────────────────────────────────────────────────────

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Builds a stable, human-readable song id from title (+ movie when available).
 */
export function buildSongId(draft: Pick<Song, 'title'> & { movie?: string }): string {
  const base = slugify(draft.title) || `song-${Date.now()}`;
  if (draft.movie) {
    return `${base}-${slugify(draft.movie)}`.slice(0, 80);
  }
  return base;
}

/**
 * SHA-256 hash of a file — used for robust duplicate detection.
 */
export async function computeFileHash(file: File): Promise<string> {
  try {
    const buffer = await file.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch (e) {
    return '';
  }
}

/**
 * Splits a comma/`/`/`&` separated string into clean, trimmed list items.
 */
export function splitList(value: string): string[] {
  return value
    .split(/[,/&;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

// ─── ID3 / audio metadata extraction ─────────────────────────────────────────

export interface ExtractedAudioMetadata {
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

/**
 * Reads embedded audio tags via music-metadata-browser. Never throws — returns
 * an empty object on any failure so the flow can fall back gracefully.
 */
export async function extractMetadataFromFile(file: File): Promise<ExtractedAudioMetadata> {
  const result: ExtractedAudioMetadata = {};

  try {
    const { parseBlob } = await import('music-metadata-browser');
    const metadata = await parseBlob(file, { duration: true });

    const common = metadata.common ?? {};
    const format = metadata.format ?? {};

    if (typeof common.title === 'string' && common.title.trim()) {
      result.title = common.title.trim();
    }
    if (typeof common.album === 'string' && common.album.trim()) {
      result.album = common.album.trim();
    }

    if (Array.isArray(common.artists) && common.artists.length) {
      result.singers = common.artists.map((a) => String(a).trim()).filter(Boolean);
    } else if (typeof common.artist === 'string' && common.artist.trim()) {
      result.singers = splitList(common.artist);
    }

    if (Array.isArray(common.albumartist) && common.albumartist.length) {
      result.artists = common.albumartist.map((a) => String(a).trim()).filter(Boolean);
    }

    if (Array.isArray(common.composer) && common.composer.length) {
      result.composer = common.composer.map((c) => String(c).trim()).filter(Boolean).join(' / ');
    } else if (typeof (common as any).composer === 'string') {
      result.composer = String((common as any).composer).trim();
    }

    if (Array.isArray(common.lyricist) && common.lyricist.length) {
      result.lyricist = common.lyricist.map((l) => String(l).trim()).filter(Boolean).join(' / ');
    }

    if (typeof (common as any).publisher === 'string' && (common as any).publisher.trim()) {
      result.publisher = String((common as any).publisher).trim();
    }

    if (common.track && typeof common.track.no === 'number') {
      result.track = common.track.no;
    }

    const genreRaw = common.genre as string | string[] | undefined;
    const genreVal = Array.isArray(genreRaw) ? genreRaw[0] : genreRaw;
    if (genreVal) result.genre = String(genreVal).trim();

    if (typeof common.year === 'number' && common.year > 1900 && common.year < 2100) {
      result.year = common.year;
    } else if (typeof common.date === 'string') {
      const parsed = parseInt(common.date.slice(0, 4), 10);
      if (!isNaN(parsed) && parsed > 1900 && parsed < 2100) result.year = parsed;
    }

    if (typeof format.duration === 'number' && format.duration > 0) {
      result.duration = Math.round(format.duration);
    }

    // Embedded artwork
    try {
      const pictures = (common as any).picture as
        | { data: Uint8Array; format: string }[]
        | undefined;
      if (Array.isArray(pictures) && pictures.length > 0 && pictures[0].data) {
        const mime = pictures[0].format || 'image/jpeg';
        const ext = mime.includes('png') ? 'png' : 'jpg';
        const blob = new Blob([pictures[0].data as unknown as BlobPart], { type: mime });
        const pictureFile = new File([blob], `cover.${ext}`, { type: mime });
        result.picture = pictureFile;
      }
    } catch (e) {}
  } catch (e) {
    // Tags unreadable — fall through to filename heuristics.
  }

  return result;
}

// ─── Filename heuristics ─────────────────────────────────────────────────────

/**
 * Tries to parse "Title - Movie", "Movie - Title", "Title (Movie)",
 * "Title_Movie" etc. from a filename.
 */
export function parseMetadataFromFilename(fileName: string): ExtractedAudioMetadata {
  const result: ExtractedAudioMetadata = {};
  const clean = fileName.replace(/\.[^/.]+$/, '').trim();
  if (!clean) return result;

  // "Title - Movie" or "Movie - Title"
  const dashSplit = clean.split(/[-–—]/).map((s) => s.trim()).filter(Boolean);
  if (dashSplit.length >= 2) {
    const first = dashSplit[0];
    const rest = dashSplit.slice(1).join(' ');
    if (!result.title) result.title = first;
    if (!result.movie) result.movie = rest;
    return result;
  }

  // "Title (Movie)" or "Title [Movie]"
  const parenMatch = clean.match(/^(.+?)\s*[\(\[](.+?)[\)\]]$/);
  if (parenMatch) {
    result.title = parenMatch[1].trim();
    result.movie = parenMatch[2].trim();
    return result;
  }

  // Underscore separated
  const usSplit = clean.split('_').map((s) => s.trim()).filter(Boolean);
  if (usSplit.length >= 2) {
    result.title = usSplit[0];
    result.movie = usSplit.slice(1).join(' ');
    return result;
  }

  // Year hint like "Title (2013)"
  const yearMatch = clean.match(/^(.+?)\s*[\(\[]?(\d{4})[\)\]]?$/);
  if (yearMatch) {
    result.title = yearMatch[1].trim();
    const year = parseInt(yearMatch[2], 10);
    if (year > 1900 && year < 2100) result.year = year;
  }

  result.title = result.title ?? clean;
  return result;
}

// ─── Catalog-based suggestions ────────────────────────────────────────────────

/**
 * Fills in missing metadata fields by looking up the closest existing song in
 * the catalog (by title, then by movie). Never invents data — only reuses
 * values that already exist in the user's own library.
 */
export function suggestFromCatalog(songs: Song[], draft: ExtractedAudioMetadata): ExtractedAudioMetadata {
  const result = { ...draft };
  if (!songs.length) return result;

  const title = (result.title || '').toLowerCase().trim();
  const movie = (result.movie || '').toLowerCase().trim();

  // Strongest match: same title + movie
  let match =
    songs.find((s) => {
      const st = s.title.toLowerCase().trim() === title;
      const sm = (s.movie ?? '').toLowerCase().trim() === movie;
      return title && movie ? st && sm : st;
    }) || null;

  // Fallback: same movie only
  if (!match && movie) {
    match = songs.find((s) => (s.movie ?? '').toLowerCase().trim() === movie) || null;
  }

  if (!match) return result;

  if (!result.movie) result.movie = match.movie;
  if (!result.album) result.album = match.album;
  if (!result.singers?.length && match.singers?.length) result.singers = [...match.singers];
  if (!result.musicDirectors?.length && match.musicDirectors?.length) {
    result.musicDirectors = [...match.musicDirectors];
  }
  if (!result.genre) result.genre = match.genre;
  if (!result.year) result.year = match.year;

  return result;
}
