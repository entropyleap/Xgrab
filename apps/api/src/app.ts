import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getConnInfo } from '@hono/node-server/conninfo';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { createMiddleware } from 'hono/factory';
import { z } from 'zod';
import type { AppConfig } from './config.js';
import { TtlCache } from './lib/cache.js';
import { rateLimitIdentity } from './lib/client-ip.js';
import { crossSiteGuard } from './lib/cross-site.js';
import { HttpError, isHttpError } from './lib/errors.js';
import { FixedWindowRateLimiter } from './lib/rate-limit.js';
import { buildContentSecurityPolicy, inlineScriptCspHashes, PERMISSIONS_POLICY } from './lib/security-headers.js';
import { Semaphore, SemaphoreFullError } from './lib/semaphore.js';
import { extractTweetId } from './lib/tweet-link.js';
import { convertGif } from './services/gif.js';
import { proxyDownload, verifySignedMediaQuery } from './services/download.js';
import { injectTurnstileSiteKey } from './services/html.js';
import { resolveTweet, TweetParseError } from './services/parse.js';
import { toParseResponse } from './services/response.js';
import { verifyTurnstileToken } from './services/turnstile.js';
import type { NormalizedTweet } from './types.js';

const parseBodySchema = z.object({
  url: z.string().trim().min(1).max(2048),
  turnstileToken: z.string().trim().min(1).max(4096).optional(),
});

export interface CreateAppOptions {
  config: AppConfig;
  fetchFn?: typeof fetch;
  staticRoot?: string;
}

function errorResponse(c: Context, status: number, code: string, message: string) {
  return c.json({ error: { code, message } }, status as never);
}

