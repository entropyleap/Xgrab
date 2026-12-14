import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from './app.js';
import type { AppConfig } from './config.js';
import { buildSignedPath } from './lib/signing.js';
import { TURNSTILE_SITEVERIFY_URL } from './services/turnstile.js';

const secret = 'test-secret-with-at-least-32-chars';

function config(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    nodeEnv: 'test',
    host: '127.0.0.1',
    port: 8788,
    signingSecret: secret,
    ephemeralSigningSecret: false,
    maxGifConcurrency: 2,
    maxGifInputBytes: 15 * 1024 * 1024,
    gifFfmpegTimeoutMs: 25_000,
    ffmpegPath: '/usr/bin/ffmpeg',
    rateLimitParsePerMinute: 30,
    rateLimitDownloadPerMinute: 120,
    rateLimitGifPerMinute: 4,
    parseCacheTtlMs: 300_000,
    parseCacheMaxEntries: 500,
    downloadUpstreamTimeoutMs: 30_000,
    maxDownloadBytes: 64 * 1024 * 1024,
    maxGifOutputBytes: 20 * 1024 * 1024,
    ...overrides,
  };
}

function syndicationPayload() {
  return {
    __typename: 'Tweet',
    id_str: '123',
    text: 'hello world',
    created_at: 'Wed Oct 05 18:40:30 +0000 2022',
    lang: 'en',
    favorite_count: 7,
    conversation_count: 2,
    user: {
      name: 'Example',
      screen_name: 'example',
      profile_image_url_https: 'https://pbs.twimg.com/profile_images/example.jpg',
    },
    mediaDetails: [
      {
        type: 'photo',
        id_str: 'm1',
        media_url_https: 'https://pbs.twimg.com/media/example.jpg',
        original_info: { width: 1200, height: 800 },
      },
    ],
  };
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

async function postParse(
  app: ReturnType<typeof createApp>,
  url = 'https://x.com/example/status/123',
  headers: Record<string, string> = {},
  turnstileToken?: string,
) {
  return app.request('http://xgrab.test/api/parse', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(turnstileToken ? { url, turnstileToken } : { url }),
  });
}

