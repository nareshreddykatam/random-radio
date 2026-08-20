// Optional analytics. @vercel/analytics is a dependency but is only loaded on
// demand when tracking a Lo-Fi event — never at startup, and never blocking.

export type LofiEventName =
  | 'lofi_conversion_started'
  | 'lofi_conversion_completed'
  | 'lofi_conversion_failed'
  | 'lofi_upload_started'
  | 'lofi_upload_completed'
  | 'lofi_upload_failed'
  | 'lofi_downloaded'
  | 'lofi_played'
  | 'lofi_deleted';

let trackImpl: ((name: string, properties?: Record<string, unknown>) => void) | null = null;
let trackPromise: Promise<void> | null = null;

async function ensureTrack(): Promise<void> {
  if (trackImpl || trackPromise) return;
  trackPromise = (async () => {
    try {
      const mod = await import('@vercel/analytics');
      trackImpl = (name, properties) =>
        mod.track(name, (properties ?? {}) as Parameters<typeof mod.track>[1]);
    } catch (err) {
      trackImpl = null;
    }
  })().finally(() => {
    trackPromise = null;
  });
  await trackPromise;
}

/**
 * Best-effort analytics fire. Safe to call anywhere; never throws and never
 * blocks the caller (fire-and-forget).
 */
export function trackLofiEvent(name: LofiEventName, properties?: Record<string, unknown>): void {
  void ensureTrack().then(() => {
    if (trackImpl) {
      try {
        trackImpl(name, properties);
      } catch (err) {
        // analytics must never break the app
      }
    }
  });
}