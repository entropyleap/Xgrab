import { describe, expect, it } from 'vitest';
import { TtlCache } from './cache.js';

describe('TtlCache', () => {
  it('expires entries after the TTL', () => {
    let now = 1_000;
    const cache = new TtlCache<string, number>(1_000, 10, () => now);
    cache.set('a', 1);
    expect(cache.get('a')).toBe(1);
    now = 2_000;
    expect(cache.get('a')).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it('evicts oldest entries beyond maxEntries', () => {
    const cache = new TtlCache<string, number>(10_000, 2, () => 1_000);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);
    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBe(2);
    expect(cache.get('c')).toBe(3);
    expect(cache.size).toBe(2);
  });
});
