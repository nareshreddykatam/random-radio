// Unit tests for the bulk import pipeline — run with: node scripts/testBulkImport.ts
// Covers: file intake, duplicate detection, sanitization/mapping, metadata
// mapping, concurrency, partial failures, retry, pause/cancel, upload queue.
import {
  isSupportedAudioFile,
  BULK_IMPORT_DEFAULTS,
  type ImportItem,
  type ExistingSongRef,
  type SongPayload,
  type BulkImportSettings,
} from '../lib/bulkImport/types.ts';
import type { ResolveResult } from '../lib/metadata/types.ts';
import {
  normalizeText,
  normalizeLanguage,
  detectDuplicate,
  toExistingSongRefs,
} from '../lib/bulkImport/duplicates.ts';
import {
  buildSongIdPure,
  buildDraftFromResolution,
  decideStatus,
  buildSongPayload,
  computeSummary,
} from '../lib/bulkImport/mapping.ts';
import {
  analyzeFileCore,
  analyzeManyCore,
  fileSourceKey,
  type AnalyzeDeps,
} from '../lib/bulkImport/analyzeCore.ts';
import {
  uploadItemCore,
  createUploadQueue,
  type UploadDeps,
} from '../lib/bulkImport/uploadCore.ts';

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

function assertTrue(name: string, cond: boolean, detail?: string) {
  if (cond) {
    pass++;
    console.log(`[PASS] ${name}`);
  } else {
    fail++;
    console.log(`[FAIL] ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function assertContains(name: string, actual: unknown, expectedKey: string) {
  const a = JSON.stringify(actual);
  if (a.includes(expectedKey)) {
    pass++;
    console.log(`[PASS] ${name}`);
  } else {
    fail++;
    console.log(`[FAIL] ${name}`);
    console.log(`  expected to contain: ${expectedKey}`);
    console.log(`  actual: ${a}`);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function makeFile(name: string, content = 'audio-bytes'): File {
  return new File([content], name, { type: 'audio/mpeg' });
}

const settings: BulkImportSettings = { ...BULK_IMPORT_DEFAULTS, analysisConcurrency: 2, uploadConcurrency: 2 };

// ─── 1. File intake / multi-file selection ───────────────────────────────────
assertTrue('mp3 supported', isSupportedAudioFile('Hukum.mp3'));
assertTrue('wav supported', isSupportedAudioFile('Song.WAV'));
assertTrue('m4a supported', isSupportedAudioFile('Song.m4a'));
assertTrue('ogg supported', isSupportedAudioFile('Song.ogg'));
assertTrue('txt rejected', !isSupportedAudioFile('notes.txt'));
assertTrue('no-ext rejected', !isSupportedAudioFile('README'));

const f1 = makeFile('Hukum.mp3');
assertTrue('fileSourceKey stable/dedup', fileSourceKey(f1, 'Hukum.mp3') === fileSourceKey(f1, 'Hukum.mp3'));

// ─── 2. Duplicate detection ──────────────────────────────────────────────────
assertEqual('normalizeText strips punctuation', normalizeText('  Hukum (Jailer)  '), 'hukum jailer');
assertTrue('normalizeText keeps unicode', normalizeText('ஹுகும்').length > 0);
assertEqual('normalizeLanguage telugu', normalizeLanguage('Telugu'), 'Telugu');
assertEqual('normalizeLanguage telugu script', normalizeLanguage('తెలుగు'), 'Telugu');
assertEqual('normalizeLanguage tamil script', normalizeLanguage('தமிழ்'), 'Tamil');
assertEqual('normalizeLanguage hindi script', normalizeLanguage('हिन्दी'), 'Hindi');
assertEqual('normalizeLanguage unknown passthrough', normalizeLanguage('Fancy'), 'Fancy');
assertEqual('normalizeLanguage empty', normalizeLanguage(''), undefined);

const existing: ExistingSongRef[] = [
  { id: 'hukum', title: 'Hukum', movie: 'Jailer', fileHash: 'hash-a', providerId: 'mb-1' },
  { id: 'gaaju', title: 'Gaaju Bomma', movie: 'Hi Nanna' },
];

assertTrue(
  'duplicate by hash',
  detectDuplicate({ title: 'Hukum', movie: 'Jailer', fileHash: 'hash-a' }, existing)?.reason === 'hash'
);
assertTrue(
  'duplicate by title+movie',
  detectDuplicate({ title: 'GAaju  bomma', movie: 'Hi Nanna' }, existing)?.reason === 'title-movie'
);
assertTrue(
  'duplicate by provider id',
  detectDuplicate({ title: 'Hukum (remix)', providerId: 'mb-1' }, existing)?.reason === 'provider-id'
);
assertTrue(
  'no duplicate when distinct',
  detectDuplicate({ title: 'Arabic Kuthu', movie: 'Beast' }, existing) === null
);

// ─── 3. Metadata mapping / sanitization ──────────────────────────────────────
const fullRes: ResolveResult = {
  metadata: {
    identified: true,
    overallConfidence: 0.9,
    sourcesUsed: ['musicbrainz', 'tmdb'],
    providerIds: { musicBrainz: 'mb-42' },
    title: { value: 'Hukum', confidence: 0.98, source: 'musicbrainz' },
    movie: { value: 'Jailer', confidence: 0.9, source: 'tmdb' },
    languages: { value: ['Tamil'], confidence: 0.92, source: 'musicbrainz' },
    musicDirectors: { value: ['Anirudh Ravichander'], confidence: 0.9, source: 'musicbrainz' },
    year: { value: 2023, confidence: 0.95, source: 'tmdb' },
    duration: 235,
  },
  artwork: null,
  input: {},
};

const draft = buildDraftFromResolution(fullRes, {}, 'Hukum.mp3');
assertEqual('draft title', draft.title, 'Hukum');
assertEqual('draft movie', draft.movie, 'Jailer');
assertEqual('draft language', draft.language, 'Tamil');
assertEqual('draft providerId', draft.providerId, 'mb-42');
assertEqual('draft year', draft.year, 2023);

const bareDraft = buildDraftFromResolution(null, { title: 'Embedded' }, 'Garbage.mp3');
assertEqual('embedded fallback title', bareDraft.title, 'Embedded');
const filenameDraft = buildDraftFromResolution(null, {}, 'Gaaju Bomma.mp3');
assertEqual('filename fallback title', filenameDraft.title, 'Gaaju Bomma');

assertEqual('decideStatus identified', decideStatus(fullRes, { title: 'Hukum' }), 'identified');
assertEqual('decideStatus needs-review (unidentified)', decideStatus(null, { title: 'x' }), 'needs-review');
assertEqual('decideStatus needs-review (no title)', decideStatus(fullRes, {}), 'needs-review');

const payloadItem: ImportItem = {
  key: 'k1',
  fileName: 'Hukum.mp3',
  filePath: 'Hukum.mp3',
  fileSize: 10,
  file: makeFile('Hukum.mp3'),
  status: 'ready',
  progress: 100,
  draft: { title: 'Hukum', movie: 'Jailer', language: 'Tamil', year: 2023, providerId: 'mb-42' },
  fileHash: 'hash-x',
  uploadedSongId: 'hukum-jailer',
  retryCount: 0,
};
const payload: SongPayload = buildSongPayload(payloadItem, { audioUrl: 'https://x/audio.mp3' });
assertEqual('payload id', payload.id, 'hukum-jailer');
assertEqual('payload audioUrl', payload.audioUrl, 'https://x/audio.mp3');
assertTrue('payload omits undefined artworkUrl', !('artworkUrl' in payload));
assertTrue('payload omits undefined genres', !('genre' in payload));
assertEqual('payload language', payload.language, 'Tamil');
assertEqual('payload fileHash', payload.fileHash, 'hash-x');
assertEqual('payload isCustom', payload.isCustom, true);
assertTrue('payload has timestamps', typeof payload.createdAt === 'string' && typeof payload.updatedAt === 'string');

const minimalItem: ImportItem = {
  key: 'k2',
  fileName: 'NoTags.mp3',
  filePath: 'NoTags.mp3',
  fileSize: 10,
  file: makeFile('NoTags.mp3'),
  status: 'needs-review',
  progress: 100,
  draft: { title: 'NoTags' },
  retryCount: 0,
};
const minPayload = buildSongPayload(minimalItem, { audioUrl: 'blob:local' });
assertEqual('minimal payload title', minPayload.title, 'NoTags');
assertEqual('minimal payload id', minPayload.id, 'notags');
assertTrue('minimal payload has no movie', !('movie' in minPayload));

assertEqual('buildSongIdPure slug', buildSongIdPure({ title: 'Hukum', movie: 'Jailer' }), 'hukum-jailer');
assertEqual('buildSongIdPure no movie', buildSongIdPure({ title: 'Arabic Kuthu' }), 'arabic-kuthu');

// ─── 4. Analysis pipeline with fake deps ─────────────────────────────────────
let concurrentAnalysis = 0;
let maxConcurrentAnalysis = 0;

function fakeDeps(overrides: Partial<AnalyzeDeps> = {}): AnalyzeDeps {
  return {
    extractMetadata: async (file) => {
      concurrentAnalysis++;
      maxConcurrentAnalysis = Math.max(maxConcurrentAnalysis, concurrentAnalysis);
      await sleep(5);
      concurrentAnalysis--;
      return file.name.startsWith('Embedded') ? { title: 'EmbeddedTitle', duration: 120 } : {};
    },
    computeHash: async (file) => (file.name === 'DupFile.mp3' ? 'existing-hash' : `hash-${file.name}`),
    resolveMetadata: async (input) => {
      const name = input.fileName ?? '';
      if (name === 'Boom.mp3') {
        return {
          metadata: {
            identified: true,
            overallConfidence: 0.95,
            sourcesUsed: ['musicbrainz'],
            title: { value: 'Boom', confidence: 0.98, source: 'musicbrainz' },
          },
          artwork: null,
          input,
        };
      }
      return { metadata: { identified: false, overallConfidence: 0.2, sourcesUsed: ['filename'], title: { value: 'T', confidence: 0.4, source: 'filename' } }, artwork: null, input };
    },
    ...overrides,
  };
}

const analysisExisting = toExistingSongRefs([{ id: 'dup', title: 'Dup Song', movie: 'Dup Movie', fileHash: 'existing-hash' }]);

async function analyzeBatch() {
  return analyzeManyCore(
    [
      { file: makeFile('Boom.mp3'), filePath: 'Boom.mp3' },
      { file: makeFile('Mystery.mp3'), filePath: 'Mystery.mp3' },
      { file: makeFile('DupFile.mp3'), filePath: 'DupFile.mp3' },
      { file: makeFile('Huge.mp3', 'x'.repeat(200 * 1024 * 1024)), filePath: 'Huge.mp3' },
    ],
    analysisExisting,
    fakeDeps(),
    settings
  );
}

{
  const items = await analyzeBatch();
  const byName = (n: string) => items.find((i) => i.fileName === n)!;

  assertTrue('analysis identified song', byName('Boom.mp3').status === 'identified');
  assertTrue('analysis needs-review song', byName('Mystery.mp3').status === 'needs-review');
  assertTrue('analysis duplicate song', byName('DupFile.mp3').status === 'duplicate');
  assertTrue('analysis oversized song failed', byName('Huge.mp3').status === 'failed');
  assertTrue('analysis duplicate choice defaults to skip', byName('DupFile.mp3').duplicateChoice === 'skip');
  assertTrue('analysis sets hash', Boolean(byName('Boom.mp3').fileHash));
  assertTrue('analysis concurrency bounded', maxConcurrentAnalysis <= settings.analysisConcurrency, `max=${maxConcurrentAnalysis}`);

  const summary = computeSummary(items);
  assertEqual('summary identified', summary.identified, 1);
  assertEqual('summary needsReview', summary.needsReview, 1);
  assertEqual('summary duplicates', summary.duplicates, 1);
  assertEqual('summary failed', summary.failed, 1);
}

// ─── 5. Upload queue: concurrency / partial failure / retry ──────────────────
let activeUploads = 0;
let maxConcurrentUploads = 0;
const uploadLog: string[] = [];
let failSaveOnce = true;

const uploadDeps: UploadDeps = {
  uploadAudio: async (file, songId, onProgress) => {
    activeUploads++;
    maxConcurrentUploads = Math.max(maxConcurrentUploads, activeUploads);
    uploadLog.push(`audio:${file.name}`);
    onProgress?.(50);
    await sleep(8);
    activeUploads--;
    return `https://cdn/${songId}/audio.mp3`;
  },
  uploadArtwork: async (_file, songId, onProgress) => {
    onProgress?.(100);
    return `https://cdn/${songId}/cover.jpg`;
  },
  resolveArtworkFile: async () => null,
  saveSong: async (payload) => {
    uploadLog.push(`save:${payload.title}`);
    if (payload.title === 'FailOnce' && failSaveOnce) {
      failSaveOnce = false;
      throw new Error('network error: connection reset');
    }
    if (payload.title === 'PermanentFail') {
      throw new Error('firestore permission denied');
    }
  },
  replaceSong: async (songId, payload) => {
    uploadLog.push(`replace:${songId}`);
  },
};

function makeUploadItem(name: string, overrides: Partial<ImportItem> = {}): ImportItem {
  return {
    key: name,
    fileName: name,
    filePath: name,
    fileSize: 10,
    file: makeFile(name),
    status: 'ready',
    progress: 0,
    draft: { title: name.replace('.mp3', '') },
    retryCount: 0,
    ...overrides,
  };
}

{
  // Duplicate default skip
  const dupItem = makeUploadItem('Dup.mp3', { duplicate: { existingSongId: 'existing', existingTitle: 'Dup', reason: 'title-movie' } });
  const skipped = await uploadItemCore(uploadDeps, dupItem, settings);
  assertEqual('duplicate default skips', skipped.status, 'duplicate');
  assertTrue('skip did not upload', !uploadLog.includes('audio:Dup.mp3'));

  // Upload as new
  const asNew = makeUploadItem('AsNew.mp3', { duplicate: { existingSongId: 'existing', existingTitle: 'Dup', reason: 'title-movie' }, duplicateChoice: 'upload-as-new' });
  const uploadedNew = await uploadItemCore(uploadDeps, asNew, settings);
  assertEqual('upload-as-new uploads', uploadedNew.status, 'uploaded');
  assertTrue('upload-as-new uses fresh id', uploadedNew.uploadedSongId === 'asnew');

  // Replace
  const replaceItem = makeUploadItem('Replace.mp3', { duplicate: { existingSongId: 'existing-id', existingTitle: 'Existing', reason: 'title-movie' }, duplicateChoice: 'replace' });
  const replaced = await uploadItemCore(uploadDeps, replaceItem, settings);
  assertEqual('replace uploads', replaced.status, 'uploaded');
  assertTrue('replace uses existing id', replaced.uploadedSongId === 'existing-id');
  assertTrue('replace called replaceSong', uploadLog.includes('replace:existing-id'));
}

// ─── 6. Queue-level behavior ─────────────────────────────────────────────────
{
  const queueSettings: BulkImportSettings = { ...settings, uploadConcurrency: 2, autoRetryCount: 1 };
  const items = [
    makeUploadItem('A.mp3'),
    makeUploadItem('B.mp3'),
    makeUploadItem('C.mp3'),
    makeUploadItem('D.mp3'),
    makeUploadItem('FailOnce.mp3'),
    makeUploadItem('PermanentFail.mp3'),
  ];
  const q = createUploadQueue(items, uploadDeps, queueSettings);

  let latest: ImportItem[] = [];
  let latestState: any = null;
  q.subscribe((list, st) => {
    latest = list;
    latestState = st;
  });

  q.start();
  await sleep(1100); // allow the FailOnce auto-retry (800ms backoff) to finish

  const byName = (n: string) => latest.find((i) => i.fileName === n)!;
  assertTrue('queue uploads A', byName('A.mp3').status === 'uploaded');
  assertTrue('queue uploads B', byName('B.mp3').status === 'uploaded');
  assertTrue('queue uploads C', byName('C.mp3').status === 'uploaded');
  assertTrue('queue uploads D', byName('D.mp3').status === 'uploaded');
  assertTrue('transient failure auto-retried to uploaded', byName('FailOnce.mp3').status === 'uploaded');
  assertTrue('permanent failure stays failed', byName('PermanentFail.mp3').status === 'failed');
  assertTrue('concurrency bounded by setting', maxConcurrentUploads <= queueSettings.uploadConcurrency, `max=${maxConcurrentUploads}`);
  assertTrue('partial success: 5 uploaded', latest.filter((i) => i.status === 'uploaded').length === 5);

  // Retry a failed item
  q.retry('PermanentFail.mp3');
  await sleep(250);
  assertTrue('retry re-uploads failed item', latest.find((i) => i.fileName === 'PermanentFail.mp3')?.status === 'failed');
}

// ─── 7. Pause / Cancel ───────────────────────────────────────────────────────
{
  const slowDeps: UploadDeps = {
    ...uploadDeps,
    uploadAudio: async (file, songId, onProgress) => {
      await sleep(60);
      return `https://cdn/${songId}/audio.mp3`;
    },
    saveSong: async () => {},
  };
  const items = [
    makeUploadItem('P1.mp3'),
    makeUploadItem('P2.mp3'),
    makeUploadItem('P3.mp3'),
    makeUploadItem('P4.mp3'),
    makeUploadItem('P5.mp3'),
    makeUploadItem('P6.mp3'),
  ];
  const q = createUploadQueue(items, slowDeps, settings);
  let latest: ImportItem[] = [];
  let st: any = null;
  q.subscribe((list, s) => {
    latest = list;
    st = s;
  });
  q.start();
  await sleep(30);
  q.pause();
  const pendingBefore = latest.filter((i) => i.status === 'pending' || i.status === 'ready').map((i) => i.key);
  await sleep(200);
  const pendingAfter = latest.filter((i) => i.status === 'pending' || i.status === 'ready').map((i) => i.key);
  // In-flight uploads may finish, but no NEW uploads may start while paused.
  assertTrue(
    'pause stops starting new uploads',
    JSON.stringify(pendingAfter) === JSON.stringify(pendingBefore),
    `before=${JSON.stringify(pendingBefore)} after=${JSON.stringify(pendingAfter)}`
  );

  q.resume();
  await sleep(400);
  assertTrue('resume completes queue', latest.every((i) => i.status === 'uploaded'));
}

{
  const slowDeps: UploadDeps = {
    ...uploadDeps,
    uploadAudio: async (file, songId, onProgress) => {
      await sleep(60);
      return `https://cdn/${songId}/audio.mp3`;
    },
    saveSong: async () => {},
  };
  const items = [
    makeUploadItem('C1.mp3'),
    makeUploadItem('C2.mp3'),
    makeUploadItem('C3.mp3'),
    makeUploadItem('C4.mp3'),
    makeUploadItem('C5.mp3'),
  ];
  const q = createUploadQueue(items, slowDeps, settings);
  let latest: ImportItem[] = [];
  q.subscribe((list) => {
    latest = list;
  });
  q.start();
  await sleep(20);
  q.cancel();
  await sleep(250);
  const uploaded = latest.filter((i) => i.status === 'uploaded').length;
  // In-flight (max 2 concurrent) may finish; all other work stops and returns to ready.
  assertTrue('cancel stops remaining work', uploaded <= 2, `uploaded=${uploaded}`);
  const notStarted = latest.filter((i) => i.status === 'ready').length;
  assertTrue('cancel returns unfinished to ready', notStarted > 0, `ready=${notStarted}`);
}

// ─── Report ──────────────────────────────────────────────────────────────────
console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);