describe('Xgrab API routes', () => {
  it('parses a tweet through the syndication source and returns signed media links', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.startsWith('https://cdn.syndication.twimg.com/')) return jsonResponse(syndicationPayload());
      throw new Error(`unexpected fetch ${url}`);
    });
    const app = createApp({ config: config(), fetchFn: fetchMock as typeof fetch });

    const response = await postParse(app);
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      tweet: { id: string; author: { screenName: string } };
      media: Array<{ kind: string; originalUrl?: string; downloadUrl?: string }>;
    };
    expect(body.tweet.id).toBe('123');
    expect(body.tweet.author.screenName).toBe('example');
    expect(body.media).toHaveLength(1);
    const firstMedia = body.media[0];
    if (!firstMedia) throw new Error('missing first media');
    expect(firstMedia.kind).toBe('image');
    expect(firstMedia.originalUrl).toContain('name=orig');
    expect(firstMedia.downloadUrl).toMatch(/^api\/download\?/);
    expect(firstMedia.downloadUrl).toContain('sig=');
  });

  it('rejects malformed tweet URLs before hitting upstreams', async () => {
    const fetchMock = vi.fn();
    const app = createApp({ config: config(), fetchFn: fetchMock as typeof fetch });
    const response = await postParse(app, 'https://example.com/not-twitter');
    expect(response.status).toBe(400);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe('INVALID_URL');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('applies independent per-route rate limits', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(syndicationPayload()));
    const app = createApp({ config: config({ rateLimitParsePerMinute: 1 }), fetchFn: fetchMock as typeof fetch });

    expect((await postParse(app)).status).toBe(200);
    const second = await postParse(app);
    expect(second.status).toBe(429);
    expect(((await second.json()) as { error: { code: string } }).error.code).toBe('RATE_LIMITED');
    expect(second.headers.get('retry-after')).toBeTruthy();
  });

  it('uses the configured trusted IP header as separate rate-limit identities', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(syndicationPayload()));
    const app = createApp({
      config: config({ rateLimitParsePerMinute: 1, trustedIpHeader: 'x-real-ip' }),
      fetchFn: fetchMock as typeof fetch,
    });

    expect((await postParse(app, undefined, { 'x-real-ip': '203.0.113.10' })).status).toBe(200);
    expect((await postParse(app, undefined, { 'x-real-ip': '203.0.113.11' })).status).toBe(200);
    expect((await postParse(app, undefined, { 'x-real-ip': '203.0.113.10' })).status).toBe(429);
  });

  it('rate limits all addresses of one IPv6 /64 together but not different /64s', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(syndicationPayload()));
    const app = createApp({
      config: config({ rateLimitParsePerMinute: 1, trustedIpHeader: 'x-real-ip' }),
      fetchFn: fetchMock as typeof fetch,
    });

    expect((await postParse(app, undefined, { 'x-real-ip': '2001:db8:1:2::1' })).status).toBe(200);
    expect((await postParse(app, undefined, { 'x-real-ip': '2001:db8:1:2:dead:beef:0:1' })).status).toBe(429);
    expect((await postParse(app, undefined, { 'x-real-ip': '2001:db8:1:3::1' })).status).toBe(200);
  });

  it('ignores spoofable forwarded IP headers when no trusted header is configured', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(syndicationPayload()));
    const app = createApp({ config: config({ rateLimitParsePerMinute: 1 }), fetchFn: fetchMock as typeof fetch });

    expect((await postParse(app, undefined, { 'x-forwarded-for': '203.0.113.10' })).status).toBe(200);
    expect((await postParse(app, undefined, { 'x-forwarded-for': '203.0.113.11' })).status).toBe(429);
  });

  it('rejects cross-site and non-JSON parse POSTs before any upstream call', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(syndicationPayload()));
    const app = createApp({ config: config(), fetchFn: fetchMock as typeof fetch });

    const textPlain = await postParse(app, undefined, { 'content-type': 'text/plain', origin: 'https://evil.example' });
    expect([403, 415]).toContain(textPlain.status);
    const foreignJson = await postParse(app, undefined, { origin: 'https://evil.example' });
    expect(foreignJson.status).toBe(403);
    expect(((await foreignJson.json()) as { error: { code: string } }).error.code).toBe('CROSS_SITE_REQUEST');
    const nullOrigin = await postParse(app, undefined, { origin: 'null' });
    expect(nullOrigin.status).toBe(403);
    const sameOriginPlain = await postParse(app, undefined, { 'content-type': 'text/plain', origin: 'http://xgrab.test' });
    expect(sameOriginPlain.status).toBe(415);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('still serves same-origin JSON, no-Origin JSON, and configured ALLOWED_ORIGINS', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(syndicationPayload()));
    const app = createApp({
      config: config({ allowedOrigins: ['https://tools.example.com'] }),
      fetchFn: fetchMock as typeof fetch,
    });

    expect((await postParse(app, undefined, { origin: 'http://xgrab.test' })).status).toBe(200);
    expect((await postParse(app)).status).toBe(200);
    expect((await postParse(app, undefined, { origin: 'https://tools.example.com' })).status).toBe(200);
    expect((await postParse(app, undefined, { 'content-type': 'application/json; charset=utf-8' })).status).toBe(200);
  });

  it('limits oversized parse request bodies', async () => {
    const app = createApp({ config: config(), fetchFn: vi.fn() as typeof fetch });
    const response = await app.request('http://xgrab.test/api/parse', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: 'https://x.com/example/status/123', padding: 'x'.repeat(5000) }),
    });
    expect(response.status).toBe(413);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('sets baseline security headers on API responses without an HTML CSP', async () => {
    const app = createApp({ config: config(), fetchFn: vi.fn() as typeof fetch });
    const response = await app.request('http://xgrab.test/api/health');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    expect(response.headers.get('x-frame-options')).toBe('DENY');
    expect(response.headers.get('permissions-policy')).toBe('camera=(), microphone=(), geolocation=(), payment=()');
    expect(response.headers.get('content-security-policy')).toBeNull();
  });

  it('returns a null Turnstile site key when Turnstile is not configured', async () => {
    const app = createApp({ config: config(), fetchFn: vi.fn() as typeof fetch });
    const response = await app.request('http://xgrab.test/api/config');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ turnstileSiteKey: null });
  });

  it('exposes only the public Turnstile site key when fully configured', async () => {
    const app = createApp({
      config: config({ turnstileSiteKey: 'public-site-key', turnstileSecretKey: 'server-only-secret' }),
      fetchFn: vi.fn() as typeof fetch,
    });
    const response = await app.request('http://xgrab.test/api/config');
    const body = (await response.json()) as Record<string, unknown>;
    expect(response.status).toBe(200);
    expect(body).toEqual({ turnstileSiteKey: 'public-site-key' });
    expect(JSON.stringify(body)).not.toContain('server-only-secret');
  });

  it('injects only the public Turnstile site key and sets a complete HTML CSP', async () => {
    const staticRoot = mkdtempSync(join(tmpdir(), 'xgrab-static-'));
    try {
      const inlineScript = '\n      console.log("theme");\n    ';
      writeFileSync(
        join(staticRoot, 'index.html'),
        `<!doctype html><html><head><title>Xgrab</title><script>${inlineScript}</script></head><body><div id="app"></div></body></html>`,
      );
      const app = createApp({
        config: config({ turnstileSiteKey: 'public-site-key', turnstileSecretKey: 'server-only-secret' }),
        fetchFn: vi.fn() as typeof fetch,
        staticRoot,
      });

      const response = await app.request('http://xgrab.test/');
      const html = await response.text();
      const csp = response.headers.get('content-security-policy') ?? '';
      const inlineHash = `sha256-${createHash('sha256').update(inlineScript, 'utf8').digest('base64')}`;
      expect(response.status).toBe(200);
      expect(html).toContain('<meta name="xgrab-turnstile-site-key" content="public-site-key" />');
      expect(html).not.toContain('server-only-secret');
      expect(csp).toContain(`script-src 'self' '${inlineHash}' https://challenges.cloudflare.com https://static.cloudflareinsights.com`);
      expect(csp).toContain("img-src 'self' https://pbs.twimg.com data: blob:");
      expect(csp).toContain("media-src 'self' https://video.twimg.com blob:");
      expect(csp).toContain("object-src 'none'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(response.headers.get('permissions-policy')).toBe('camera=(), microphone=(), geolocation=(), payment=()');
    } finally {
      rmSync(staticRoot, { recursive: true, force: true });
    }
  });

  it('returns 404 for missing static files instead of the SPA shell, and caches only real assets', async () => {
    const staticRoot = mkdtempSync(join(tmpdir(), 'xgrab-static-'));
    try {
      mkdirSync(join(staticRoot, 'assets'));
      writeFileSync(join(staticRoot, 'index.html'), '<!doctype html><html><head></head><body><div id="app"></div></body></html>');
      writeFileSync(join(staticRoot, 'assets', 'app-abc123.js'), 'console.log(1);');
      const app = createApp({ config: config(), fetchFn: vi.fn() as typeof fetch, staticRoot });

      const real = await app.request('http://xgrab.test/assets/app-abc123.js');
      expect(real.status).toBe(200);
      expect(real.headers.get('cache-control')).toContain('immutable');

      for (const path of ['/assets/app-deadbeef.js', '/assets/missing.css', '/assets/', '/missing.js', '/favicon.ico']) {
        const response = await app.request('http://xgrab.test' + path);
        expect(response.status, path).toBe(404);
        expect(response.headers.get('content-type') ?? '', path).not.toContain('text/html');
        expect(response.headers.get('cache-control') ?? '', path).not.toContain('immutable');
      }

      for (const path of ['/', '/some-user/status/123', '/deep/link']) {
        const response = await app.request('http://xgrab.test' + path);
        expect(response.status, path).toBe(200);
        expect(await response.text(), path).toContain('<div id="app">');
      }
    } finally {
      rmSync(staticRoot, { recursive: true, force: true });
    }
  });

  it('requires a Turnstile token before parsing when fully configured', async () => {
    const fetchMock = vi.fn();
    const app = createApp({
      config: config({ turnstileSiteKey: 'public-site-key', turnstileSecretKey: 'server-only-secret' }),
      fetchFn: fetchMock as typeof fetch,
    });

    const response = await postParse(app);
    expect(response.status).toBe(403);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe('TURNSTILE_REQUIRED');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('accepts a valid Turnstile token and sends the real client IP to siteverify', async () => {
    const fetchMock = vi.fn(async (input: unknown, init?: unknown) => {
      const url = String(input);
      if (url === TURNSTILE_SITEVERIFY_URL) return jsonResponse({ success: true });
      if (url.startsWith('https://cdn.syndication.twimg.com/')) return jsonResponse(syndicationPayload());
      throw new Error(`unexpected fetch ${url}`);
    });
    const app = createApp({
      config: config({
        trustedIpHeader: 'cf-connecting-ip',
        turnstileSiteKey: 'public-site-key',
        turnstileSecretKey: 'server-only-secret',
      }),
      fetchFn: fetchMock as typeof fetch,
    });

    const response = await postParse(app, undefined, { 'cf-connecting-ip': '203.0.113.10' }, 'valid-token');
    expect(response.status).toBe(200);
    const verifyCall = fetchMock.mock.calls.find(([input]) => String(input) === TURNSTILE_SITEVERIFY_URL);
    if (!verifyCall) throw new Error('missing siteverify call');
    const body = (verifyCall[1] as unknown as RequestInit).body as URLSearchParams;
    expect(body.get('secret')).toBe('server-only-secret');
    expect(body.get('response')).toBe('valid-token');
    expect(body.get('remoteip')).toBe('203.0.113.10');
  });

  it('rejects failed Turnstile verification before hitting tweet upstreams', async () => {
    const fetchMock = vi.fn(async (input: unknown, init?: unknown) => {
      const url = String(input);
      if (url === TURNSTILE_SITEVERIFY_URL) return jsonResponse({ success: false });
      if (url.startsWith('https://cdn.syndication.twimg.com/')) return jsonResponse(syndicationPayload());
      throw new Error(`unexpected fetch ${url}`);
    });
    const app = createApp({
      config: config({ turnstileSiteKey: 'public-site-key', turnstileSecretKey: 'server-only-secret' }),
      fetchFn: fetchMock as typeof fetch,
    });

    const response = await postParse(app, undefined, {}, 'bad-token');
    expect(response.status).toBe(403);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe('TURNSTILE_FAILED');
    expect(fetchMock.mock.calls.some(([input]) => String(input).startsWith('https://cdn.syndication.twimg.com/'))).toBe(false);
  });

  it('proxies signed downloads with attachment and nosniff headers', async () => {
    const mediaUrl = 'https://pbs.twimg.com/media/example.jpg?name=orig';
    const signedPath = buildSignedPath({ action: 'download', url: mediaUrl, filename: 'example.jpg', secret });
    const fetchMock = vi.fn(async () => new Response('jpeg-bytes', {
      status: 200,
      headers: { 'content-type': 'image/jpeg', 'content-length': '10' },
    }));
    const app = createApp({ config: config(), fetchFn: fetchMock as typeof fetch });

    const response = await app.request(`http://xgrab.test/${signedPath}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-disposition')).toContain('attachment');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await response.text()).toBe('jpeg-bytes');
  });

  it('rejects tampered download signatures', async () => {
    const mediaUrl = 'https://pbs.twimg.com/media/example.jpg?name=orig';
    const signedPath = buildSignedPath({ action: 'download', url: mediaUrl, filename: 'example.jpg', secret });
    const app = createApp({ config: config(), fetchFn: vi.fn() as typeof fetch });
    const response = await app.request(`http://xgrab.test/${signedPath.replace('filename=example.jpg', 'filename=evil.jpg')}`);
    expect(response.status).toBe(401);
  });

  it('rejects even correctly signed non-whitelisted download targets', async () => {
    const signedPath = buildSignedPath({ action: 'download', url: 'https://evil.example/x.jpg', filename: 'x.jpg', secret });
    const app = createApp({ config: config(), fetchFn: vi.fn() as typeof fetch });
    const response = await app.request(`http://xgrab.test/${signedPath}`);
    expect(response.status).toBe(403);
  });

  it('rejects invalid gif signatures before doing any ffmpeg work', async () => {
    const app = createApp({ config: config(), fetchFn: vi.fn() as typeof fetch });
    const response = await app.request('http://xgrab.test/api/gif?url=https%3A%2F%2Fvideo.twimg.com%2Fa.mp4&exp=1&sig=bad');
    expect(response.status).toBe(401);
  });
});
