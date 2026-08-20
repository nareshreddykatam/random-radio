// Unit tests for the live-listener presence counting logic.
// Run with: node scripts/testPresence.ts
// Covers: unique listeners, multi-tab dedupe, multi-device, stale expiry,
// disconnect cleanup, playing/paused state, room presence, zero listeners.
import {
  PRESENCE_CONFIG,
  countActiveListeners,
  isFresh,
  buildPresenceDetail,
  isActivelyListening,
  makeSessionId,
  type PresenceDetailInfo,
} from '../lib/presenceCore.ts';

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

const now = 1_000_000_000_000;
const fresh = now - 5_000; // well inside the stale window
const STALE = PRESENCE_CONFIG.staleMs;

// --- countActiveListeners ---------------------------------------------------

assertEqual('empty snapshot counts 0', countActiveListeners(null, now), 0);
assertEqual('undefined snapshot counts 0', countActiveListeners(undefined, now), 0);
assertEqual('empty object counts 0', countActiveListeners({}, now), 0);

assertEqual(
  'one fresh listener',
  countActiveListeners({ u1: fresh }, now),
  1
);

assertEqual(
  'two fresh listeners',
  countActiveListeners({ u1: fresh, u2: fresh }, now),
  2
);

assertEqual(
  'stale listener is not counted',
  countActiveListeners({ u1: now - STALE - 1 }, now),
  0
);

assertEqual(
  'fresh at exact boundary is counted',
  countActiveListeners({ u1: now - STALE }, now),
  1
);

assertEqual(
  'just barely stale is not counted',
  countActiveListeners({ u1: now - STALE - 1 }, now),
  0
);

assertEqual(
  'mixed fresh + stale',
  countActiveListeners({ u1: fresh, u2: now - STALE - 1, u3: fresh }, now),
  2
);

// --- unique listeners: multi-tab vs multi-device -----------------------------

// The presence node is keyed by uid with ONE lastSeen per user. A single user
// across N tabs/sessions therefore occupies exactly one key → one listener.
assertEqual(
  'multi-tab same user counts once (one key per uid)',
  countActiveListeners({ u1: fresh }, now),
  1
);

assertEqual(
  'two devices (distinct uids) count twice',
  countActiveListeners({ u1: fresh, u2: fresh }, now),
  2
);

// Document that session detail records do NOT inflate the count — the count
// only reads the /presence map (uid → lastSeen), never /presenceDetail.
assertEqual(
  'count ignores session-detail-style values',
  countActiveListeners(
    {
      u1: fresh,
      u2: { lastSeen: fresh, status: 'online', isPlaying: true, currentSongId: 'x' },
    },
    now
  ),
  2
);

// --- stale expiry over time (user heartbeat stops) ---------------------------

const t0 = 1_000_000_000_000;
const heartbeat = PRESENCE_CONFIG.heartbeatMs;
assertEqual(
  'user present after recent heartbeat',
  countActiveListeners({ u1: t0 }, t0),
  1
);
assertEqual(
  'still present after 2 heartbeats',
  countActiveListeners({ u1: t0 }, t0 + 2 * heartbeat),
  1
);
assertEqual(
  'drops off once past the stale window without heartbeat',
  countActiveListeners({ u1: t0 }, t0 + STALE + 1),
  0
);

// --- disconnect cleanup (lastSeen written into the past) ----------------------

// On disconnect we write now - staleMs - disconnectGraceMs so the user drops
// near-immediately even before any heartbeat stops.
const disconnectStamp = t0 - STALE - PRESENCE_CONFIG.disconnectGraceMs;
assertEqual(
  'disconnect marker is immediately stale',
  countActiveListeners({ u1: disconnectStamp }, t0),
  0
);
assertEqual(
  'remaining user is unaffected by another disconnect',
  countActiveListeners({ u1: disconnectStamp, u2: t0 }, t0),
  1
);

// --- isFresh edge cases -------------------------------------------------------

