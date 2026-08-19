// iTunes Search API — keyless fallback/enrichment provider.

export interface iTunesResult {
  trackName?: string;
  collectionName?: string;
  artistName?: string;
  releaseDate?: string;
  primaryGenreName?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
  trackCount?: number;
}

export async function searchITunes(term: string, limit = 8): Promise<iTunesResult[]> {
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=${limit}&country=IN`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return [];
    const json = await res.json();
    return (json.results ?? []) as iTunesResult[];
  } catch (e) {
    return [];
  }
}

/** iTunes artwork URLs are fixed-size; upscale to 600x600. */
export function largeArtworkUrl(artworkUrl100?: string): string | undefined {
  if (!artworkUrl100) return undefined;
  return artworkUrl100.replace(/100x100bb/, '600x600bb');
}

/**
 * Clean a soundtrack collection name like
 * "Jailer (Original Motion Picture Soundtrack)" → "Jailer".
 */
export function movieFromCollectionName(collectionName?: string): string | undefined {
  if (!collectionName) return undefined;
  const cleaned = collectionName
    .replace(/\([^)]*soundtrack[^)]*\)/i, '')
    .replace(/\([^)]*original motion picture[^)]*\)/i, '')
    .replace(/\[[^\]]*\]/gi, '')
    .replace(/\s*-\s*Original/gi, '')
    .trim();
  return cleaned.length >= 2 ? cleaned : undefined;
}

export async function downloadArtwork(url: string): Promise<{ dataUrl: string; mime: string } | null> {
  try {
    const res = await fetch(url, { redirect: 'follow' });
    if (!res.ok) return null;
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength === 0 || bytes.byteLength > 5 * 1024 * 1024) return null;
    const mime = (res.headers.get('content-type') ?? '').split(';')[0] || 'image/jpeg';
    return { dataUrl: `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`, mime };
  } catch (e) {
    return null;
  }
}