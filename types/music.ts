// ─────────────────────────────────────────────────────────────────────────────
// Music data model for Indian cinema music library
// ─────────────────────────────────────────────────────────────────────────────

export interface Song {
  id: string;
  title: string;

  // Indian cinema metadata
  movie?: string;
  language?: string;          // primary display language (e.g. "Tamil")
  languages?: string[];       // all applicable languages (e.g. ["Tamil", "Telugu"])
  musicDirectors?: string[];  // e.g. ["Anirudh Ravichander"]
  heroes?: string[];          // e.g. ["Rajinikanth"]
  heroines?: string[];        // e.g. ["Nayanthara"]
  singers?: string[];         // e.g. ["Anirudh Ravichander", "Sid Sriram"]
  lyricists?: string[];       // e.g. ["Vivek"]
  album?: string;
  year?: number;
  genre?: string;             // Secondary: Mass, Melody, Folk, Romantic, etc.

  // Playback
  audioUrl: string;
  artworkUrl?: string;
  duration?: number;          // seconds

  // App metadata
  colorAccent?: string;       // hex for atmospheric backdrop
  isCustom?: boolean;
  fileHash?: string;          // SHA-256 for duplicate detection
  providerId?: string;        // MusicBrainz recording id (duplicate detection)
  createdAt?: string;
  updatedAt?: string;
}

/**
 * A converted Lo-Fi derivative of a normal Song. Lives in its own
 * `lofiSongs` Firestore collection + `lofi-music` Supabase bucket, never in
 * the normal `songs` collection. `audioUrl` mirrors `lofiAudioUrl` so the
 * existing player engine plays it unchanged.
 */
export interface LoFiSong extends Song {
  version: 'lofi';
  sourceSongId: string;   // the normal song this was derived from
  lofiAudioUrl: string;   // stored in Firestore; mapped to audioUrl for playback
  originalTitle?: string; // title of the original (same as title in practice)
}

// ─────────────────────────────────────────────────────────────────────────────
// Active filter for multidimensional browsing
// ─────────────────────────────────────────────────────────────────────────────

export type FilterDimension =
  | 'language'
  | 'musicDirector'
  | 'hero'
  | 'heroine'
  | 'singer'
  | 'lyricist'
  | 'artist'
  | 'movie'
  | 'year'
  | 'genre';

export interface ActiveFilter {
  dimension: FilterDimension;
  value: string;
  label?: string; // display label (defaults to value)
}

// ─────────────────────────────────────────────────────────────────────────────
// Playback types
// ─────────────────────────────────────────────────────────────────────────────

export type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

export type RepeatMode = 'off' | 'all' | 'one';

export interface PlayerState {
  currentSong: Song | null;
  status: PlaybackStatus;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  bufferedTime: number;
  volume: number;
  isMuted: boolean;
  activeFilters: ActiveFilter[];
  repeatMode: RepeatMode;
  isShuffle: boolean;
  error: string | null;
  hasStarted: boolean;
  isBuffering: boolean;
}

export interface PlayHistoryItem {
  song: Song;
  playedAt: number;
}

export interface RadioStats {
  songsPlayedCount: number;
  sessionDuration: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Metadata confidence suggestion (for smart upload)
// ─────────────────────────────────────────────────────────────────────────────

export type MetadataSource = 'id3' | 'filename' | 'database' | 'manual';

export interface MetadataSuggestion {
  field: keyof Song;
  value: string | string[] | number;
  confidence: number;   // 0 to 1
  source: MetadataSource;
}

export interface SongMetadataDraft {
  suggestions: MetadataSuggestion[];
  draft: Partial<Song>;
  fileHash?: string;
  fileName?: string;
  fileSizeBytes?: number;
  audioDurationSeconds?: number;
}
