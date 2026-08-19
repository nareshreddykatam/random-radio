// Firestore-safe data sanitization (no Firebase imports — safe to import anywhere).

/**
 * Whether a value is a plain `{...}` object (as opposed to Date, FieldValue
 * sentinels, Blobs, class instances, etc.).
 */
export function isPlainObject(value: unknown): boolean {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Recursively remove values Firestore cannot store:
 *   - undefined, null, NaN / ±Infinity, empty strings
 *   - empty arrays (after cleaning) and empty objects
 * Keeps everything else, including serverTimestamp()/FieldValue sentinels,
 * Dates, Blobs and other non-plain objects.
 *
 * Returns `undefined` when the whole value should be omitted.
 */
export function sanitizeForFirestore<T>(value: T): T | undefined {
  if (value === null) return value as T;
  if (typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) return undefined;
    if (typeof value === 'string' && value === '') return undefined;
    return value;
  }
  if (!Array.isArray(value) && !isPlainObject(value)) return value;

  if (Array.isArray(value)) {
    const cleaned = value
      .map((v) => sanitizeForFirestore(v))
      .filter((v): v is NonNullable<typeof v> => v !== undefined && v !== null && v !== '');
    return (cleaned.length > 0 ? cleaned : undefined) as unknown as T;
  }

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    const clean = sanitizeForFirestore(val);
    if (clean !== undefined && clean !== null && clean !== '') out[key] = clean;
  }
  return (Object.keys(out).length > 0 ? out : undefined) as unknown as T;
}