function resolveClientIp(c: Context, trustedIpHeader?: string): string {
  if (trustedIpHeader) {
    const headerValue = c.req.header(trustedIpHeader)?.split(',')[0]?.trim();
    if (headerValue) return headerValue;
  }
  try {
    return getConnInfo(c).remote.address ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

function rateLimitMiddleware(input: {
  limiter: FixedWindowRateLimiter;
  namespace: string;
  limit: number;
  windowMs: number;
  trustedIpHeader?: string;
}) {
  return createMiddleware(async (c, next) => {
    const ip = resolveClientIp(c, input.trustedIpHeader);
    const result = input.limiter.consume(`${input.namespace}:${rateLimitIdentity(ip)}`, input.limit, input.windowMs);
    c.header('x-ratelimit-limit', String(input.limit));
    c.header('x-ratelimit-remaining', String(result.remaining));
    c.header('x-ratelimit-reset', String(Math.ceil(result.resetAt / 1000)));

    if (!result.allowed) {
      c.header('retry-after', String(result.retryAfterSeconds));
      return errorResponse(c, 429, 'RATE_LIMITED', '请求太频繁了，请稍后再试');
    }
    await next();
  });
}

function securityHeaders(scriptHashes: readonly string[]) {
  return createMiddleware(async (c, next) => {
    await next();
    c.header('x-content-type-options', 'nosniff');
    c.header('referrer-policy', 'no-referrer');
    c.header('x-frame-options', 'DENY');
    c.header('permissions-policy', PERMISSIONS_POLICY);
    if (c.res.headers.get('content-type')?.toLowerCase().startsWith('text/html')) {
      c.header('content-security-policy', buildContentSecurityPolicy(scriptHashes));
    }
  });
}

export function createApp({ config, fetchFn = fetch, staticRoot }: CreateAppOptions) {
  const app = new Hono();
  const parseCache = new TtlCache<string, NormalizedTweet>(config.parseCacheTtlMs, config.parseCacheMaxEntries);
  const limiter = new FixedWindowRateLimiter();
  const gifSemaphore = new Semaphore(config.maxGifConcurrency);
  const minuteMs = 60_000;
  const turnstileEnabled = Boolean(config.turnstileSiteKey && config.turnstileSecretKey);
  const indexPath = staticRoot ? join(staticRoot, 'index.html') : null;
  const injectedIndexHtml = indexPath && existsSync(indexPath)
    ? injectTurnstileSiteKey(readFileSync(indexPath, 'utf8'), turnstileEnabled ? config.turnstileSiteKey : undefined)
    : null;
  const scriptHashes = injectedIndexHtml ? inlineScriptCspHashes(injectedIndexHtml) : [];

  app.use('*', securityHeaders(scriptHashes));
  app.use('/api/*', crossSiteGuard(config.allowedOrigins));
  app.use(
    '/api/*',
    bodyLimit({
      maxSize: 4096,
      onError: () => {
        throw new HttpError(413, 'PAYLOAD_TOO_LARGE', '请求体过大');
      },
    }),
  );

  app.get('/api/health', (c) => c.json({ status: 'ok', service: 'xgrab' }));

  app.get('/api/config', (c) =>
    c.json({
      turnstileSiteKey: turnstileEnabled ? (config.turnstileSiteKey ?? null) : null,
    }),
  );

  app.post(
    '/api/parse',
    rateLimitMiddleware({
      limiter,
      namespace: 'parse',
      limit: config.rateLimitParsePerMinute,
      windowMs: minuteMs,
      trustedIpHeader: config.trustedIpHeader,
    }),
    async (c) => {
      let rawBody: unknown;
      try {
        rawBody = await c.req.json();
      } catch {
        throw new HttpError(400, 'INVALID_JSON', '请求体必须是 JSON');
      }

      const parsed = parseBodySchema.safeParse(rawBody);
      if (!parsed.success) {
        throw new HttpError(400, 'INVALID_URL', '请输入有效的 X/Twitter 推文链接');
      }

      const tweetId = extractTweetId(parsed.data.url);
      if (!tweetId) {
        throw new HttpError(400, 'INVALID_URL', '请输入有效的 X/Twitter 推文链接');
      }

      if (turnstileEnabled) {
        await verifyTurnstileToken({
          secretKey: config.turnstileSecretKey ?? '',
          token: parsed.data.turnstileToken,
          remoteIp: resolveClientIp(c, config.trustedIpHeader),
          fetchFn,
        });
      }

      let tweet = parseCache.get(tweetId);
      if (!tweet) {
        try {
          tweet = await resolveTweet(tweetId, fetchFn);
        } catch (error) {
          if (error instanceof TweetParseError) {
            throw new HttpError(502, 'TWEET_PARSE_FAILED', error.message);
          }
          throw error;
        }
        parseCache.set(tweetId, tweet);
      }

      return c.json(toParseResponse(tweet, config.signingSecret));
    },
  );

  app.get(
    '/api/download',
    rateLimitMiddleware({
      limiter,
      namespace: 'download',
      limit: config.rateLimitDownloadPerMinute,
      windowMs: minuteMs,
      trustedIpHeader: config.trustedIpHeader,
    }),
    async (c) => {
      const query = verifySignedMediaQuery(new URL(c.req.url).searchParams, 'download', config.signingSecret);
      return proxyDownload(
        query,
        { maxBytes: config.maxDownloadBytes, timeoutMs: config.downloadUpstreamTimeoutMs },
        fetchFn,
      );
    },
  );

  app.get(
    '/api/gif',
    rateLimitMiddleware({
      limiter,
      namespace: 'gif',
      limit: config.rateLimitGifPerMinute,
      windowMs: minuteMs,
      trustedIpHeader: config.trustedIpHeader,
    }),
    async (c) => {
      const query = verifySignedMediaQuery(new URL(c.req.url).searchParams, 'gif', config.signingSecret);
      try {
        return await gifSemaphore.run(() => convertGif(query, config, fetchFn));
      } catch (error) {
        if (error instanceof SemaphoreFullError) {
          throw new HttpError(429, 'GIF_BUSY', 'GIF 转码队列已满，请稍后再试');
        }
        throw error;
      }
    },
  );

  app.all('/api/*', (c) => errorResponse(c, 404, 'NOT_FOUND', '接口不存在'));

  if (staticRoot && existsSync(staticRoot)) {
    const htmlCacheHeaders = {
      'cache-control': 'public, max-age=60, stale-while-revalidate=3600',
      'cdn-cache-control': 'public, max-age=600, stale-while-revalidate=3600',
    };
    const serveIndexHtml = (c: Context) => {
      c.header('cache-control', htmlCacheHeaders['cache-control']);
      c.header('cdn-cache-control', htmlCacheHeaders['cdn-cache-control']);
      return c.html(injectedIndexHtml!);
    };

    app.use('/assets/*', async (c, next) => {
      await next();
      if (c.res.status === 200) {
        c.header('cache-control', 'public, max-age=31536000, immutable');
      }
    });

    app.use('/icon.svg', async (c, next) => {
      await next();
      if (c.res.status === 200) {
        c.header('cache-control', 'public, max-age=86400');
      }
    });

    app.use('/og-image.png', async (c, next) => {
      await next();
      if (c.res.status === 200) {
        c.header('cache-control', 'public, max-age=86400');
      }
    });

    if (injectedIndexHtml) {
      app.get('/', serveIndexHtml);
      app.get('/index.html', serveIndexHtml);
    }

    app.use('/*', serveStatic({ root: staticRoot }));
    // A missing file must be a real 404. Answering with the SPA shell turns a stale hashed asset into a cached "200 HTML".
    app.get('*', (c, next) => {
      const path = c.req.path;
      if (path.startsWith('/assets/') || /\.[A-Za-z0-9]+$/.test(path)) {
        c.header('cache-control', 'no-store');
        return errorResponse(c, 404, 'NOT_FOUND', '资源不存在');
      }
      return next();
    });
    if (injectedIndexHtml) {
      app.get('*', serveIndexHtml);
    } else {
      app.get(
        '*',
        serveStatic({
          root: staticRoot,
          rewriteRequestPath: () => '/index.html',
        }),
      );
    }
  } else {
    app.get('/', (c) => c.json({ service: 'xgrab-api', ok: true }));
  }

  app.notFound((c) => errorResponse(c, 404, 'NOT_FOUND', '页面不存在'));
  app.onError((error, c) => {
    if (isHttpError(error)) {
      return errorResponse(c, error.status, error.code, error.message);
    }
    return errorResponse(c, 500, 'INTERNAL_ERROR', '服务器暂时无法完成请求，请稍后再试');
  });

  return app;
}
