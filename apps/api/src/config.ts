import { randomBytes } from 'node:crypto';
import { parseAllowedOrigins } from './lib/cross-site.js';

export interface AppConfig {
  nodeEnv: string;
  host: string;
  port: number;
  signingSecret: string;
  ephemeralSigningSecret: boolean;
  trustedIpHeader?: string;
  allowedOrigins?: string[];
  turnstileSiteKey?: string;
  turnstileSecretKey?: string;
  maxGifConcurrency: number;
  maxGifInputBytes: number;
  gifFfmpegTimeoutMs: number;
  ffmpegPath: string;
  rateLimitParsePerMinute: number;
  rateLimitDownloadPerMinute: number;
  rateLimitGifPerMinute: number;
  parseCacheTtlMs: number;
  parseCacheMaxEntries: number;
  downloadUpstreamTimeoutMs: number;
  maxDownloadBytes: number;
  maxGifOutputBytes: number;
}

type Env = Record<string, string | undefined>;

function positiveInteger(env: Env, key: string, fallback: number): number {
  const raw = env[key];
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${key} must be a positive integer`);
  }
  return value;
}

export function loadConfig(env: Env = process.env): AppConfig {
  const nodeEnv = env.NODE_ENV ?? 'development';
  const configuredSecret = env.MEDIA_SIGNING_SECRET?.trim() ?? '';
  const ephemeralSigningSecret = configuredSecret.length === 0;

  if (!ephemeralSigningSecret && configuredSecret.length < 32) {
    throw new Error('MEDIA_SIGNING_SECRET must be at least 32 characters');
  }
  if (nodeEnv === 'production' && ephemeralSigningSecret) {
    throw new Error('MEDIA_SIGNING_SECRET is required in production');
  }

  return {
    nodeEnv,
    host: env.API_HOST ?? '127.0.0.1',
    port: positiveInteger(env, 'API_PORT', 8788),
    signingSecret: configuredSecret || randomBytes(32).toString('hex'),
    ephemeralSigningSecret,
    trustedIpHeader: env.TRUSTED_IP_HEADER?.trim().toLowerCase() || undefined,
    allowedOrigins: parseAllowedOrigins(env.ALLOWED_ORIGINS),
    turnstileSiteKey: env.TURNSTILE_SITE_KEY?.trim() || undefined,
    turnstileSecretKey: env.TURNSTILE_SECRET_KEY?.trim() || undefined,
    maxGifConcurrency: positiveInteger(env, 'MAX_GIF_CONCURRENCY', 2),
    maxGifInputBytes: positiveInteger(env, 'MAX_GIF_INPUT_BYTES', 15 * 1024 * 1024),
    gifFfmpegTimeoutMs: positiveInteger(env, 'GIF_FFMPEG_TIMEOUT_MS', 25_000),
    ffmpegPath: env.FFMPEG_PATH?.trim() || '/usr/bin/ffmpeg',
    rateLimitParsePerMinute: positiveInteger(env, 'RATE_LIMIT_PARSE_PER_MINUTE', 30),
    rateLimitDownloadPerMinute: positiveInteger(env, 'RATE_LIMIT_DOWNLOAD_PER_MINUTE', 120),
    rateLimitGifPerMinute: positiveInteger(env, 'RATE_LIMIT_GIF_PER_MINUTE', 4),
    parseCacheTtlMs: positiveInteger(env, 'PARSE_CACHE_TTL_MS', 5 * 60 * 1000),
    parseCacheMaxEntries: positiveInteger(env, 'PARSE_CACHE_MAX_ENTRIES', 500),
    downloadUpstreamTimeoutMs: positiveInteger(env, 'DOWNLOAD_UPSTREAM_TIMEOUT_MS', 30_000),
    maxDownloadBytes: positiveInteger(env, 'MAX_DOWNLOAD_BYTES', 64 * 1024 * 1024),
    maxGifOutputBytes: positiveInteger(env, 'MAX_GIF_OUTPUT_BYTES', 20 * 1024 * 1024),
  };
}
