// Orchestrates all metadata providers into a single, confidence-scored result.
//
// Priority chain:
//   1. embedded audio tags         (highest trust for title/album/artist)
//   2. filename parsing            (used when tags are missing/partial)
//   3. MusicBrainz                 (title/album/movie/language/singers, cover art)
//   4. iTunes Search               (cross-check + artwork fallback)
//   5. TMDB movie metadata         (movie/year/language + hero/heroine, poster)
//   6. cross-check & score         (agreement between providers boosts confidence)
//
// Nothing is invented: every field keeps its source and confidence, and fields
// the providers cannot confirm stay empty (the UI lets the user confirm/edit).

import { ResolveInput, ResolveResult, ResolvedMetadata, ResolvedField, ArtworkCandidate } from './types';
import { languageNameFromCode } from './languages';
import { findRecording, bestRelease, releaseGroupTitle, artistCreditNames } from './musicBrainzProvider';
import { fetchCoverArt } from './coverArtProvider';
import { searchITunes, movieFromCollectionName, largeArtworkUrl, downloadArtwork, iTunesResult } from './itunesProvider';
import { searchMovie, heroFromCredits, heroineFromCredits, tmdbPosterUrl } from './movieMetadataProvider';

const norm = (s?: string) => (s ?? '').toLowerCase().trim();

// ─── Filename candidates ──────────────────────────────────────────────────────

interface FileNamePair {
  title: string;
  movie?: string;
  artist?: string;
}

function parseFileNamePairs(fileName?: string): FileNamePair[] {
  if (!fileName) return [];
  const clean = fileName.replace(/\.[^/.]+$/, '').trim();
  if (!clean) return [];

  const pairs: FileNamePair[] = [];

  // "Title (Movie)" / "Title [Movie]"
  const paren = clean.match(/^(.+?)\s*[\(\[](.+?)[\)\]]$/);
  if (paren) {
    pairs.push({ title: paren[1].trim(), movie: paren[2].trim() });
    return pairs;
  }

  // "Title - Rest" split
  const parts = clean.split(/[-–—]/).map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const [first, second] = [parts[0], parts.slice(1).join(' ')];
    // "Artist - Song" (first looks like a person's name)
    pairs.push({ title: first, movie: second, artist: undefined });
    pairs.push({ title: second, movie: first, artist: first });
    return pairs;
  }

  // "Title_Movie" style
  const us = clean.split('_').map((s) => s.trim()).filter(Boolean);
  if (us.length >= 2) {
    pairs.push({ title: us[0], movie: us.slice(1).join(' ') });
    return pairs;
  }

  // "Title (2013)"
  const year = clean.match(/^(.+?)\s*[\(\[]?(\d{4})[\)\]]?$/);
  if (year) {
    pairs.push({ title: year[1].trim() });
    return pairs;
  }

  pairs.push({ title: clean });
  return pairs;
}

// ─── Confidence helpers ───────────────────────────────────────────────────────

interface Candidate<T> {
  value: T;
  confidence: number;
  source: string;
}

function pickBest<T>(candidates: Candidate<T>[]): ResolvedField<T> | undefined {
  const present = candidates.filter((c) => c.value !== undefined && c.value !== null && c.value !== '');
  if (present.length === 0) return undefined;

  present.sort((a, b) => b.confidence - a.confidence);
  const best = present[0];

  // Agreement boost: if a second, independent source agrees, raise confidence.
  const agree = (a: T, b: T): boolean => {
    if (Array.isArray(a) && Array.isArray(b)) {
      const na = (a as string[]).map(norm).join('|');
      const nb = (b as string[]).map(norm).join('|');
      return na === nb;
    }
    return norm(String(a)) === norm(String(b));
  };
  let confidence = best.confidence;
  let agreeing = 0;
  for (const c of present.slice(1)) {
    if (agree(c.value, best.value)) agreeing++;
  }
  if (agreeing >= 1) confidence = Math.min(0.99, confidence + 0.04);

  return { value: best.value, confidence, source: best.source };
}

function asList(v?: string | string[]): string[] {
  if (!v) return [];
  return Array.isArray(v) ? v : [v];
}

// ─── Main resolver ────────────────────────────────────────────────────────────

