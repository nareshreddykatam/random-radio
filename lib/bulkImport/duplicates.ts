// Pure duplicate-detection + language normalization helpers.
// No runtime imports outside this package so the Node test runner can load it.
import type { ExistingSongRef, ImportDraft, DuplicateInfo, DuplicateReason } from './types.ts';

/**
 * Normalizes text for comparison: lowercase, strips punctuation, collapses
 * whitespace. Handles unicode letters/numbers so Indian-language titles match.
 */
export function normalizeText(value?: string): string {
  return (value ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Normalizes common language variations into consistent stored values. */
export function normalizeLanguage(value?: string): string | undefined {
  if (!value) return undefined;
  const v = value.trim();
  if (!v) return undefined;
  const lower = v.toLowerCase();
  const map: Record<string, string> = {
    telugu: 'Telugu',
    'తెలుగు': 'Telugu',
    tamil: 'Tamil',
    'தமிழ்': 'Tamil',
    hindi: 'Hindi',
    'हिन्दी': 'Hindi',
    'हिंदी': 'Hindi',
    malayalam: 'Malayalam',
    'മലയാളം': 'Malayalam',
    kannada: 'Kannada',
    'ಕನ್ನಡ': 'Kannada',
    bengali: 'Bengali',
    'বাংলা': 'Bengali',
    punjabi: 'Punjabi',
    'ਪੰਜਾਬੀ': 'Punjabi',
    marathi: 'Marathi',
    'मराठी': 'Marathi',
    gujarati: 'Gujarati',
    'ગુજરાતી': 'Gujarati',
    odia: 'Odia',
    'ଓଡ଼ିଆ': 'Odia',
    urdu: 'Urdu',
    'اردو': 'Urdu',
    english: 'English',
    'mixed': 'Mixed',
  };
  return map[lower] ?? v;
}

/** Normalizes a list of language values in place of the draft. */
export function normalizeDraftLanguages(draft: ImportDraft): ImportDraft {
  const raw = draft.languages ?? (draft.language ? [draft.language] : []);
  const normalized = raw.map((l) => normalizeLanguage(l)).filter(Boolean) as string[];
  if (normalized.length === 0) return draft;
  const set = Array.from(new Set(normalized));
  return { ...draft, languages: set, language: set[0] };
}

function buildDuplicate(by: ExistingSongRef, reason: DuplicateReason): DuplicateInfo {
  return {
    existingSongId: by.id,
    existingTitle: by.title,
    existingMovie: by.movie,
    reason,
  };
}

/**
 * Detects whether a draft duplicates an existing song.
 * Checks, in priority order:
 *   1. exact file hash
 *   2. normalized title (+ movie when known)
 *   3. provider (MusicBrainz) id when available
 * Returns null when no match is found.
 */
export function detectDuplicate(draft: ImportDraft, existing: ExistingSongRef[]): DuplicateInfo | null {
  if (existing.length === 0) return null;

  if (draft.fileHash) {
    const byHash = existing.find((s) => s.fileHash && s.fileHash === draft.fileHash);
    if (byHash) return buildDuplicate(byHash, 'hash');
  }

  const title = normalizeText(draft.title);
  if (title) {
    const movie = normalizeText(draft.movie);
    const byTitleMovie = existing.find((s) => {
      if (normalizeText(s.title) !== title) return false;
      if (!movie) return true;
      return normalizeText(s.movie) === movie;
    });
    if (byTitleMovie) return buildDuplicate(byTitleMovie, 'title-movie');
  }

  if (draft.providerId) {
    const byProvider = existing.find((s) => s.providerId && s.providerId === draft.providerId);
    if (byProvider) return buildDuplicate(byProvider, 'provider-id');
  }

  return null;
}

/** Maps app Song values to the lightweight ExistingSongRef shape. */
export function toExistingSongRefs(
  songs: Array<{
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
  }>
): ExistingSongRef[] {
  return songs.map((s) => ({
    id: s.id,
    title: s.title,
    movie: s.movie,
    album: s.album,
    languages: s.languages,
    musicDirectors: s.musicDirectors,
    singers: s.singers,
    genre: s.genre,
    year: s.year,
    fileHash: s.fileHash,
    providerId: s.providerId,
  }));
}
