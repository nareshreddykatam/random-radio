// Pure metadata-mapping helpers shared by the single-song and bulk upload flows.
// No runtime imports outside this package so the Node test runner can load it.
import type { ResolveResult } from '../metadata/types.ts';
import type { ExistingSongRef, ImportDraft, ImportItem, SongPayload, EmbeddedAudio } from './types.ts';

/** Mirrors lib/metadata.ts slugify/buildSongId (kept pure for Node tests). */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildSongIdPure(draft: Pick<ImportDraft, 'title'> & { movie?: string }): string {
  const base = slugify(draft.title || '') || `song-${Date.now()}`;
  if (draft.movie) return `${base}-${slugify(draft.movie)}`.slice(0, 80);
  return base;
}

function titleFromFileName(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, '').trim() || 'Untitled';
}

/** Builds the editable draft from the resolver result, embedded tags, and filename. */
export function buildDraftFromResolution(
  resolution: ResolveResult | null,
  embedded: EmbeddedAudio,
  fileName: string
): ImportDraft {
  const draft: ImportDraft = {};
  const r = resolution?.metadata;

  if (r?.title?.value) draft.title = r.title.value;
  if (r?.movie?.value) draft.movie = r.movie.value;
  if (r?.album?.value) draft.album = r.album.value;
  if (r?.languages?.value?.length) {
    draft.languages = r.languages.value;
    draft.language = r.languages.value[0];
  }
  if (r?.musicDirectors?.value?.length) draft.musicDirectors = r.musicDirectors.value;
  if (r?.heroes?.value?.length) draft.heroes = r.heroes.value;
  if (r?.heroines?.value?.length) draft.heroines = r.heroines.value;
  if (r?.singers?.value?.length) draft.singers = r.singers.value;
  if (r?.lyricists?.value?.length) draft.lyricists = r.lyricists.value;
  if (r?.genre?.value) draft.genre = r.genre.value;
  if (r?.year) draft.year = r.year.value;
  if (r?.duration) draft.duration = r.duration;
  if (r?.providerIds?.musicBrainz) draft.providerId = r.providerIds.musicBrainz;

  // Fill anything still missing from embedded tags.
  if (!draft.title && embedded.title) draft.title = embedded.title;
  if (!draft.album && embedded.album) draft.album = embedded.album;
  if (!draft.singers?.length && embedded.singers?.length) draft.singers = embedded.singers;
  if (!draft.musicDirectors?.length && embedded.composer) draft.musicDirectors = [embedded.composer];
  if (!draft.genre && embedded.genre) draft.genre = embedded.genre;
  if (!draft.year && embedded.year) draft.year = embedded.year;
  if (!draft.duration && embedded.duration) draft.duration = embedded.duration;

  // Last resort: filename-derived title.
  if (!draft.title) {
    draft.title = titleFromFileName(fileName);
  }

  return draft;
}

/**
 * Fills missing metadata from the closest existing library entry (by exact
 * title+movie, then by movie). Never invents data — only reuses the user's own.
 */
export function suggestFromLibrary(draft: ImportDraft, existing: ExistingSongRef[]): ImportDraft {
  const result = { ...draft };
  if (existing.length === 0) return result;

  const title = (result.title || '').toLowerCase().trim();
  const movie = (result.movie || '').toLowerCase().trim();

  const byTitleMovie = (s: ExistingSongRef) => {
    const st = s.title.toLowerCase().trim() === title;
    const sm = (s.movie ?? '').toLowerCase().trim() === movie;
    return title && movie ? st && sm : st;
  };
  let match = existing.find(byTitleMovie) ?? null;

  if (!match && movie) {
    match = existing.find((s) => (s.movie ?? '').toLowerCase().trim() === movie) ?? null;
  }

  if (!match) return result;

  if (!result.movie) result.movie = match.movie;
  if (!result.album) result.album = match.album;
  if (!result.languages?.length && match.languages?.length) {
    result.languages = [...match.languages];
    result.language = match.languages[0];
  }
  if (!result.singers?.length && match.singers?.length) result.singers = [...match.singers];
  if (!result.musicDirectors?.length && match.musicDirectors?.length) {
    result.musicDirectors = [...match.musicDirectors];
  }
  if (!result.genre) result.genre = match.genre;
  if (!result.year) result.year = match.year;

  return result;
}

/** Decides whether analysis produced a confident identification. */
export function decideStatus(
  resolution: ResolveResult | null,
  draft: ImportDraft | undefined
): 'identified' | 'needs-review' {
  if (!draft?.title?.trim()) return 'needs-review';
  if (resolution?.metadata?.identified) return 'identified';
  return 'needs-review';
}

/**
 * Builds the fully-shaped song payload that gets persisted. Only defined
 * optional fields are included — no `undefined` values ever reach storage
 * (the Firestore layer also sanitizes as a second line of defense).
 */
export function buildSongPayload(item: ImportItem, urls: { audioUrl: string; artworkUrl?: string }): SongPayload {
  const d = item.draft ?? {};
  const now = new Date().toISOString();

  const payload: SongPayload = {
    id: item.uploadedSongId ?? buildSongIdPure({ title: d.title ?? item.fileName, movie: d.movie }),
    title: (d.title ?? titleFromFileName(item.fileName)).trim() || 'Untitled',
    audioUrl: urls.audioUrl,
    isCustom: true,
    createdAt: now,
    updatedAt: now,
  };

  if (d.movie) payload.movie = d.movie.trim();
  if (d.album) payload.album = d.album.trim();
  if (d.languages?.length) {
    payload.languages = d.languages;
    payload.language = d.languages[0];
  } else if (d.language) {
    payload.languages = [d.language];
    payload.language = d.language;
  }
  if (d.musicDirectors?.length) payload.musicDirectors = d.musicDirectors;
  if (d.heroes?.length) payload.heroes = d.heroes;
  if (d.heroines?.length) payload.heroines = d.heroines;
  if (d.singers?.length) payload.singers = d.singers;
  if (d.lyricists?.length) payload.lyricists = d.lyricists;
  if (d.genre) payload.genre = d.genre.trim();
  if (d.year) payload.year = d.year;
  if (d.duration) payload.duration = d.duration;
  if (d.colorAccent) payload.colorAccent = d.colorAccent;
  if (item.fileHash) payload.fileHash = item.fileHash;
  if (d.providerId) payload.providerId = d.providerId;
  if (urls.artworkUrl) payload.artworkUrl = urls.artworkUrl;

  return payload;
}

/** Compute a summary across items. */
export function computeSummary(items: ImportItem[]): {
  total: number;
  identified: number;
  needsReview: number;
  duplicates: number;
  uploaded: number;
  failed: number;
  skipped: number;
  pending: number;
} {
  const s = { total: items.length, identified: 0, needsReview: 0, duplicates: 0, uploaded: 0, failed: 0, skipped: 0, pending: 0 };
  for (const it of items) {
    switch (it.status) {
      case 'identified':
      case 'ready':
        s.identified++;
        break;
      case 'needs-review':
        s.needsReview++;
        break;
      case 'duplicate':
        s.duplicates++;
        break;
      case 'uploaded':
        s.uploaded++;
        break;
      case 'failed':
        s.failed++;
        break;
      case 'pending':
      case 'uploading':
        s.pending++;
        break;
      default:
        break;
    }
  }
  return s;
}
