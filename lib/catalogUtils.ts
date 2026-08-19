import { Song, ActiveFilter, FilterDimension } from '@/types/music';

// ─────────────────────────────────────────────────────────────────────────────
// Derive unique values for each dimension from the catalog
// ─────────────────────────────────────────────────────────────────────────────

function unique(arr: (string | undefined | null)[]): string[] {
  const seen = new Set<string>();
  return arr.filter((v): v is string => {
    if (!v || seen.has(v)) return false;
    seen.add(v);
    return true;
  }).sort((a, b) => a.localeCompare(b));
}

export function getLanguages(songs: Song[]): string[] {
  return unique(songs.flatMap((s) => s.languages ?? (s.language ? [s.language] : [])));
}

export function getMusicDirectors(songs: Song[]): string[] {
  return unique(songs.flatMap((s) => s.musicDirectors ?? []));
}

export function getHeroes(songs: Song[]): string[] {
  return unique(songs.flatMap((s) => s.heroes ?? []));
}

export function getHeroines(songs: Song[]): string[] {
  return unique(songs.flatMap((s) => s.heroines ?? []));
}

export function getSingers(songs: Song[]): string[] {
  return unique(songs.flatMap((s) => s.singers ?? []));
}

export function getLyricists(songs: Song[]): string[] {
  return unique(songs.flatMap((s) => s.lyricists ?? []));
}

export function getArtists(songs: Song[]): string[] {
  return unique(songs.flatMap((s) => [
    ...(s.musicDirectors ?? []),
    ...(s.singers ?? []),
    ...(s.heroes ?? []),
    ...(s.heroines ?? []),
    ...(s.lyricists ?? []),
  ]));
}

export function getMovies(songs: Song[]): string[] {
  return unique(songs.map((s) => s.movie).filter(Boolean) as string[]);
}

export function getYears(songs: Song[]): number[] {
  const seen = new Set<number>();
  const years: number[] = [];
  for (const s of songs) {
    if (typeof s.year === 'number' && !seen.has(s.year)) {
      seen.add(s.year);
      years.push(s.year);
    }
  }
  return years.sort((a, b) => b - a);
}

export function getGenres(songs: Song[]): string[] {
  return unique(songs.map((s) => s.genre).filter(Boolean) as string[]);
}

// ─────────────────────────────────────────────────────────────────────────────
// Check if a song matches a single filter
// ─────────────────────────────────────────────────────────────────────────────

