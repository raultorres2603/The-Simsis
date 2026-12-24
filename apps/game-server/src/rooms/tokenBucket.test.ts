import { describe, expect, it } from 'vitest';
import { takeToken, type TokenBucket } from './tokenBucket';

const LIMIT = { capacity: 3, perSecond: 2 };

/** How many of `count` messages at the same moment are let through. */
function burst(bucket: TokenBucket, count: number, now: number) {
  let allowed = 0;
  for (let index = 0; index < count; index += 1) {
    const result = takeToken(bucket, LIMIT, now);
    bucket = result.bucket;
    allowed += Number(result.allowed);
  }
  return { allowed, bucket };
}

describe('takeToken', () => {
  it('lets a burst through, and then only what time gives back', () => {
    const first = burst({ tokens: 3, updatedAt: 0 }, 10, 0);
    expect(first.allowed).toBe(3);
    const second = burst(first.bucket, 10, 1000);
    expect(second.allowed).toBe(2);
    // However long it is quiet, never more than the capacity.
    expect(burst(second.bucket, 10, 60_000).allowed).toBe(3);
  });

  it('gives nothing back when the clock goes backwards', () => {
    expect(takeToken({ tokens: 0, updatedAt: 5000 }, LIMIT, 1000).allowed).toBe(false);
  });

  it('starts full for an attachment that has no bucket yet', () => {
    const none = { tokens: undefined, updatedAt: undefined } as unknown as TokenBucket;
    expect(burst(none, 10, 1000).allowed).toBe(3);
  });
});
