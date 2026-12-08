import { describe, expect, it, vi } from 'vitest';
import { TURNSTILE_SITEVERIFY_URL, verifyTurnstileToken } from './turnstile.js';

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('verifyTurnstileToken', () => {
  it('posts secret, token, and real client IP to Cloudflare siteverify', async () => {
    const fetchMock = vi.fn(async (_input: unknown, _init?: unknown) => jsonResponse({ success: true }));
    await verifyTurnstileToken({
      secretKey: 'test-turnstile-secret',
      token: 'test-token',
      remoteIp: '203.0.113.10',
      fetchFn: fetchMock as typeof fetch,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe(TURNSTILE_SITEVERIFY_URL);
    const body = (init as unknown as RequestInit).body as URLSearchParams;
    expect(body.get('secret')).toBe('test-turnstile-secret');
    expect(body.get('response')).toBe('test-token');
    expect(body.get('remoteip')).toBe('203.0.113.10');
  });

  it('rejects missing tokens before contacting Cloudflare', async () => {
    const fetchMock = vi.fn();
    await expect(
      verifyTurnstileToken({
        secretKey: 'test-turnstile-secret',
        fetchFn: fetchMock as typeof fetch,
      }),
    ).rejects.toMatchObject({ status: 403, code: 'TURNSTILE_REQUIRED' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects failed verification with a clear client-facing error', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ success: false, 'error-codes': ['invalid-input-response'] }));
    await expect(
      verifyTurnstileToken({
        secretKey: 'test-turnstile-secret',
        token: 'bad-token',
        fetchFn: fetchMock as typeof fetch,
      }),
    ).rejects.toMatchObject({ status: 403, code: 'TURNSTILE_FAILED' });
  });

  it('fails closed with unavailable when siteverify returns a non-2xx response', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({}, 502));
    await expect(
      verifyTurnstileToken({
        secretKey: 'test-turnstile-secret',
        token: 'test-token',
        fetchFn: fetchMock as typeof fetch,
      }),
    ).rejects.toMatchObject({ status: 503, code: 'TURNSTILE_UNAVAILABLE' });
  });

  it('times out slow siteverify requests', async () => {
    const fetchMock = vi.fn((_input: unknown, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const error = new Error('aborted');
          error.name = 'AbortError';
          reject(error);
        });
      });
    });

    await expect(
      verifyTurnstileToken({
        secretKey: 'test-turnstile-secret',
        token: 'test-token',
        fetchFn: fetchMock as typeof fetch,
        timeoutMs: 5,
      }),
    ).rejects.toMatchObject({ status: 504, code: 'TURNSTILE_TIMEOUT' });
  });
});