export async function resolveMetadata(input: ResolveInput): Promise<ResolveResult> {
  const sourcesUsed = new Set<string>();
  const embedded = input.embedded ?? {};

  const embeddedTitle = embedded.title?.trim();
  const embeddedArtist = embedded.artist?.trim() || embedded.artists?.[0]?.trim();
  const embeddedArtists = (embedded.artists ?? (embedded.artist ? [embedded.artist] : []))
    .map((s) => s.trim())
    .filter(Boolean);

  // 1 + 2. Pick working title/artist/movie: embedded tags win; otherwise use
  //        the filename candidate that iTunes confirms best.
  const pairs = parseFileNamePairs(input.fileName);

  let workingTitle = embeddedTitle;
  let workingArtist = embeddedArtist;
  let workingMovie = undefined as string | undefined;

  if (!workingTitle && pairs.length > 0) {
    const scored: { pair: FileNamePair; score: number }[] = [];
    for (const pair of pairs) {
      let score = 0;
      const results = await searchITunes(`${pair.title} ${pair.artist ?? ''}`.trim(), 5);
      const exact = results.find((r) => norm(r.trackName) === norm(pair.title));
      if (exact) score = 1;
      else if (results.some((r) => norm(r.trackName)?.includes(norm(pair.title)) || norm(pair.title).includes(norm(r.trackName)))) score = 0.5;
      scored.push({ pair, score });
    }
    scored.sort((a, b) => b.score - a.score);
    const chosen = scored[0];
    workingTitle = chosen.pair.title;
    workingMovie = chosen.pair.movie;
    if (chosen.score >= 0.5) sourcesUsed.add('itunes');
  }
  if (embeddedTitle) sourcesUsed.add('embedded');
  if (pairs.length > 0 && !workingTitle) sourcesUsed.add('filename');

  const metadata: ResolvedMetadata = {
    identified: false,
    overallConfidence: 0,
    sourcesUsed: [],
    duration: input.duration,
  };

  if (!workingTitle) {
    return { metadata, artwork: null, input };
  }

  // 3. MusicBrainz.
  let mb: Awaited<ReturnType<typeof findRecording>> = null;
  try {
    mb = await findRecording(workingTitle, workingArtist);
    if (mb) sourcesUsed.add('musicbrainz');
  } catch (e) {
    mb = null;
  }
  const mbRelease = mb ? bestRelease(mb) : undefined;

  // 4. iTunes cross-check.
  let itunes: iTunesResult | undefined;
  try {
    const results = await searchITunes(`${workingTitle} ${workingArtist ?? ''}`.trim(), 8);
    itunes =
      results.find((r) => norm(r.trackName) === norm(workingTitle)) ??
      results.find((r) => norm(r.trackName)?.includes(norm(workingTitle)) || norm(workingTitle).includes(norm(r.trackName)));
    if (itunes) sourcesUsed.add('itunes');
  } catch (e) {
    itunes = undefined;
  }

  // 5. TMDB movie metadata.
  const movieTitle =
    workingMovie ??
    (mbRelease ? releaseGroupTitle(mbRelease) : undefined) ??
    (itunes ? movieFromCollectionName(itunes.collectionName) : undefined);
  const yearHint =
    (mbRelease?.date ? parseInt(mbRelease.date.slice(0, 4), 10) : undefined) ??
    (itunes?.releaseDate ? parseInt(itunes.releaseDate.slice(0, 4), 10) : undefined) ??
    embedded.year;
  let tmdb: Awaited<ReturnType<typeof searchMovie>> = null;
  if (movieTitle) {
    try {
      tmdb = await searchMovie(movieTitle, yearHint);
      if (tmdb) sourcesUsed.add('tmdb');
    } catch (e) {
      tmdb = null;
    }
  }

  // 6. Build every field with per-source confidence.
  metadata.providerIds = mb?.id ? { musicBrainz: mb.id } : undefined;

  const mbTitle = mb?.title?.trim();
  const itTitle = itunes?.trackName?.trim();
  metadata.title = pickBest<string>([
    embeddedTitle ? { value: embeddedTitle, confidence: 0.98, source: 'embedded' } : undefined,
    mbTitle ? { value: mbTitle, confidence: 0.95, source: 'musicbrainz' } : undefined,
    itTitle ? { value: itTitle, confidence: 0.9, source: 'itunes' } : undefined,
    pairs[0] ? { value: pairs[0].title, confidence: 0.6, source: 'filename' } : undefined,
  ].filter(Boolean) as Candidate<string>[]);

  const mbMovie = mbRelease ? releaseGroupTitle(mbRelease) : undefined;
  const itMovie = itunes ? movieFromCollectionName(itunes.collectionName) : undefined;
  const tmMovie = tmdb?.title?.trim();
  metadata.movie = pickBest<string>([
    tmMovie ? { value: tmMovie, confidence: 0.95, source: 'tmdb' } : undefined,
    mbMovie ? { value: mbMovie, confidence: 0.9, source: 'musicbrainz' } : undefined,
    itMovie ? { value: itMovie, confidence: 0.85, source: 'itunes' } : undefined,
    workingMovie ? { value: workingMovie, confidence: 0.6, source: 'filename' } : undefined,
  ].filter(Boolean) as Candidate<string>[]);

  const mbAlbum = mbRelease?.title?.trim();
  const itAlbum = itunes?.collectionName?.trim();
  metadata.album = pickBest<string>([
    embedded.album?.trim() ? { value: embedded.album.trim(), confidence: 0.95, source: 'embedded' } : undefined,
    mbAlbum ? { value: mbAlbum, confidence: 0.9, source: 'musicbrainz' } : undefined,
    itAlbum ? { value: itAlbum, confidence: 0.85, source: 'itunes' } : undefined,
  ].filter(Boolean) as Candidate<string>[]);

  const mbLang = mbRelease?.['text-representation']?.language;
  const tmdbLang = tmdb?.original_language;
  const langs = new Set<string>();
  if (languageNameFromCode(mbLang)) langs.add(languageNameFromCode(mbLang)!);
  if (languageNameFromCode(tmdbLang)) langs.add(languageNameFromCode(tmdbLang)!);
  const langCandidates: Candidate<string[]>[] = [];
  if (languageNameFromCode(mbLang)) langCandidates.push({ value: [languageNameFromCode(mbLang)!], confidence: 0.92, source: 'musicbrainz' });
  if (languageNameFromCode(tmdbLang)) langCandidates.push({ value: [languageNameFromCode(tmdbLang)!], confidence: 0.95, source: 'tmdb' });
  metadata.languages = pickBest<string[]>(langCandidates);

  const mbArtists = mb ? artistCreditNames(mb) : [];
  const itArtist = itunes?.artistName?.trim();
  metadata.singers = pickBest<string[]>([
    embeddedArtists.length ? { value: embeddedArtists, confidence: 0.97, source: 'embedded' } : undefined,
    mbArtists.length ? { value: mbArtists, confidence: 0.85, source: 'musicbrainz' } : undefined,
    itArtist ? { value: [itArtist], confidence: 0.8, source: 'itunes' } : undefined,
  ].filter(Boolean) as Candidate<string[]>[]);

  const directorCandidates: Candidate<string[]>[] = [];
  if (embedded.composer?.trim()) {
    directorCandidates.push({ value: [embedded.composer.trim()], confidence: 0.85, source: 'embedded' });
  }
  if (embedded.albumArtist?.trim()) {
    directorCandidates.push({ value: [embedded.albumArtist.trim()], confidence: 0.75, source: 'embedded' });
  }
  if (
    embeddedArtists.length === 1 &&
    mbArtists.length === 1 &&
    norm(embeddedArtists[0]) === norm(mbArtists[0])
  ) {
    directorCandidates.push({ value: [embeddedArtists[0]], confidence: 0.65, source: 'musicbrainz' });
  }
  metadata.musicDirectors = pickBest<string[]>(directorCandidates);

  const hero = heroFromCredits(tmdb);
  const heroine = heroineFromCredits(tmdb);
  if (hero) metadata.heroes = { value: [hero], confidence: 0.9, source: 'tmdb' };
  if (heroine) metadata.heroines = { value: [heroine], confidence: 0.9, source: 'tmdb' };

  if (embedded.lyricist?.trim()) {
    metadata.lyricists = { value: asList(embedded.lyricist).map((s) => s.trim()).filter(Boolean), confidence: 0.85, source: 'embedded' };
  }

  const itGenre = itunes?.primaryGenreName?.trim();
  metadata.genre = pickBest<string>([
    embedded.genre?.trim() ? { value: embedded.genre.trim(), confidence: 0.7, source: 'embedded' } : undefined,
    itGenre ? { value: itGenre, confidence: 0.7, source: 'itunes' } : undefined,
  ].filter(Boolean) as Candidate<string>[]);

  const itYear = itunes?.releaseDate ? parseInt(itunes.releaseDate.slice(0, 4), 10) : undefined;
  const tmYear = tmdb?.release_date ? parseInt(tmdb.release_date.slice(0, 4), 10) : undefined;
  const mbYear = mbRelease?.date ? parseInt(mbRelease.date.slice(0, 4), 10) : undefined;
  metadata.year = pickBest<number>([
    embedded.year ? { value: embedded.year, confidence: 0.85, source: 'embedded' } : undefined,
    tmYear ? { value: tmYear, confidence: 0.95, source: 'tmdb' } : undefined,
    mbYear ? { value: mbYear, confidence: 0.92, source: 'musicbrainz' } : undefined,
    itYear ? { value: itYear, confidence: 0.9, source: 'itunes' } : undefined,
  ].filter(Boolean) as Candidate<number>[]);

  // 6b. Filename movie-conflict rule.
  // When the user's filename names a movie (e.g. "Hukum - Jailer.mp3") and a
  // provider matched a DIFFERENT song that happens to share the title, the
  // provider's derived fields describe the wrong song. Trust the filename hint
  // for the movie and drop the conflicting provider's fields instead of
  // confidently inventing wrong movie/singers/language/year for the user's file.
  if (workingMovie && metadata.movie) {
    const movieFromFilename = norm(workingMovie);
    const resolvedMovie = norm(metadata.movie.value);
    if (resolvedMovie && resolvedMovie !== movieFromFilename) {
      const conflictingSource = metadata.movie.source;
      metadata.movie = { value: workingMovie, confidence: 0.7, source: 'filename' };
      const dropSource = <T,>(f: ResolvedField<T> | undefined): ResolvedField<T> | undefined =>
        f && f.source === conflictingSource ? undefined : f;
      metadata.languages = dropSource(metadata.languages);
      metadata.singers = dropSource(metadata.singers);
      metadata.album = dropSource(metadata.album);
      metadata.year = dropSource(metadata.year);
      metadata.genre = dropSource(metadata.genre);
      metadata.heroes = dropSource(metadata.heroes);
      metadata.heroines = dropSource(metadata.heroines);
      metadata.lyricists = dropSource(metadata.lyricists);
      metadata.musicDirectors = dropSource(metadata.musicDirectors);
      sourcesUsed.add('filename');
    }
  }

  // 7. Overall confidence + identified flag.
  function hasValue(f: ResolvedField<any> | undefined | null): boolean {
    if (!f) return false;
    const v = f.value;
    return (
      v !== undefined &&
      v !== null &&
      v !== '' &&
      !(Array.isArray(v) && v.length === 0)
    );
  }

  const scoredFields = [
    metadata.title,
    metadata.movie,
    metadata.album,
    metadata.languages,
    metadata.musicDirectors,
    metadata.heroes,
    metadata.heroines,
    metadata.singers,
    metadata.lyricists,
    metadata.genre,
    metadata.year,
  ].filter((f): f is NonNullable<typeof f> => hasValue(f));
  const total = scoredFields.reduce((sum, f) => sum + f.confidence, 0);
  metadata.overallConfidence =
    scoredFields.length > 0 ? Number((total / scoredFields.length).toFixed(2)) : 0;
  metadata.identified = Boolean(metadata.title && metadata.title.confidence >= 0.75);

  const order = ['filename', 'embedded', 'musicbrainz', 'itunes', 'tmdb'];
  metadata.sourcesUsed = order.filter((s) => sourcesUsed.has(s));

  // 8. Artwork (best single candidate in priority order).
  const artwork = await resolveArtwork(mb, mbRelease, itunes, tmdb);

  return { metadata, artwork, input };
}

