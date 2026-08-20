'use client';

import {
  ref,
  set,
  update,
  remove,
  onDisconnect,
  onValue,
  type OnDisconnect,
} from 'firebase/database';
import { rtdb, isFirebaseConfigured } from '@/lib/firebase';
import { ensureAuthReady } from '@/lib/auth';
import {
  PRESENCE_CONFIG,
  buildPresenceDetail,
  countActiveListeners,
  isActivelyListening,
  makeSessionId,
  type PresenceDetailInfo,
} from './presenceCore';

const PRESENCE_PATH = 'presence';
const DETAIL_PATH = 'presenceDetail';
const CONNECTION_PATH = '.info/connected';

export type PresenceStartResult = {
  ok: boolean;
  stop: () => void;
};

interface ActiveSession {
  uid: string;
  sessionId: string;
  lastSeenRef: ReturnType<typeof ref>;
  detailRef: ReturnType<typeof ref>;
  lastSeenDisconnect: OnDisconnect;
  detailDisconnect: OnDisconnect;
  connectedAt: number;
  heartbeat: number;
}

let activeSession: ActiveSession | null = null;
let currentInfo: PresenceDetailInfo = { isPlaying: false };
let pausedSince: number | null = null;
let countUnsub: (() => void) | null = null;
let recountTimer: number | null = null;
let cachedPresence: unknown = null;
let lastEmittedAt = 0;
let emitTimer: number | null = null;
let pendingEmit = false;
let connected = false;
let connectionUnsub: (() => void) | null = null;
const connectionCbs = new Set<(isConnected: boolean) => void>();

/** True when a Realtime Database is configured for this app. */
export function isPresenceAvailable(): boolean {
  return typeof window !== 'undefined' && isFirebaseConfigured && Boolean(rtdb);
}

/**
 * Subscribes to RTDB `.info/connected`. The single connection listener is
 * shared by all consumers; callbacks receive the current connected state.
 */
export function subscribeConnectionState(cb: (isConnected: boolean) => void): () => void {
  if (isPresenceAvailable() && rtdb && !connectionUnsub) {
    connectionUnsub = onValue(ref(rtdb, CONNECTION_PATH), (snap) => {
      connected = snap.val() === true;
      for (const c of connectionCbs) c(connected);
      void touchSession();
    });
  }

  connectionCbs.add(cb);
  cb(connected);

  return () => {
    connectionCbs.delete(cb);
  };
}

/** Records a fresh presence intent and derives the paused-since timestamp. */
function setInfo(info: PresenceDetailInfo): void {
  currentInfo = info;
  if (info.isPlaying) {
    pausedSince = null;
  } else if (pausedSince === null) {
    pausedSince = Date.now();
  }
}

/**
 * Starts a presence session for the current (anonymous) user.
 *
 * Writes:
 *   /presence/{uid} = lastSeen (number)            — tiny, public-read, count source
 *   /presenceDetail/{uid}/{sessionId} = {...}      — owner-write, private detail
 *
 * Registers onDisconnect cleanup so a crashed/closed tab never leaves a stale
 * online record behind. Returns { ok, stop } — `ok` is false (caller should
 * show "listener count unavailable") when Firebase/auth is unavailable.
 */
export async function startPresenceSession(info: PresenceDetailInfo): Promise<PresenceStartResult> {
  const failed = (): PresenceStartResult => ({ ok: false, stop: () => undefined });
  if (!isPresenceAvailable() || !rtdb) return failed();

  const uid = await ensureAuthReady();
  if (!uid) return failed();

  await stopPresenceSession();

  const db = rtdb;
  const sessionId = makeSessionId();
  const lastSeenRef = ref(db, `${PRESENCE_PATH}/${uid}`);
  const detailRef = ref(db, `${DETAIL_PATH}/${uid}/${sessionId}`);
  const connectedAt = Date.now();
  setInfo(info);

  try {
    await set(detailRef, buildPresenceDetail(info, connectedAt));
  } catch {
    /* non-fatal — heartbeat will retry */
  }
  const detailDisconnect = onDisconnect(detailRef);
  detailDisconnect.remove().catch(() => undefined);

  try {
    await set(lastSeenRef, connectedAt);
  } catch {
    /* non-fatal */
  }
  const lastSeenDisconnect = onDisconnect(lastSeenRef);
  lastSeenDisconnect
    .set(connectedAt - PRESENCE_CONFIG.staleMs - PRESENCE_CONFIG.disconnectGraceMs)
    .catch(() => undefined);

  const heartbeat = window.setInterval(() => {
    void touchSession();
  }, PRESENCE_CONFIG.heartbeatMs);

  activeSession = {
    uid,
    sessionId,
    lastSeenRef,
    detailRef,
    lastSeenDisconnect,
    detailDisconnect,
    connectedAt,
    heartbeat,
  };

  return {
    ok: true,
    stop: () => {
      void stopPresenceSession();
    },
  };
}

