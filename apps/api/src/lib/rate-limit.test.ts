import { describe, expect, it } from 'vitest';
import { FixedWindowRateLimiter } from './rate-limit.js';

describe('FixedWindowRateLimiter', () => {
  it('allows up to the limit inside a window and then rejects', () => {
    let now = 10_000;
    const limiter = new FixedWindowRateLimiter(100, () => now);
    expect(limiter.consume('parse:ip', 2, 60_000).allowed).toBe(true);
    expect(limiter.consume('parse:ip', 2, 60_000).allowed).toBe(true);
    const third = limiter.consume('parse:ip', 2, 60_000);
    expect(third.allowed).toBe(false);
    expect(third.retryAfterSeconds).toBeGreaterThan(0);
  });

  it('uses independent namespaces and resets after the window', () => {
    let now = 10_000;
    const limiter = new FixedWindowRateLimiter(100, () => now);
    expect(limiter.consume('parse:ip', 1, 60_000).allowed).toBe(true);
    expect(limiter.consume('download:ip', 1, 60_000).allowed).toBe(true);
    expect(limiter.consume('parse:ip', 1, 60_000).allowed).toBe(false);
    now = 71_000;
    expect(limiter.consume('parse:ip', 1, 60_000).allowed).toBe(true);
  });

  it('fails closed for new buckets when the bucket map is full', () => {
    const limiter = new FixedWindowRateLimiter(1, () => 10_000);
    expect(limiter.consume('a', 1, 60_000).allowed).toBe(true);
    expect(limiter.consume('b', 1, 60_000).allowed).toBe(false);
  });
});
