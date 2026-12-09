import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildContentSecurityPolicy, inlineScriptCspHashes, PERMISSIONS_POLICY } from './security-headers.js';

describe('inlineScriptCspHashes', () => {
  it('hashes inline scripts and ignores external or empty scripts', () => {
    const inlineBody = '\n      console.log("theme");\n    ';
    const html = `<html><head><script>${inlineBody}</script><script type="module" src="./assets/app.js"></script><script>   </script></head></html>`;
    const expected = `sha256-${createHash('sha256').update(inlineBody, 'utf8').digest('base64')}`;

    expect(inlineScriptCspHashes(html)).toEqual([expected]);
  });
});

describe('buildContentSecurityPolicy', () => {
  it('allows only the origins and schemes needed by Xgrab and Turnstile', () => {
    const csp = buildContentSecurityPolicy(['sha256-test']);

    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self' 'sha256-test' https://challenges.cloudflare.com https://static.cloudflareinsights.com");
    expect(csp).toContain("connect-src 'self' https://challenges.cloudflare.com https://cloudflareinsights.com");
    expect(csp).toContain('frame-src https://challenges.cloudflare.com');
    expect(csp).toContain("img-src 'self' https://pbs.twimg.com data: blob:");
    expect(csp).toContain("media-src 'self' https://video.twimg.com blob:");
    expect(csp).toContain("worker-src 'self' blob: https://challenges.cloudflare.com");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it('denies camera, microphone, geolocation, and payment by default', () => {
    expect(PERMISSIONS_POLICY).toBe('camera=(), microphone=(), geolocation=(), payment=()');
  });
});
