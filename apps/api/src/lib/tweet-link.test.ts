import { describe, expect, it } from 'vitest';
import { extractTweetId } from './tweet-link.js';

describe('extractTweetId', () => {
  it('extracts ids from x.com and twitter.com URLs', () => {
    expect(extractTweetId('https://x.com/someone/status/1234567890123456789')).toBe('1234567890123456789');
    expect(extractTweetId('https://twitter.com/someone/status/123?s=20&t=abc')).toBe('123');
    expect(extractTweetId('https://mobile.twitter.com/someone/statuses/456/photo/1')).toBe('456');
    expect(extractTweetId('x.com/i/web/status/789')).toBe('789');
  });

  it('accepts bare numeric ids as a convenience', () => {
    expect(extractTweetId('1234567890')).toBe('1234567890');
  });

  it('rejects non-tweet hosts and malformed input', () => {
    expect(extractTweetId('https://evilx.com/a/status/123')).toBeNull();
    expect(extractTweetId('https://x.com/a/profile/123')).toBeNull();
    expect(extractTweetId('not a url')).toBeNull();
    expect(extractTweetId('https://x.com/a/status/12345678901234567890123456789012345678901')).toBeNull();
  });
});
