// TMDB movie metadata provider — optional (requires TMDB_API_KEY).
// Provides the movie title, year, language and cast (hero / heroine).
// When the key is absent this provider is skipped gracefully.

const TMDB_API_KEY = process.env.TMDB_API_KEY;
export const isTMDBConfigured = Boolean(TMDB_API_KEY);

const BASE = 'https://api.themoviedb.org/3';

export interface TMDBCastMember {
  name?: string;
  gender?: number; // 0 unknown, 1 female, 2 male
  order?: number;
}

export interface TMDBMovieResult {
  id: number;
  title?: string;
  original_language?: string;
  release_date?: string;
  poster_path?: string | null;
  credits?: { cast?: TMDBCastMember[] };
}

async function tmdbFetch(path: string): Promise<any | null> {
  if (!TMDB_API_KEY) return null;
  try {
    const res = await fetch(`${BASE}${path}`, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    return res.json();
  } catch (e) {
    return null;
  }
}

/**
 * Search for a movie and pick the best match by title similarity (and year,
 * when known). Returns the matched movie with credits included.
 */
export async function searchMovie(
  title: string,
  year?: number
): Promise<TMDBMovieResult | null> {
  if (!isTMDBConfigured || !title.trim()) return null;

  const params = new URLSearchParams({ query: title.trim(), include_adult: 'false' });
  if (year) params.set('year', String(year));

  const json = await tmdbFetch(`/search/movie?${params.toString()}`);
  const results: TMDBMovieResult[] = json?.results ?? [];
  if (results.length === 0) return null;

  const norm = (s?: string) => (s ?? '').toLowerCase().trim();
  const target = norm(title);

  let best = results[0];
  let bestScore = -1;
  for (const r of results) {
    let score = 0;
    const rt = norm(r.title);
    if (rt === target) score += 3;
    else if (rt.includes(target) || target.includes(rt)) score += 1;
    if (year && r.release_date && r.release_date.startsWith(String(year))) score += 1;
    if (score > bestScore) {
      bestScore = score;
      best = r;
    }
  }

  const details = await tmdbFetch(`/movie/${best.id}?append_to_response=credits`);
  return details ?? best;
}

export function heroFromCredits(movie: TMDBMovieResult | null): string | undefined {
  return personFromCredits(movie, (g) => g === 2);
}

export function heroineFromCredits(movie: TMDBMovieResult | null): string | undefined {
  return personFromCredits(movie, (g) => g === 1);
}

function personFromCredits(
  movie: TMDBMovieResult | null,
  matchGender: (g: number | undefined) => boolean
): string | undefined {
  const cast = movie?.credits?.cast ?? [];
  const found = cast.find((c) => matchGender(c.gender) && (c.name ?? '').trim());
  return found?.name?.trim() || undefined;
}

export function tmdbPosterUrl(posterPath?: string | null): string | undefined {
  if (!posterPath) return undefined;
  return `https://image.tmdb.org/t/p/w500${posterPath}`;
}