function songMatchesFilter(song: Song, filter: ActiveFilter): boolean {
  const val = filter.value.toLowerCase().trim();
  switch (filter.dimension) {
    case 'language':
      return (
        (song.languages ?? (song.language ? [song.language] : []))
          .some((l) => l.toLowerCase() === val)
      );
    case 'musicDirector':
      return (song.musicDirectors ?? []).some((d) => d.toLowerCase() === val);
    case 'hero':
      return (song.heroes ?? []).some((h) => h.toLowerCase() === val);
    case 'heroine':
      return (song.heroines ?? []).some((h) => h.toLowerCase() === val);
    case 'singer':
      return (song.singers ?? []).some((s) => s.toLowerCase() === val);
    case 'lyricist':
      return (song.lyricists ?? []).some((l) => l.toLowerCase() === val);
    case 'artist':
      return [
        ...(song.musicDirectors ?? []),
        ...(song.singers ?? []),
        ...(song.heroes ?? []),
        ...(song.heroines ?? []),
        ...(song.lyricists ?? []),
      ].some((a) => a.toLowerCase() === val);
    case 'movie':
      return (song.movie ?? '').toLowerCase() === val;
    case 'year':
      return String(song.year) === filter.value;
    case 'genre':
      return (song.genre ?? '').toLowerCase() === val;
    default:
      return true;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Filter songs by ALL active filters (AND logic)
// ─────────────────────────────────────────────────────────────────────────────

export function filterSongs(songs: Song[], filters: ActiveFilter[]): Song[] {
  if (!filters.length) return songs;
  return songs.filter((song) => filters.every((f) => songMatchesFilter(song, f)));
}

// ─────────────────────────────────────────────────────────────────────────────
// Search across ALL metadata fields
// ─────────────────────────────────────────────────────────────────────────────

export function searchSongs(songs: Song[], rawQuery: string): Song[] {
  const query = rawQuery.toLowerCase().trim();
  if (!query) return songs;

  return songs.filter((song) => {
    const searchable = [
      song.title,
      song.movie,
      song.language,
      ...(song.languages ?? []),
      ...(song.musicDirectors ?? []),
      ...(song.heroes ?? []),
      ...(song.heroines ?? []),
      ...(song.singers ?? []),
      ...(song.lyricists ?? []),
      song.album,
      song.genre,
      song.year != null ? String(song.year) : undefined,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return searchable.includes(query);
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Toggle a filter (add if not present, remove if already active)
// ─────────────────────────────────────────────────────────────────────────────

export function toggleFilter(
  filters: ActiveFilter[],
  dimension: FilterDimension,
  value: string
): ActiveFilter[] {
  const exists = filters.some(
    (f) => f.dimension === dimension && f.value.toLowerCase() === value.toLowerCase()
  );
  if (exists) {
    return filters.filter(
      (f) => !(f.dimension === dimension && f.value.toLowerCase() === value.toLowerCase())
    );
  }
  return [...filters, { dimension, value }];
}

export function removeFilter(filters: ActiveFilter[], dimension: FilterDimension, value: string): ActiveFilter[] {
  return filters.filter(
    (f) => !(f.dimension === dimension && f.value.toLowerCase() === value.toLowerCase())
  );
}

export function clearFilters(): ActiveFilter[] {
  return [];
}

// ─────────────────────────────────────────────────────────────────────────────
// Get a human-readable label for a filter dimension
// ─────────────────────────────────────────────────────────────────────────────

export function dimensionLabel(dimension: FilterDimension): string {
  const labels: Record<FilterDimension, string> = {
    language:      'Language',
    musicDirector: 'Music Director',
    hero:          'Hero',
    heroine:       'Heroine',
    singer:        'Singer',
    lyricist:      'Lyricist',
    artist:        'Artist',
    movie:         'Movie',
    year:          'Year',
    genre:         'Genre',
  };
  return labels[dimension] ?? dimension;
}

// ─────────────────────────────────────────────────────────────────────────────
// Get color accent from primary language
// ─────────────────────────────────────────────────────────────────────────────

import { LANGUAGE_ACCENTS } from '@/data/mockSongs';

export function getAccentForSong(song: Song): string {
  const lang = song.language ?? (song.languages?.[0] ?? '');
  return LANGUAGE_ACCENTS[lang] ?? song.colorAccent ?? '#6366f1';
}

// ─────────────────────────────────────────────────────────────────────────────
// Get dimension values present in filtered catalog (for "drill down" UX)
// ─────────────────────────────────────────────────────────────────────────────

export function getCatalogStats(songs: Song[]) {
  return {
    total: songs.length,
    languages: getLanguages(songs).length,
    musicDirectors: getMusicDirectors(songs).length,
    movies: getMovies(songs).length,
    heroes: getHeroes(songs).length,
    singers: getSingers(songs).length,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Get primary display artist line for a song
// ─────────────────────────────────────────────────────────────────────────────

export function getSongArtistLine(song: Song): string {
  const parts: string[] = [];
  if (song.singers?.length) parts.push(song.singers.slice(0, 2).join(', '));
  if (song.musicDirectors?.length) {
    const dirs = song.musicDirectors.slice(0, 1).join(', ');
    if (parts.length === 0) parts.push(dirs);
    else parts.push(`Music: ${dirs}`);
  }
  return parts.join(' • ') || 'Unknown Artist';
}

export function getSongSubtitleLine(song: Song): string {
  const parts: string[] = [];
  if (song.movie) parts.push(song.movie);
  if (song.year) parts.push(String(song.year));
  if (song.language) parts.push(song.language);
  return parts.join(' • ');
}

// ─────────────────────────────────────────────────────────────────────────────
// Artwork fallback order: song artwork → movie artwork → artist artwork → none
// ─────────────────────────────────────────────────────────────────────────────

export function getArtworkForSong(song: Song, allSongs: Song[] = []): string | undefined {
  if (song.artworkUrl) return song.artworkUrl;

  const fallback = (matchFn: (other: Song) => boolean): string | undefined => {
    if (!allSongs.length) return undefined;
    const other = allSongs.find((s) => s.id !== song.id && !!s.artworkUrl && matchFn(s));
    return other?.artworkUrl;
  };

  if (song.movie) {
    const movieArt = fallback((s) => (s.movie ?? '').toLowerCase() === song.movie!.toLowerCase());
    if (movieArt) return movieArt;
  }

  const people = [
    ...(song.musicDirectors ?? []),
    ...(song.singers ?? []),
    ...(song.heroes ?? []),
    ...(song.heroines ?? []),
    ...(song.lyricists ?? []),
  ];
  for (const person of people) {
    const art = fallback((s) =>
      [...(s.musicDirectors ?? []), ...(s.singers ?? []), ...(s.heroes ?? []), ...(s.heroines ?? []), ...(s.lyricists ?? [])]
        .some((p) => p.toLowerCase() === person.toLowerCase())
    );
    if (art) return art;
  }

  return undefined;
}