/**
 * Heartbeat tick. Only touches RTDB while connected, and only keeps lastSeen
 * fresh while the session is "actively listening" (playing, or paused within
 * the inactivity window). Otherwise it marks lastSeen stale so the user drops
 * off the count until they interact again.
 */
async function touchSession(): Promise<void> {
  const session = activeSession;
  if (!session || !connected) return;
  const now = Date.now();
  const active = isActivelyListening(
    currentInfo.isPlaying,
    pausedSince,
    now,
    PRESENCE_CONFIG.pausedInactiveMs
  );
  try {
    if (active) {
      await set(session.lastSeenRef, now);
      await update(session.detailRef, buildPresenceDetail(currentInfo, session.connectedAt));
    } else {
      await set(
        session.lastSeenRef,
        now - PRESENCE_CONFIG.staleMs - PRESENCE_CONFIG.disconnectGraceMs
      );
    }
  } catch {
    /* non-fatal */
  }
}

/** Pushes a playing/currentSong/room change onto the live session (an activity signal). */
export async function updatePresenceSession(info: PresenceDetailInfo): Promise<void> {
  const session = activeSession;
  if (!session) return;
  setInfo(info);
  try {
    await update(session.detailRef, buildPresenceDetail(info, session.connectedAt));
    await set(session.lastSeenRef, Date.now());
  } catch {
    /* non-fatal */
  }
}

/** Ends the current session and cleans up its presence records. */
export async function stopPresenceSession(): Promise<void> {
  const session = activeSession;
  activeSession = null;
  if (session) {
    window.clearInterval(session.heartbeat);
    session.lastSeenDisconnect.cancel();
    session.detailDisconnect.cancel();
    try {
      const stale = Date.now() - PRESENCE_CONFIG.staleMs - PRESENCE_CONFIG.disconnectGraceMs;
      await Promise.allSettled([
        remove(session.detailRef),
        set(session.lastSeenRef, stale),
      ]);
    } catch {
      /* non-fatal */
    }
  }
}

/**
 * Subscribes to the global active-listener count. Emits on every /presence
 * change and on a local re-count timer so users whose heartbeat stops fall
 * off without a new RTDB event. Emissions are throttled (always delivering the
 * latest count) so a busy presence stream can't cause a render storm.
 */
export function subscribeActiveListeners(cb: (count: number) => void): () => void {
  const noop = () => undefined;
  if (!isPresenceAvailable() || !rtdb) return noop;

  const db = rtdb;

  const computeCount = () => countActiveListeners(cachedPresence, Date.now());

  const flush = () => {
    emitTimer = null;
    if (!pendingEmit) return;
    pendingEmit = false;
    lastEmittedAt = Date.now();
    cb(computeCount());
  };

  const requestEmit = () => {
    if (emitTimer !== null) return;
    const sinceLast = Date.now() - lastEmittedAt;
    if (sinceLast >= PRESENCE_CONFIG.countEmitThrottleMs) {
      lastEmittedAt = Date.now();
      cb(computeCount());
      return;
    }
    pendingEmit = true;
    emitTimer = window.setTimeout(flush, PRESENCE_CONFIG.countEmitThrottleMs - sinceLast);
  };

  countUnsub = onValue(
    ref(db, PRESENCE_PATH),
    (snap) => {
      cachedPresence = snap.val();
      requestEmit();
    },
    () => {
      cachedPresence = null;
      cb(0);
    }
  );

  recountTimer = window.setInterval(requestEmit, PRESENCE_CONFIG.recountIntervalMs);

  return () => {
    if (countUnsub) {
      countUnsub();
      countUnsub = null;
    }
    if (recountTimer) {
      window.clearInterval(recountTimer);
      recountTimer = null;
    }
    if (emitTimer) {
      window.clearTimeout(emitTimer);
      emitTimer = null;
    }
    pendingEmit = false;
  };
}