assertTrue('isFresh rejects non-number', !isFresh('abc', now));
assertTrue('isFresh rejects null', !isFresh(null, now));
assertTrue('isFresh rejects NaN', !isFresh(NaN, now));
assertTrue('isFresh rejects Infinity', !isFresh(Infinity, now));
assertTrue('isFresh rejects future timestamps (clock skew)', !isFresh(now + 10_000, now));
assertTrue('isFresh accepts exactly now', isFresh(now, now));
assertTrue('isFresh accepts object with lastSeen', isFresh({ lastSeen: fresh }, now));

// --- buildPresenceDetail ------------------------------------------------------

const detail = buildPresenceDetail(
  { isPlaying: true, currentSongId: 'track-9', roomCode: 'AB12CD', page: 'room' },
  42
);
assertEqual('detail is online', detail.status, 'online');
assertEqual('detail.isPlaying true', detail.isPlaying, true);
assertEqual('detail.currentSongId set', detail.currentSongId, 'track-9');
assertEqual('detail.roomCode set', detail.roomCode, 'AB12CD');
assertEqual('detail.page room', detail.page, 'room');
assertEqual('detail.connectedAt set', detail.connectedAt, 42);

const paused = buildPresenceDetail({ isPlaying: false });
assertEqual('paused detail reflects play state', paused.isPlaying, false);

const solo = buildPresenceDetail({ isPlaying: true });
assertEqual('default page is radio', solo.page, 'radio');
assertTrue('currentSongId omitted when absent', !('currentSongId' in solo));
assertTrue('roomCode omitted when absent', !('roomCode' in solo));

// --- presence reflects playing -> paused transitions --------------------------
const info1: PresenceDetailInfo = { isPlaying: true, currentSongId: 'a' };
const info2: PresenceDetailInfo = { isPlaying: false, currentSongId: 'a' };
assertEqual('play state flips in detail', buildPresenceDetail(info1).isPlaying, true);
assertEqual('pause state flips in detail', buildPresenceDetail(info2).isPlaying, false);

// --- makeSessionId ------------------------------------------------------------
const id1 = makeSessionId();
const id2 = makeSessionId();
assertTrue('session ids are unique', id1 !== id2);
assertTrue('session id is a non-empty string', typeof id1 === 'string' && id1.length > 0);

// --- isActivelyListening (paused-inactivity gating) ---------------------------
const PAUSED = PRESENCE_CONFIG.pausedInactiveMs;
assertTrue('playing is always active', isActivelyListening(true, now - PAUSED - 9999, now));
assertTrue('playing with unknown pause is active', isActivelyListening(true, null, now));
assertTrue(
  'just-paused is active',
  isActivelyListening(false, now - 1_000, now)
);
assertTrue(
  'paused within the inactivity window is active',
  isActivelyListening(false, now - PAUSED, now)
);
assertTrue(
  'paused past the inactivity window is inactive',
  !isActivelyListening(false, now - PAUSED - 1, now)
);
assertTrue(
  'long-paused is inactive',
  !isActivelyListening(false, now - 30 * 60_000, now)
);
assertTrue(
  'paused with unknown start is treated as just-paused (active)',
  isActivelyListening(false, null, now)
);
assertTrue(
  'paused with undefined start is treated as just-paused (active)',
  isActivelyListening(false, undefined, now)
);

// --- paused listener drops off the count over time ----------------------------
// Simulate the service flow: while playing the user keeps a fresh lastSeen; after
// a long pause the service stops heartbeating, so lastSeen goes stale and the
// user disappears from the count (verified by countActiveListeners).
const playingStamp = t0;
assertEqual(
  'playing user is counted',
  countActiveListeners({ u1: playingStamp }, t0),
  1
);
// Heartbeat continues while paused within the window → still counted.
assertEqual(
  'paused-but-recent user is counted',
  countActiveListeners({ u1: t0 }, t0 + 2 * heartbeat),
  1
);
// No heartbeat for longer than stale → dropped.
assertEqual(
  'long-paused user without heartbeat drops off',
  countActiveListeners({ u1: t0 }, t0 + STALE + 1),
  0
);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);