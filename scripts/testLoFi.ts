// Unit tests for the Lo-Fi converter feature (pure logic only).
// Run with: node scripts/testLoFi.ts
// Covers: doc building, source relationship, duplicate detection, validation,
// catalog separation, download naming, conversion job state/retry, DSP filter
// graph, ffmpeg args, and the concurrency queue.
import {
  buildLoFiSongId,
  buildLoFiDoc,
  validateLoFiDoc,
  findLoFiBySourceId,
  lofiExistsForSource,
  separateCatalogs,
  sortLoFiByRecent,
  buildLoFiFileName,
  sanitizeId,
  getLoFiObjectPath,
  createLofiJob,
  updateLofiJob,
  failLofiJob,
  retryLofiJob,
  isTransientLofiError,
  isLofiJobActive,
  isLofiJobDone,
  toPlayableSong,
  LOFI_BUCKET,
  LOFI_COLLECTION,
  LOFI_VERSION,
} from '../lib/lofi/lofiCore.ts';
import {
  LOFI_AUDIO_CONFIG,
  LEGACY_LOFI_AUDIO_CONFIG,
  MAX_LOFI_SOURCE_SIZE,
  buildLofiFilterGraph,
  buildLofiFfmpegArgs,
  pitchFactorForSemitones,
  computeLofiDurationFactor,
  expectedLofiDuration,
} from '../lib/lofi/audioConfig.ts';
import { runWithConcurrency, ConcurrencyQueue } from '../lib/lofi/queue.ts';
import { parseDurationFromLog } from '../lib/lofi/converter.ts';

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
    console.log(`[FAIL] ${name}`);
    if (detail) console.log(`  ${detail}`);
  }
}

function assertThrows(name: string, fn: () => void, messageContains?: string) {
  try {
    fn();
    fail++;
    console.log(`[FAIL] ${name} — did not throw`);
  } catch (err: any) {
    if (messageContains && !String(err?.message).includes(messageContains)) {
      fail++;
      console.log(`[FAIL] ${name} — wrong message: ${err?.message}`);
    } else {
      pass++;
      console.log(`[PASS] ${name}`);
    }
  }
}

// ─── Fixtures ────────────────────────────────────────────────────────────────
const SOURCE: any = {
  id: 'hukum-2023-enthiran',
  title: 'Hukum',
  movie: 'Jailer',
  language: 'Tamil',
  languages: ['Tamil', 'Telugu'],
  musicDirectors: ['Anirudh Ravichander'],
  singers: ['Anirudh Ravichander', 'Vijay Sethupathi'],
  heroes: ['Rajinikanth'],
  year: 2023,
  genre: 'Mass',
  artworkUrl: 'https://example.com/hukum.jpg',
  duration: 285,
  audioUrl: 'https://example.com/hukum.mp3',
};

// ─── Ids & storage ───────────────────────────────────────────────────────────
const lofiId = buildLoFiSongId(SOURCE.id);
assertEqual('deterministic lofi id prefix', lofiId, `lofi-${SOURCE.id}`);
assertTrue('lofi id is deterministic', buildLoFiSongId(SOURCE.id) === lofiId);
assertEqual('lofi bucket constant', LOFI_BUCKET, 'lofi-music');
assertEqual('lofi collection constant', LOFI_COLLECTION, 'lofiSongs');
assertEqual('lofi version constant', LOFI_VERSION, 'lofi');
assertEqual('sanitizeId keeps safe chars', sanitizeId('Hukum 2023!'), 'Hukum_2023_');
assertEqual('object path', getLoFiObjectPath(lofiId), `lofi-${SOURCE.id}/lofi.mp3`);
assertEqual(
  'download filename',
  buildLoFiFileName('Hukum'),
  'Hukum - LoFi.mp3'
);
assertEqual(
  'download filename sanitizes illegal chars',
  buildLoFiFileName('A:B/C*D'),
  'ABCD - LoFi.mp3'
);

