import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

describe('loadConfig security defaults', () => {
  it('fails closed in production when MEDIA_SIGNING_SECRET is missing', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow('MEDIA_SIGNING_SECRET is required in production');
  });

  it('rejects weak signing secrets in every environment', () => {
    expect(() => loadConfig({ NODE_ENV: 'production', MEDIA_SIGNING_SECRET: 'short' })).toThrow('at least 32 characters');
    expect(() => loadConfig({ NODE_ENV: 'development', MEDIA_SIGNING_SECRET: 'short' })).toThrow('at least 32 characters');
  });

  it('allows an ephemeral secret only outside production', () => {
    const config = loadConfig({ NODE_ENV: 'development' });
    expect(config.ephemeralSigningSecret).toBe(true);
    expect(config.signingSecret).toMatch(/^[a-f0-9]{64}$/);
  });

  it('uses bounded download and GIF resource defaults', () => {
    const config = loadConfig({ NODE_ENV: 'test' });
    expect(config.downloadUpstreamTimeoutMs).toBe(30_000);
    expect(config.maxDownloadBytes).toBe(64 * 1024 * 1024);
    expect(config.maxGifInputBytes).toBe(15 * 1024 * 1024);
    expect(config.maxGifOutputBytes).toBe(20 * 1024 * 1024);
  });

  it('loads optional Turnstile keys without requiring them for local development', () => {
    const disabled = loadConfig({ NODE_ENV: 'test' });
    expect(disabled.turnstileSiteKey).toBeUndefined();
    expect(disabled.turnstileSecretKey).toBeUndefined();

    const enabled = loadConfig({
      NODE_ENV: 'test',
      TURNSTILE_SITE_KEY: ' public-site-key ',
      TURNSTILE_SECRET_KEY: ' server-only-secret ',
    });
    expect(enabled.turnstileSiteKey).toBe('public-site-key');
    expect(enabled.turnstileSecretKey).toBe('server-only-secret');
  });
});
