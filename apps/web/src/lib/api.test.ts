import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseTweet } from './api';
import { ApiError } from './errors';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('parseTweet error handling', () => {
  it('preserves structured backend error codes for localized rendering', async () => {
    const fetchMock = vi.fn(async () => new Response(
      JSON.stringify({ error: { code: 'RATE_LIMITED', message: '请求太频繁了，请稍后再试' } }),
      { status: 429, headers: { 'content-type': 'application/json' } },
    ));
    vi.stubGlobal('fetch', fetchMock);

    const failure = await parseTweet('https://x.com/example/status/123', 'token').catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ApiError);
    expect(failure).toMatchObject({ code: 'RATE_LIMITED', status: 429 });
  });
});
