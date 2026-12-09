import { createHash } from 'node:crypto';

export const PERMISSIONS_POLICY = 'camera=(), microphone=(), geolocation=(), payment=()';

export function inlineScriptCspHashes(html: string): string[] {
  const hashes: string[] = [];
  const scriptPattern = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  for (const match of html.matchAll(scriptPattern)) {
    const attributes = match[1] ?? '';
    const body = match[2] ?? '';
    if (/\bsrc\s*=/.test(attributes) || body.trim() === '') continue;
    hashes.push(`sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}`);
  }
  return hashes;
}

export function buildContentSecurityPolicy(scriptHashes: readonly string[] = []): string {
  const inlineScripts = scriptHashes.map((hash) => `'${hash}'`).join(' ');
  const scriptSources = [`'self'`, inlineScripts, 'https://challenges.cloudflare.com', 'https://static.cloudflareinsights.com'].filter(Boolean).join(' ');
  return [
    `default-src 'self'`,
    `script-src ${scriptSources}`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' https://pbs.twimg.com data: blob:`,
    `media-src 'self' https://video.twimg.com blob:`,
    `connect-src 'self' https://challenges.cloudflare.com https://cloudflareinsights.com`,
    `frame-src https://challenges.cloudflare.com`,
    `worker-src 'self' blob: https://challenges.cloudflare.com`,
    `font-src 'self' data:`,
    `manifest-src 'self'`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ].join('; ');
}