// ─── Doc building ────────────────────────────────────────────────────────────
const now = '2026-08-20T10:00:00.000Z';
const doc = buildLoFiDoc(SOURCE, lofiId, 'https://supabase/lofi-music/lofi-hukum/audio.mp3', now);
assertEqual('doc id', doc.id, lofiId);
assertEqual('doc version', doc.version, 'lofi');
assertEqual('doc sourceSongId', doc.sourceSongId, SOURCE.id);
assertEqual('doc title inherited', doc.title, 'Hukum');
assertEqual('doc movie inherited', doc.movie, 'Jailer');
assertEqual('doc language inherited', doc.language, 'Tamil');
assertEqual('doc languages inherited', doc.languages, ['Tamil', 'Telugu']);
assertEqual('doc musicDirectors inherited', doc.musicDirectors, ['Anirudh Ravichander']);
assertEqual('doc year inherited', doc.year, 2023);
assertEqual('doc audioUrl mirrors lofiAudioUrl', doc.audioUrl, doc.lofiAudioUrl);
assertEqual('doc createdAt', doc.createdAt, now);
assertTrue('doc has no fileHash (no dup confusion)', doc.fileHash === undefined);
assertTrue('doc has no providerId (no dup confusion)', doc.providerId === undefined);

// Minimal doc (only required fields) still validates.
const minimal = buildLoFiDoc(
  { id: 's2', title: 'Minimal', audioUrl: 'x' } as any,
  buildLoFiSongId('s2'),
  'https://supabase/lofi-music/lofi-s2/lofi.mp3',
  now
);
assertTrue('minimal doc has required fields', !!minimal.id && !!minimal.title && !!minimal.lofiAudioUrl && !!minimal.sourceSongId);

// Player compat
const playable = toPlayableSong(doc);
assertEqual('playable song uses lofi audioUrl', playable.audioUrl, doc.lofiAudioUrl);
assertEqual('playable keeps title', playable.title, 'Hukum');

// ─── Validation ──────────────────────────────────────────────────────────────
assertTrue('valid doc validates', (() => { try { validateLoFiDoc(doc); return true; } catch { return false; } })());
assertThrows('missing id throws', () => validateLoFiDoc({ ...doc, id: '' }), 'id');
assertThrows('missing title throws', () => validateLoFiDoc({ ...doc, title: '' }), 'title');
assertThrows('missing lofiAudioUrl throws', () => validateLoFiDoc({ ...doc, lofiAudioUrl: '' }), 'lofiAudioUrl');
assertThrows('missing sourceSongId throws', () => validateLoFiDoc({ ...doc, sourceSongId: '' }), 'sourceSongId');
assertThrows('non-object throws', () => validateLoFiDoc(null), 'object');

// ─── Duplicates ──────────────────────────────────────────────────────────────
const catalog = [doc];
assertEqual('findLoFiBySourceId finds by source id', findLoFiBySourceId(catalog, SOURCE.id)?.id, lofiId);
assertTrue('findLoFiBySourceId returns null for unknown source', findLoFiBySourceId(catalog, 'nope') === null);
assertTrue('lofiExistsForSource true', lofiExistsForSource(catalog, SOURCE.id));
assertTrue('lofiExistsForSource false', !lofiExistsForSource(catalog, 'other'));
assertTrue('duplicate lofi id equals existing id (upsert overwrites)', buildLoFiSongId(SOURCE.id) === doc.id);

// ─── Catalog separation ──────────────────────────────────────────────────────
const normalSongs: any[] = [
  SOURCE,
  { id: 'plain-song', title: 'Plain', audioUrl: 'x' },
];
const separated = separateCatalogs(normalSongs, catalog);
assertEqual('separation keeps only normal songs', separated.normalOnly.map((s) => s.id).sort(), ['hukum-2023-enthiran', 'plain-song'].sort());
assertEqual('separation keeps only lofi songs', separated.lofiOnly.map((s) => s.id), [lofiId]);
assertTrue('no lofi song leaks into normal', separated.normalOnly.every((s) => s.id !== lofiId));
assertTrue('no normal song leaks into lofi', separated.lofiOnly.every((l) => l.id !== 'plain-song'));

// A Lo-Fi doc fed into the "normal" list is never returned as a normal song.
const mixed = separateCatalogs([...normalSongs, { ...doc }], catalog);
assertTrue('lofi doc never leaks into normal catalog', mixed.normalOnly.every((s) => s.id !== lofiId));

