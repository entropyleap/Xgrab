import { t, type MessageKey } from './i18n.svelte';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code?: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const keyByCode: Record<string, MessageKey> = {
  INVALID_URL: 'apiError.invalidUrl',
  INVALID_JSON: 'apiError.invalidJson',
  PAYLOAD_TOO_LARGE: 'apiError.payloadTooLarge',
  RATE_LIMITED: 'apiError.rateLimited',
  TURNSTILE_REQUIRED: 'apiError.turnstileRequired',
  TURNSTILE_FAILED: 'apiError.turnstileFailed',
  TURNSTILE_UNAVAILABLE: 'apiError.turnstileUnavailable',
  TURNSTILE_TIMEOUT: 'apiError.turnstileTimeout',
  TWEET_PARSE_FAILED: 'apiError.tweetParseFailed',
  PARSE_FAILED: 'apiError.tweetParseFailed',
  GIF_BUSY: 'apiError.gifBusy',
  GIF_TOO_LARGE: 'apiError.gifTooLarge',
  GIF_INPUT_TOO_LARGE: 'apiError.gifTooLarge',
  GIF_OUTPUT_TOO_LARGE: 'apiError.gifTooLarge',
  GIF_EMPTY: 'apiError.gifFailed',
  GIF_FFMPEG_FAILED: 'apiError.gifFailed',
  GIF_TIMEOUT: 'apiError.gifFailed',
  INVALID_SIGNATURE: 'apiError.downloadInvalid',
  FORBIDDEN_MEDIA_URL: 'apiError.downloadUnavailable',
  UNSUPPORTED_MEDIA_TYPE: 'apiError.downloadUnavailable',
  UPSTREAM_DOWNLOAD_FAILED: 'apiError.downloadUnavailable',
  UPSTREAM_EMPTY: 'apiError.downloadUnavailable',
  UPSTREAM_ERROR: 'apiError.downloadUnavailable',
  UPSTREAM_REDIRECT: 'apiError.downloadUnavailable',
  UPSTREAM_UNAVAILABLE: 'apiError.downloadUnavailable',
  DOWNLOAD_TOO_LARGE: 'apiError.downloadUnavailable',
  NOT_FOUND: 'apiError.notFound',
  INTERNAL_ERROR: 'apiError.internal',
};

export function apiErrorKey(code?: string): MessageKey {
  return (code && keyByCode[code]) || 'apiError.internal';
}

export function apiErrorMessage(code?: string): string {
  return t(apiErrorKey(code));
}

export function errorKeyFromUnknown(error: unknown, fallback: MessageKey): MessageKey {
  return error instanceof ApiError ? apiErrorKey(error.code) : fallback;
}
