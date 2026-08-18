// ─────────────────────────────────────────────────────────────────────────────
// Production catalog: starts empty — only user-uploaded songs appear here.
// ─────────────────────────────────────────────────────────────────────────────
import { Song } from '@/types/music';

export const PRODUCTION_SONGS: Song[] = [];

// ─────────────────────────────────────────────────────────────────────────────
// SUPPORTED LANGUAGES
// Used for UI language browser and upload dropdowns.
// ─────────────────────────────────────────────────────────────────────────────
export const SUPPORTED_LANGUAGES = [
  'Telugu',
  'Tamil',
  'Hindi',
  'Malayalam',
  'Kannada',
  'Bengali',
  'Marathi',
  'Punjabi',
  'English',
  'Other',
] as const;

export type SupportedLanguage = typeof SUPPORTED_LANGUAGES[number];

// Language color accents for atmospheric backdrop
export const LANGUAGE_ACCENTS: Record<string, string> = {
  Telugu:    '#f59e0b', // Amber
  Tamil:     '#ef4444', // Red
  Hindi:     '#8b5cf6', // Purple
  Malayalam: '#10b981', // Emerald
  Kannada:   '#f97316', // Orange
  Bengali:   '#3b82f6', // Blue
  Marathi:   '#06b6d4', // Cyan
  Punjabi:   '#ec4899', // Pink
  English:   '#6366f1', // Indigo
  Other:     '#6b7280', // Gray
};

// Genres for secondary classification
export const SECONDARY_GENRES = [
  'Mass',
  'Melody',
  'Romantic',
  'Folk',
  'Devotional',
  'Classical',
  'Rock',
  'Rap',
  'Dance',
  'Theme',
  'Background Score',
  'Item Song',
  'Duet',
  'Sad',
  'Motivational',
  'Retro',
] as const;

export type SecondaryGenre = typeof SECONDARY_GENRES[number];

// ─────────────────────────────────────────────────────────────────────────────
// DEV SAMPLES: A few placeholder songs for local development only.
// These are NOT shown in production. They are only used when
// process.env.NODE_ENV === 'development' AND no user songs exist.
// ─────────────────────────────────────────────────────────────────────────────
export const DEV_SAMPLE_SONGS: Song[] = [
  {
    id: 'dev-sample-1',
    title: 'Hukum (Dev Sample)',
    movie: 'Jailer',
    language: 'Tamil',
    languages: ['Tamil'],
    musicDirectors: ['Anirudh Ravichander'],
    heroes: ['Rajinikanth'],
    heroines: ['Tamannaah'],
    singers: ['Anirudh Ravichander'],
    lyricists: ['Vivek'],
    genre: 'Mass',
    year: 2023,
    audioUrl: '/audio/midnight-lofi.wav',
    artworkUrl: undefined,
    duration: 24,
    colorAccent: '#ef4444',
    isCustom: false,
  },
  {
    id: 'dev-sample-2',
    title: 'Srivalli (Dev Sample)',
    movie: 'Pushpa: The Rise',
    language: 'Telugu',
    languages: ['Telugu'],
    musicDirectors: ['Devi Sri Prasad'],
    heroes: ['Allu Arjun'],
    heroines: ['Rashmika Mandanna'],
    singers: ['Sid Sriram'],
    lyricists: ['Chandrabose'],
    genre: 'Melody',
    year: 2021,
    audioUrl: '/audio/neon-synthwave.wav',
    artworkUrl: undefined,
    duration: 24,
    colorAccent: '#f59e0b',
    isCustom: false,
  },
  {
    id: 'dev-sample-3',
    title: 'Arabic Kuthu (Dev Sample)',
    movie: 'Beast',
    language: 'Tamil',
    languages: ['Tamil'],
    musicDirectors: ['Anirudh Ravichander'],
    heroes: ['Vijay'],
    heroines: ['Pooja Hegde'],
    singers: ['Anirudh Ravichander', 'Jonita Gandhi'],
    lyricists: ['Yugabharathi'],
    genre: 'Dance',
    year: 2022,
    audioUrl: '/audio/ambient-cosmos.wav',
    artworkUrl: undefined,
    duration: 28,
    colorAccent: '#ef4444',
    isCustom: false,
  },
];
