// Shared types for the automatic metadata resolution system.

export type MetadataFieldName =
  | 'title'
  | 'movie'
  | 'album'
  | 'languages'
  | 'musicDirectors'
  | 'heroes'
  | 'heroines'
  | 'singers'
  | 'lyricists'
  | 'genre'
  | 'year';

export interface ResolvedField<T = string | string[] | number> {
  value?: T;
  /** 0..1 — higher is more trustworthy. */
  confidence: number;
  /** Where this value came from: 'embedded', 'filename', 'musicbrainz', 'itunes', 'tmdb'. */
  source: string;
}

export interface ResolvedMetadata {
  title?: ResolvedField<string>;
  movie?: ResolvedField<string>;
  album?: ResolvedField<string>;
  languages?: ResolvedField<string[]>;
  musicDirectors?: ResolvedField<string[]>;
  heroes?: ResolvedField<string[]>;
  heroines?: ResolvedField<string[]>;
  singers?: ResolvedField<string[]>;
  lyricists?: ResolvedField<string[]>;
  genre?: ResolvedField<string>;
  year?: ResolvedField<number>;
  duration?: number;
  /** Whether the song was confidently identified overall. */
  identified: boolean;
  /** 0..1 weighted agreement across providers. */
  overallConfidence: number;
  /** Ordered list of providers that contributed. */
  sourcesUsed: string[];
  /** Stable provider identifiers (e.g. MusicBrainz recording id) when known. */
  providerIds?: {
    musicBrainz?: string;
    itunes?: number;
    tmdb?: number;
  };
}

export interface ArtworkCandidate {
  /** base64 data URL of downloaded bytes (client can turn this into a File). */
  dataUrl?: string;
  /** Direct provider URL, kept when bytes could not be downloaded. */
  url?: string;
  mime?: string;
  source: string;
  /** 1 = exact song art, 2 = album art, 3 = movie poster, 4 = artist art. */
  priority: number;
}

export interface ResolveInput {
  fileName?: string;
  duration?: number;
  embedded?: {
    title?: string;
    artist?: string;
    artists?: string[];
    album?: string;
    albumArtist?: string;
    year?: number;
    genre?: string;
    composer?: string;
    lyricist?: string;
    publisher?: string;
    track?: number;
  };
}

export interface ResolveResult {
  metadata: ResolvedMetadata;
  artwork?: ArtworkCandidate | null;
  input: ResolveInput;
}