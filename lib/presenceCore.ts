// Pure presence logic — no Firebase imports so it loads in the Node test
// runner and stays unit-testable.

export const PRESENCE_CONFIG = {
  /** Heartbeat interval (ms) — keeps lastSeen fresh while actively using. */
  heartbeatMs: 20_000,
  /** A user is active only when lastSeen is within this window (ms). */
  staleMs: 65_000,
  /** Local re-count cadence so stale entries drop off without new RTDB events. */
  recountIntervalMs: 15_000,
  /** Write new lastSeen this far in the past on disconnect for near-immediate drop. */
  disconnectGraceMs: 5_000,
  /**
   * A paused user keeps counting as a listener for this long after pausing;
   * beyond it they stop counting until they interact again (play/song change).
   */
  pausedInactiveMs: 5 * 60_000,
  /** Minimum gap (ms) between emitted count callbacks to survive busy presence. */
  countEmitThrottleMs: 750,
} as const;

export type PresencePage = 'radio' | 'room';

export interface PresenceDetailInfo {
  isPlaying: boolean;
  currentSongId?: string;
  roomCode?: string | null;
  page?: PresencePage;
}

export interface PresenceDetail {
  status: 'online';
  isPlaying: boolean;
  currentSongId?: string;
  roomCode?: string | null;
  page: PresencePage;
  connectedAt: number;
}

/**
 * Whether a `lastSeen` value counts as active. Accepts either the scalar
 * timestamp stored at /presence/{uid} or an object carrying `lastSeen` (robust
 * against schema drift). Ignores garbage, non-finite, or implausibly-future
 * timestamps (clock skew).
 */
export function isFresh(lastSeen: unknown, now: number, staleMs = PRESENCE_CONFIG.staleMs): boolean {
  const ts = typeof lastSeen === 'number' ? lastSeen : (lastSeen as { lastSeen?: unknown } | null)?.lastSeen;
  if (typeof ts !== 'number' || !Number.isFinite(ts)) return false;
  if (ts > now + 5_000) return false; // future timestamps (clock skew) — ignore
  return now - ts <= staleMs;
}

/**
 * Counts UNIQUE active listeners from a /presence snapshot.
 *
 * /presence is keyed by anonymous user id with a single lastSeen per user, so
 * one user across N tabs/devices contributes exactly one key → one listener.
 * Only users with a fresh lastSeen are counted; stale entries fall off as time
 * advances (heartbeat stops → user drops out after staleMs).
 */
export function countActiveListeners(
  data: unknown,
  now: number,
  staleMs = PRESENCE_CONFIG.staleMs
): number {
  if (!data || typeof data !== 'object') return 0;
  let count = 0;
  for (const uid of Object.keys(data as Record<string, unknown>)) {
    if (isFresh((data as Record<string, unknown>)[uid], now, staleMs)) count++;
  }
  return count;
}

/** Builds the minimal session-detail record. Absent optional fields are omitted. */
export function buildPresenceDetail(info: PresenceDetailInfo, connectedAt = Date.now()): PresenceDetail {
  const detail: PresenceDetail = {
    status: 'online',
    isPlaying: info.isPlaying,
    page: info.page ?? 'radio',
    connectedAt,
  };
  if (info.currentSongId) detail.currentSongId = info.currentSongId;
  if (info.roomCode) detail.roomCode = info.roomCode;
  return detail;
}

/** Random, collision-resistant session id. */
export function makeSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `s-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Decides whether a session still counts as an active listener.
 *
 * - While playing → always active.
 * - Paused for less than the inactivity window → still active.
 * - Paused past the window (or pausedSince unknown) → no longer an active
 *   listener. The service stops heartbeating (lastSeen goes stale) so the
 *   user drops off the count until they interact again.
 *
 * `pausedSince === null` (never observed paused) with isPlaying false is
 * treated as just-paused (active) so fresh visitors don't vanish instantly.
 */
export function isActivelyListening(
  isPlaying: boolean,
  pausedSince: number | null | undefined,
  now: number,
  pausedInactiveMs = PRESENCE_CONFIG.pausedInactiveMs
): boolean {
  if (isPlaying) return true;
  if (pausedSince == null) return true;
  return now - pausedSince <= pausedInactiveMs;
}