// ─── Sorting ─────────────────────────────────────────────────────────────────
const older = buildLoFiDoc({ id: 'a', title: 'A', audioUrl: 'x' } as any, 'lofi-a', 'u1', '2026-01-01T00:00:00.000Z');
const newer = buildLoFiDoc({ id: 'b', title: 'B', audioUrl: 'x' } as any, 'lofi-b', 'u2', '2026-06-01T00:00:00.000Z');
const sorted = sortLoFiByRecent([older, newer]);
assertEqual('sortLoFiByRecent newest first', sorted.map((s) => s.id), ['lofi-b', 'lofi-a']);

// ─── Job state / retry ───────────────────────────────────────────────────────
const job = createLofiJob(SOURCE.id);
assertEqual('job key defaults to source id', job.key, SOURCE.id);
assertEqual('job lofiSongId precomputed', job.lofiSongId, lofiId);
assertEqual('job initial status', job.status, 'queued');
assertTrue('job queued is active', isLofiJobActive(job));
assertTrue('job not done', !isLofiJobDone(job));

const converting = updateLofiJob(job, { status: 'converting', progress: 50 });
assertEqual('updateLofiJob status', converting.status, 'converting');
assertEqual('updateLofiJob progress', converting.progress, 50);
assertTrue('converting is active', isLofiJobActive(converting));

const failed = failLofiJob(converting, 'Network error during upload');
assertEqual('failLofiJob status', failed.status, 'failed');
assertEqual('failLofiJob error', failed.error, 'Network error during upload');
assertTrue('failed job not active', !isLofiJobActive(failed));

const retried = retryLofiJob(failed);
assertEqual('retryLofiJob status reset', retried.status, 'queued');
assertEqual('retryLofiJob increments retryCount', retried.retryCount, 1);
assertEqual('retryLofiJob clears error', retried.error, undefined);
assertEqual('retryLofiJob resets progress', retried.progress, 0);

assertTrue('transient network error detected', isTransientLofiError('Network error, please retry'));
assertTrue('transient timeout error detected', isTransientLofiError('operation timed out'));
assertTrue('transient wasm error detected', isTransientLofiError('wasm memory issue'));
assertTrue('non-transient error not detected', !isTransientLofiError('invalid metadata'));

// ─── DSP chain / filter graph ────────────────────────────────────────────────
assertTrue('pitch factor -1 semitone ~0.9439', Math.abs(pitchFactorForSemitones(-1) - 0.9439) < 0.001);
assertTrue('pitch factor -2 semitones ~0.8909', Math.abs(pitchFactorForSemitones(-2) - 0.8909) < 0.001);

const cfg = LOFI_AUDIO_CONFIG;
const graph = buildLofiFilterGraph();
const graphCfg = buildLofiFilterGraph(cfg);
assertEqual('filter graph matches default config', graph, graphCfg);
assertTrue(
  'filter graph contains highpass',
  graph.includes(`highpass=f=${cfg.highpassFrequency}`)
);
assertTrue('filter graph contains pitch-down asetrate', /asetrate=\d+/.test(graph));
assertTrue('filter graph contains atempo', /atempo=\d\.\d+/.test(graph));
assertTrue(
  'filter graph contains lowpass',
  graph.includes(`lowpass=f=${cfg.lowpassFrequency}`)
);
assertTrue(
  'filter graph contains crush',
  graph.includes(`acrusher=bits=${cfg.crushBits}:mode=log:aa=1`)
);
assertTrue('filter graph contains compressor', graph.includes('acompressor=threshold=-18dB:ratio=2'));
assertTrue('filter graph contains loudnorm', graph.includes('loudnorm=I=-16:TP=-1.5:LRA=11'));
assertTrue('filter graph ends with loudnorm', graph.endsWith('loudnorm=I=-16:TP=-1.5:LRA=11'));

// ─── Pitch/tempo interaction & duration model ────────────────────────────────
// The asetrate/aresample/atempo stages must produce exactly 1 / tempoMultiplier
// duration — no accidental additional slowdown from the pitch stage.
const pitch = pitchFactorForSemitones(cfg.pitchSemitones);
const atempo = cfg.tempoMultiplier / pitch;
assertTrue('combined atempo within ffmpeg range', atempo >= 0.5 && atempo <= 2.0, `atempo=${atempo}`);
assertTrue(
  'duration factor ~1 / tempoMultiplier',
  Math.abs(computeLofiDurationFactor(cfg) - 1 / cfg.tempoMultiplier) < 0.0005,
  `factor=${computeLofiDurationFactor(cfg)}`
);

