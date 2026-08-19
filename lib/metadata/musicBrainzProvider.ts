// MusicBrainz metadata provider (official public API, no key required).

export interface MusicBrainzRelease {
  id: string;
  title: string;
  date?: string;
  country?: string;
  'release-group'?: { id: string; title?: string; 'primary-type'?: string };
  'text-representation'?: { language?: string; script?: string };
}

export interface MusicBrainzRecording {
  id: string;
  title?: string;
  score?: number;
  length?: number;
  'artist-credit'?: { name?: string; joinphrase?: string; artist?: { id?: string; name?: string } }[];
  releases?: MusicBrainzRelease[];
}

const API = 'https://musicbrainz.org/ws/2';
const USER_AGENT = 'RandomRadio/1.0 (https://localhost; music metadata resolver for personal library)';

// MusicBrainz asks clients to throttle to ~1 request/second.
let lastRequestAt = 0;
async function throttledFetch(url: string): Promise<any> {
  const wait = Math.max(0, lastRequestAt + 1100 - Date.now());
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastRequestAt = Date.now();
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
  if (!res.ok) {
    if (res.status === 429 || res.status === 503) {
      await new Promise((r) => setTimeout(r, 2000));
      return throttledFetch(url);
    }
    return null;
  }
  return res.json();
}

function escapeQuery(value: string): string {
  return value.replace(/"/g, '');
}

export function artistCreditNames(recording: MusicBrainzRecording): string[] {
  const names: string[] = [];
  for (const credit of recording['artist-credit'] ?? []) {
    const name = (credit.name ?? credit.artist?.name ?? '').trim();
    if (name && !names.some((n) => n.toLowerCase() === name.toLowerCase())) {
      names.push(name);
    }
  }
  return names;
}

/** First best release (prefer IN country, then earliest date). */
export function bestRelease(recording: MusicBrainzRecording): MusicBrainzRelease | undefined {
  const releases = recording.releases ?? [];
  if (releases.length === 0) return undefined;
  const scored = releases
    .map((r) => {
      const year = r.date ? parseInt(r.date.slice(0, 4), 10) : 0;
      const score = (r.country === 'IN' ? 2 : 0) + (year ? Math.min(year, 2025) / 100 : 0);
      return { r, score };
    })
    .sort((a, b) => b.score - a.score);
  return scored[0].r;
}

/** Release-group title — for film soundtracks this is usually the movie name. */
export function releaseGroupTitle(release: MusicBrainzRelease | undefined): string | undefined {
  return release?.['release-group']?.title?.trim() || undefined;
}

export async function searchRecording(title: string, artist?: string): Promise<MusicBrainzRecording[]> {
  const queryParts: string[] = [`recording:"${escapeQuery(title)}"`];
  if (artist) queryParts.push(`AND artist:"${escapeQuery(artist)}"`);
  const url = `${API}/recording/?query=${encodeURIComponent(queryParts.join(' '))}&fmt=json&limit=10`;
  const json = await throttledFetch(url);
  if (!json?.recordings) return [];
  return json.recordings as MusicBrainzRecording[];
}

export async function lookupRecording(recordingId: string): Promise<MusicBrainzRecording | null> {
  const url = `${API}/recording/${encodeURIComponent(recordingId)}?inc=releases+release-groups+artist-credits&fmt=json`;
  const json = await throttledFetch(url);
  return json?.id ? (json as MusicBrainzRecording) : null;
}

/**
 * Search + enrich the best matching recording. Returns null when nothing
 * plausible matches the title.
 */
export async function findRecording(title: string, artist?: string): Promise<MusicBrainzRecording | null> {
  let recordings = await searchRecording(title, artist);
  if (recordings.length === 0 && artist) {
    recordings = await searchRecording(title);
  }
  if (recordings.length === 0) return null;

  const normalized = (s?: string) => (s ?? '').toLowerCase().trim();
  const target = normalized(title);

  // Prefer exact title match with a high score.
  const exact =
    recordings.find((r) => normalized(r.title) === target && (r.score ?? 0) >= 60) ?? recordings[0];
  if (!exact?.id) return null;

  const detailed = await lookupRecording(exact.id);
  return detailed ?? exact;
}