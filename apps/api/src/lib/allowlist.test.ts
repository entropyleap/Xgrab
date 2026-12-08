import { describe, expect, it } from 'vitest';
import { isAllowedProxyContentType, validateWhitelistedMediaUrl } from './allowlist.js';

describe('media URL allowlist', () => {
  it('allows exact Twitter media hosts over HTTPS', () => {
    expect(validateWhitelistedMediaUrl('https://pbs.twimg.com/media/a.jpg?name=orig').hostname).toBe('pbs.twimg.com');
    expect(validateWhitelistedMediaUrl('https://video.twimg.com/tweet_video/a.mp4').hostname).toBe('video.twimg.com');
    expect(validateWhitelistedMediaUrl('https://ton.twimg.com/x/y').hostname).toBe('ton.twimg.com');
  });

  it('rejects HTTP, subdomains, lookalikes, userinfo, and non-default ports', () => {
    for (const url of [
      'http://pbs.twimg.com/media/a.jpg',
      'https://sub.pbs.twimg.com/media/a.jpg',
      'https://pbs.twimg.com.evil.example/media/a.jpg',
      'https://user@pbs.twimg.com/media/a.jpg',
      'https://pbs.twimg.com:444/media/a.jpg',
    ]) {
      expect(() => validateWhitelistedMediaUrl(url)).toThrow();
    }
  });

  it('gif mode only allows video.twimg.com', () => {
    expect(() => validateWhitelistedMediaUrl('https://video.twimg.com/tweet_video/a.mp4', 'gif')).not.toThrow();
    expect(() => validateWhitelistedMediaUrl('https://pbs.twimg.com/media/a.jpg', 'gif')).toThrow();
  });

  it('checks proxy content types', () => {
    expect(isAllowedProxyContentType('image/jpeg')).toBe(true);
    expect(isAllowedProxyContentType('video/mp4; codecs=avc1')).toBe(true);
    expect(isAllowedProxyContentType('text/html')).toBe(false);
    expect(isAllowedProxyContentType(null)).toBe(false);
  });
});
