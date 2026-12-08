import { describe, expect, it } from 'vitest';
import { syndicationToken, syndicationUrl } from './syndication.js';

describe('syndication token', () => {
  it('uses the public embedded-tweet token formula', () => {
    expect(syndicationToken('20')).toBe(((20 / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, ''));
    expect(syndicationToken('1580661436132757506')).toMatch(/^[a-z1-9]+$/);
  });

  it('embeds id and token in the endpoint URL', () => {
    const url = new URL(syndicationUrl('123'));
    expect(url.hostname).toBe('cdn.syndication.twimg.com');
    expect(url.searchParams.get('id')).toBe('123');
    expect(url.searchParams.get('token')).toBe(syndicationToken('123'));
  });

  it('rejects invalid ids', () => {
    expect(() => syndicationToken('abc')).toThrow('Invalid tweet id');
  });
});