// Expected output durations (240 s → ~247 s, 300 s → ~309 s), NOT 260+ / 320+.
const d240 = expectedLofiDuration(240);
const d300 = expectedLofiDuration(300);
assertTrue('4:00 song → ~4:07 (247s ± 2s)', Math.abs(d240 - 240 / 0.97) < 2, `actual=${d240.toFixed(2)}`);
assertTrue('5:00 song → ~5:09 (309s ± 2s)', Math.abs(d300 - 300 / 0.97) < 2, `actual=${d300.toFixed(2)}`);
assertTrue('4:00 output not substantially longer than expected', d240 < 260, `actual=${d240.toFixed(2)}`);
assertTrue('5:00 output not substantially longer than expected', d300 < 320, `actual=${d300.toFixed(2)}`);
assertTrue('default duration factor ~1.0309', Math.abs(computeLofiDurationFactor() - 1.030928) < 0.0005);

// Legacy (over-aggressive) settings are kept only for dev A/B and stay slow.
const legacyFactor = computeLofiDurationFactor(LEGACY_LOFI_AUDIO_CONFIG);
assertTrue('legacy config is slower than new config', legacyFactor > computeLofiDurationFactor(cfg));
assertTrue('legacy 4:00 song would be ~4:27 (266.7s)', Math.abs(expectedLofiDuration(240, LEGACY_LOFI_AUDIO_CONFIG) - 240 / 0.9) < 1);

const args = buildLofiFfmpegArgs('input.mp3', 'output.mp3');
assertEqual('ffmpeg args start with -i input', args[0], '-i');
assertEqual('ffmpeg args input', args[1], 'input.mp3');
assertTrue('ffmpeg args include -af', args.includes('-af'));
assertTrue('ffmpeg args use libmp3lame', args.includes('libmp3lame'));
assertTrue('ffmpeg args include output', args.includes('output.mp3'));
assertTrue('ffmpeg args keep 192k output', buildLofiFfmpegArgs('a.mp3', 'b.mp3').includes('192k'));
assertTrue('ffmpeg args keep 44.1kHz output', buildLofiFfmpegArgs('a.mp3', 'b.mp3').includes('44100'));

// Source size cap
assertEqual('MAX_LOFI_SOURCE_SIZE is 50MB', MAX_LOFI_SOURCE_SIZE, 50 * 1024 * 1024);

// ─── Duration parsing ────────────────────────────────────────────────────────
assertEqual(
  'parseDurationFromLog parses HH:MM:SS.xx',
  parseDurationFromLog('Duration: 00:04:45.12, start: 0.000000'),
  285.12
);
assertTrue('parseDurationFromLog returns null when absent', parseDurationFromLog('no duration here') === null);

// ─── Concurrency queue ───────────────────────────────────────────────────────
(async () => {
  let maxConcurrent = 0;
  let running = 0;
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  const results = await runWithConcurrency<number>(
    [1, 2, 3, 4, 5, 6].map((n) => ({
      key: `task-${n}`,
      run: async () => {
        running++;
        maxConcurrent = Math.max(maxConcurrent, running);
        await sleep(20);
        running--;
        if (n === 4) throw new Error('boom');
        return n * 10;
      },
    })),
    2,
    () => {}
  );

  assertTrue('queue never exceeds concurrency limit (2)', maxConcurrent <= 2, `max=${maxConcurrent}`);
  assertEqual('queue results count', results.size, 6);
  assertEqual('queue success value', results.get('task-1'), { ok: true, value: 10 });
  assertEqual('queue failed task recorded', results.get('task-4'), { ok: false, error: 'boom' });
  assertEqual('queue other tasks still ran', results.get('task-6'), { ok: true, value: 60 });

  // ConcurrencyQueue API
  const q = new ConcurrencyQueue<number>(1);
  let emitted = 0;
  q.onStatusChange(() => emitted++);
  q.add({ key: 'a', run: async () => 1 });
  q.add({ key: 'b', run: async () => 2 });
  const r2 = await q.runAll();
  assertEqual('ConcurrencyQueue results', r2.get('a'), { ok: true, value: 1 });
  assertTrue('ConcurrencyQueue emitted status', emitted > 0);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 1);
})();