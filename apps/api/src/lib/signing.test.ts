import { describe, expect, it } from 'vitest';
import { buildSignedPath, isExpired, signPayload, verifySignature } from './signing.js';

const secret = 'test-secret-with-at-least-32-chars';

describe('HMAC signing', () => {
  const payload = {
    action: 'download' as const,
    url: 'https://pbs.twimg.com/media/example.jpg?name=orig',
    expiresAtSeconds: 1_800_000_000,
    filename: 'xgrab.jpg',
  };

  it('verifies a valid signature', () => {
    const signature = signPayload(payload, secret);
    expect(verifySignature(payload, signature, secret)).toBe(true);
  });

  it('rejects tampered URL, action, filename, expiry, or malformed signatures', () => {
    const signature = signPayload(payload, secret);
    expect(verifySignature({ ...payload, url: 'https://evil.example/x' }, signature, secret)).toBe(false);
    expect(verifySignature({ ...payload, action: 'gif' }, signature, secret)).toBe(false);
    expect(verifySignature({ ...payload, filename: 'evil.jpg' }, signature, secret)).toBe(false);
    expect(verifySignature({ ...payload, expiresAtSeconds: payload.expiresAtSeconds + 1 }, signature, secret)).toBe(false);
    expect(verifySignature(payload, 'not-a-signature', secret)).toBe(false);
  });

  it('builds signed paths containing expiry and signature', () => {
    const path = buildSignedPath({ action: 'download', url: payload.url, filename: payload.filename, secret, nowSeconds: 1_000 });
    const params = new URL(`https://xgrab.local${path}`).searchParams;
    expect(params.get('url')).toBe(payload.url);
    expect(params.get('exp')).toBe(String(1_000 + 5 * 60));
    expect(params.get('sig')).toMatch(/^[a-f0-9]{64}$/);
    expect(isExpired(Number(params.get('exp')), 1_000)).toBe(false);
    expect(isExpired(Number(params.get('exp')), 1_000 + 5 * 60)).toBe(true);
  });
});
