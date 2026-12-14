import { createMiddleware } from 'hono/factory';
import { HttpError } from './errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function parseAllowedOrigins(raw: string | undefined): string[] {
  const origins: string[] = [];
  for (const item of (raw ?? '').split(',')) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    try {
      origins.push(new URL(trimmed).origin);
    } catch {
      throw new Error(`ALLOWED_ORIGINS contains an invalid origin: ${trimmed}`);
    }
  }
  return origins;
}

/**
 * Rejects cross-site browser requests to state-changing endpoints.
 * - A request without Origin (curl, server-to-server) passes the origin check.
 * - A request with Origin must match the host the client addressed (the request URL host) or ALLOWED_ORIGINS.
 * - The body must be declared application/json, which a cross-site HTML form cannot send.
 */
export function crossSiteGuard(allowedOrigins: readonly string[] = []) {
  return createMiddleware(async (c, next) => {
    if (SAFE_METHODS.has(c.req.method)) return next();

    const origin = c.req.header('origin')?.trim();
    if (origin) {
      let originHost = '';
      try {
        originHost = new URL(origin).host.toLowerCase();
      } catch {
        originHost = '';
      }
      const requestHost = new URL(c.req.url).host.toLowerCase();
      if ((originHost === '' || originHost !== requestHost) && !allowedOrigins.includes(origin)) {
        throw new HttpError(403, 'CROSS_SITE_REQUEST', '不允许跨站请求');
      }
    }

    const mime = c.req.header('content-type')?.split(';', 1)[0]?.trim().toLowerCase() ?? '';
    if (mime !== 'application/json') {
      throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', '请求必须使用 application/json');
    }
    return next();
  });
}
