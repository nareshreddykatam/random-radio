// Unit tests for lib/sanitize.ts — run with: node scripts/testSanitize.ts
import { sanitizeForFirestore } from '../lib/sanitize.ts';

let pass = 0;
let fail = 0;

function assertEqual(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    pass++;
    console.log(`[PASS] ${name}`);
  } else {
    fail++;
    console.log(`[FAIL] ${name}`);
    console.log(`  expected: ${e}`);
    console.log(`  actual:   ${a}`);
  }
}

// 1. The exact reported case: movie: undefined must be omitted.
assertEqual(
  'Omits undefined optional fields',
  sanitizeForFirestore({ title: 'Gaaju Bomma', movie: undefined }),
  { title: 'Gaaju Bomma' }
);

// 2. Full "movie unknown" upload shape.
assertEqual(
  'Keeps only available fields (no movie/hero/musicDirector)',
  sanitizeForFirestore({
    title: 'Gaaju Bomma',
    movie: undefined,
    musicDirectors: undefined,
    singers: ['Koshal World'],
    language: 'Telugu',
    audioUrl: 'https://x/audio.mp3',
    artworkUrl: 'https://x/cover.jpg',
    year: undefined,
  }),
  {
    title: 'Gaaju Bomma',
    singers: ['Koshal World'],
    language: 'Telugu',
    audioUrl: 'https://x/audio.mp3',
    artworkUrl: 'https://x/cover.jpg',
  }
);

// 3. Arrays are cleaned of undefined / empty strings / null / NaN.
assertEqual(
  'Arrays cleaned of invalid entries',
  sanitizeForFirestore({ singers: ['Singer Name', undefined, '', null, NaN, 'A'] }),
  { singers: ['Singer Name', 'A'] }
);

// 4. Empty arrays are omitted entirely.
assertEqual(
  'Empty arrays omitted',
  sanitizeForFirestore({ heroes: [], title: 'x' }),
  { title: 'x' }
);

// 5. Nested undefined values are removed recursively.
assertEqual(
  'Nested undefined removed recursively',
  sanitizeForFirestore({ movie: { name: 'Jailer', year: undefined }, title: 'Hukum' }),
  { movie: { name: 'Jailer' }, title: 'Hukum' }
);

// 6. NaN and Infinity are removed, valid numbers kept.
assertEqual(
  'NaN/Infinity removed, valid numbers kept',
  sanitizeForFirestore({ duration: 243, bad: NaN, inf: Infinity, negInf: -Infinity }),
  { duration: 243 }
);

// 7. Empty strings omitted; valid empty string must not become "undefined".
assertEqual(
  'Empty strings omitted (never stringified as "undefined")',
  sanitizeForFirestore({ genre: '', title: 'Hukum', year: 2023 }),
  { title: 'Hukum', year: 2023 }
);

// 8. Valid primitive values are preserved untouched.
assertEqual(
  'Valid primitives preserved',
  sanitizeForFirestore({ title: 'Hukum', year: 2023, isCustom: true, duration: 243 }),
  { title: 'Hukum', year: 2023, isCustom: true, duration: 243 }
);

// 9. Non-plain objects (e.g. serverTimestamp() FieldValue sentinel) pass through.
class FieldValueStub {
  _methodName = 'serverTimestamp';
}
const sentinel = new FieldValueStub();
const sentinelResult = sanitizeForFirestore({ updatedAt: sentinel, title: 'Hukum' });
assertEqual(
  'Firestore sentinels (non-plain objects) preserved',
  sentinelResult,
  { updatedAt: sentinel, title: 'Hukum' }
);

// 10. Whole-object cleanup: empty string arrays etc. Result undefined is fine.
assertEqual(
  'Objects with all-invalid fields collapse',
  sanitizeForFirestore({ languages: [], genres: [''] }),
  undefined
);

// 11. Date objects are preserved (not recursed into).
const now = new Date();
assertEqual(
  'Date objects preserved',
  sanitizeForFirestore({ createdAt: now, title: 'x' }),
  { createdAt: now, title: 'x' }
);

// 12. Exact upload payload shape from SongUploadModal when movie is unknown.
assertEqual(
  'Upload payload with unknown movie (Gaaju Bomma) has no undefined/empty arrays',
  sanitizeForFirestore({
    id: 'gaaju-bomma-koshalworldcom',
    title: 'Gaaju Bomma',
    movie: undefined,
    album: undefined,
    languages: ['Telugu'],
    language: 'Telugu',
    musicDirectors: undefined,
    heroes: [],
    heroines: [],
    singers: ['Koshal World'],
    lyricists: [],
    genre: undefined,
    year: undefined,
    audioUrl: 'https://x/audio.mp3',
    artworkUrl: 'https://x/cover.jpg',
    duration: 243,
    colorAccent: undefined,
    fileHash: 'abc123',
    isCustom: true,
    createdAt: '2026-08-19T00:00:00.000Z',
    updatedAt: '2026-08-19T00:00:00.000Z',
  }),
  {
    id: 'gaaju-bomma-koshalworldcom',
    title: 'Gaaju Bomma',
    languages: ['Telugu'],
    language: 'Telugu',
    singers: ['Koshal World'],
    audioUrl: 'https://x/audio.mp3',
    artworkUrl: 'https://x/cover.jpg',
    duration: 243,
    fileHash: 'abc123',
    isCustom: true,
    createdAt: '2026-08-19T00:00:00.000Z',
    updatedAt: '2026-08-19T00:00:00.000Z',
  }
);

// 13. Full-metadata Hukum/Jailer payload: every available field preserved.
assertEqual(
  'Full-metadata Hukum/Jailer payload preserved completely',
  sanitizeForFirestore({
    id: 'hukum-jailer',
    title: 'Hukum',
    movie: 'Jailer',
    album: 'Jailer (Original Motion Picture Soundtrack)',
    languages: ['Tamil'],
    language: 'Tamil',
    musicDirectors: ['Anirudh Ravichander'],
    heroes: ['Rajinikanth'],
    heroines: ['Ramya Krishnan'],
    singers: ['Anirudh Ravichander'],
    lyricists: ['Vivek'],
    genre: 'Mass',
    year: 2023,
    audioUrl: 'https://x/audio.mp3',
    artworkUrl: 'https://x/cover.jpg',
    duration: 243,
    fileHash: 'h1',
    isCustom: true,
  }),
  {
    id: 'hukum-jailer',
    title: 'Hukum',
    movie: 'Jailer',
    album: 'Jailer (Original Motion Picture Soundtrack)',
    languages: ['Tamil'],
    language: 'Tamil',
    musicDirectors: ['Anirudh Ravichander'],
    heroes: ['Rajinikanth'],
    heroines: ['Ramya Krishnan'],
    singers: ['Anirudh Ravichander'],
    lyricists: ['Vivek'],
    genre: 'Mass',
    year: 2023,
    audioUrl: 'https://x/audio.mp3',
    artworkUrl: 'https://x/cover.jpg',
    duration: 243,
    fileHash: 'h1',
    isCustom: true,
  }
);

console.log(`\n=== ${pass} passed, ${fail} failed ===`);
process.exit(fail > 0 ? 1 : 0);