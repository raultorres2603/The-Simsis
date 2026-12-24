/**
 * A limit that allows bursts: `capacity` at once, and then `perSecond`. It keeps no state of its own,
 * so the caller can store it in the socket attachment and it survives hibernation.
 */
export interface TokenBucket {
  readonly tokens: number;
  readonly updatedAt: number;
}

export interface TokenLimit {
  readonly capacity: number;
  readonly perSecond: number;
}

/** The bucket after one more message, and whether that message is within the limit. */
export function takeToken(
  { tokens, updatedAt }: TokenBucket,
  { capacity, perSecond }: TokenLimit,
  now: number,
): { readonly allowed: boolean; readonly bucket: TokenBucket } {
  // Attachments of an earlier build may lack the fields: they start with a full bucket.
  const known = Number.isFinite(tokens) && Number.isFinite(updatedAt);
  const elapsed = known ? Math.max(0, now - updatedAt) : 0;
  const filled = known ? Math.min(capacity, tokens + (elapsed / 1000) * perSecond) : capacity;
  const allowed = filled >= 1;
  return { allowed, bucket: { tokens: allowed ? filled - 1 : filled, updatedAt: now } };
}