// ─── Artwork resolution ───────────────────────────────────────────────────────

async function resolveArtwork(
  mb: Awaited<ReturnType<typeof findRecording>> | null,
  mbRelease: { id?: string; 'release-group'?: { id?: string } } | undefined,
  itunes: iTunesResult | undefined,
  tmdb: Awaited<ReturnType<typeof searchMovie>> | null
): Promise<ArtworkCandidate | null> {
  // Priority 2: Cover Art Archive (album / release-group artwork).
  if (mb) {
    const releaseId = mbRelease?.id;
    const releaseGroupId = mbRelease?.['release-group']?.id;
    const cover = await fetchCoverArt(releaseId, releaseGroupId);
    if (cover) {
      return { ...cover, priority: 2, source: cover.source };
    }
  }

  // Priority 2 (fallback): iTunes artwork.
  const itunesArt = largeArtworkUrl(itunes?.artworkUrl100);
  if (itunesArt) {
    const downloaded = await downloadArtwork(itunesArt);
    if (downloaded) {
      return { ...downloaded, priority: 2, url: itunesArt, source: 'iTunes (album artwork)' };
    }
  }

  // Priority 3: TMDB movie poster.
  const poster = tmdbPosterUrl(tmdb?.poster_path);
  if (poster) {
    const downloaded = await downloadArtwork(poster);
    if (downloaded) {
      return { ...downloaded, priority: 3, url: poster, source: 'TMDB (movie poster)' };
    }
  }

  return null;
}