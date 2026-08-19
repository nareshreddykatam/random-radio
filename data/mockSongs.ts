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
// process.env.NODE_ENV === 'development' AND no user/Firestore songs exist.
// ─────────────────────────────────────────────────────────────────────────────
export const DEV_SAMPLE_SONGS: Song[] = [
  {
    id: 'dev-hukum',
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
    createdAt: '2024-01-05T10:00:00.000Z',
  },
  {
    id: 'dev-arabic-kuthu',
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
    audioUrl: '/audio/neon-synthwave.wav',
    artworkUrl: undefined,
    duration: 28,
    colorAccent: '#ef4444',
    isCustom: false,
    createdAt: '2024-01-04T10:00:00.000Z',
  },
  {
    id: 'dev-srivalli',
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
    audioUrl: '/audio/ambient-cosmos.wav',
    artworkUrl: undefined,
    duration: 28,
    colorAccent: '#f59e0b',
    isCustom: false,
    createdAt: '2024-01-03T10:00:00.000Z',
  },
  {
    id: 'dev-oo-antava',
    title: 'Oo Antava (Dev Sample)',
    movie: 'Pushpa: The Rise',
    language: 'Telugu',
    languages: ['Telugu'],
    musicDirectors: ['Devi Sri Prasad'],
    heroes: ['Allu Arjun'],
    heroines: ['Rashmika Mandanna'],
    singers: ['Indravathi Chauhan'],
    lyricists: ['Chandrabose'],
    genre: 'Item Song',
    year: 2021,
    audioUrl: '/audio/retro-pulse.wav',
    artworkUrl: undefined,
    duration: 26,
    colorAccent: '#f59e0b',
    isCustom: false,
    createdAt: '2024-01-02T10:00:00.000Z',
  },
  {
    id: 'dev-kesariya',
    title: 'Kesariya (Dev Sample)',
    movie: 'Brahmastra',
    language: 'Hindi',
    languages: ['Hindi'],
    musicDirectors: ['Pritam'],
    heroes: ['Ranbir Kapoor'],
    heroines: ['Alia Bhatt'],
    singers: ['Arijit Singh'],
    lyricists: ['Amitabh Bhattacharya'],
    genre: 'Romantic',
    year: 2022,
    audioUrl: '/audio/acoustic-breeze.wav',
    artworkUrl: undefined,
    duration: 30,
    colorAccent: '#8b5cf6',
    isCustom: false,
    createdAt: '2024-01-01T10:00:00.000Z',
  },
  {
    id: 'dev-tum-hi-ho',
    title: 'Tum Hi Ho (Dev Sample)',
    movie: 'Aashiqui 2',
    language: 'Hindi',
    languages: ['Hindi'],
    musicDirectors: ['Mithoon'],
    heroes: ['Aditya Roy Kapur'],
    heroines: ['Shraddha Kapoor'],
    singers: ['Arijit Singh'],
    lyricists: ['Mithoon'],
    genre: 'Melody',
    year: 2013,
    audioUrl: '/audio/sunset-chill.wav',
    artworkUrl: undefined,
    duration: 29,
    colorAccent: '#8b5cf6',
    isCustom: false,
    createdAt: '2023-12-31T10:00:00.000Z',
  },
  {
    id: 'dev-malare',
    title: 'Malare (Dev Sample)',
    movie: 'Premam',
    language: 'Malayalam',
    languages: ['Malayalam'],
    musicDirectors: ['Rajesh Murugesan'],
    heroes: ['Nivin Pauly'],
    heroines: ['Sai Pallavi'],
    singers: ['Vineeth Sreenivasan'],
    lyricists: ['Shabareesh Varma'],
    genre: 'Melody',
    year: 2015,
    audioUrl: '/audio/tokyo-rain.wav',
    artworkUrl: undefined,
    duration: 27,
    colorAccent: '#10b981',
    isCustom: false,
    createdAt: '2023-12-30T10:00:00.000Z',
  },
  {
    id: 'dev-kabira',
    title: 'Kabira (Dev Sample)',
    movie: 'Yeh Jawaani Hai Deewani',
    language: 'Hindi',
    languages: ['Hindi'],
    musicDirectors: ['Pritam'],
    heroes: ['Ranbir Kapoor'],
    heroines: ['Deepika Padukone'],
    singers: ['Arijit Singh', 'Rekha Bhardwaj'],
    lyricists: ['Amitabh Bhattacharya'],
    genre: 'Melody',
    year: 2013,
    audioUrl: '/audio/astral-drift.wav',
    artworkUrl: undefined,
    duration: 31,
    colorAccent: '#8b5cf6',
    isCustom: false,
    createdAt: '2023-12-29T10:00:00.000Z',
  },
];
