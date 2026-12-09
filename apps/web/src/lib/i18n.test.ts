import { describe, expect, it } from 'vitest';
import { apiErrorKey, apiErrorMessage } from './errors';
import { formatCount, formatDate } from './format';
import { i18n, itemCount, resolveLocale, t, translations, turnstileLanguage } from './i18n.svelte';

describe('i18n locale resolution', () => {
  it('prefers a valid manual localStorage choice over browser languages', () => {
    expect(resolveLocale('zh', ['en-US', 'en'])).toBe('zh');
    expect(resolveLocale('en', ['zh-CN', 'zh'])).toBe('en');
  });

  it('uses the first supported browser language match', () => {
    expect(resolveLocale(null, ['zh-CN', 'en-US'])).toBe('zh');
    expect(resolveLocale(null, ['zh-TW'])).toBe('zh');
    expect(resolveLocale(null, ['fr-FR', 'zh-HK'])).toBe('zh');
    expect(resolveLocale(null, ['en-US', 'zh-CN'])).toBe('en');
  });

  it('falls back to English for unsupported or invalid preferences', () => {
    expect(resolveLocale(null, ['fr-FR', 'de-DE'])).toBe('en');
    expect(resolveLocale('invalid', [])).toBe('en');
    expect(resolveLocale(undefined, [])).toBe('en');
  });
});

describe('i18n messages', () => {
  it('contains no Chinese copy in any English message', () => {
    for (const [key, message] of Object.entries(translations.en)) {
      expect(message, key).not.toMatch(/[\u4e00-\u9fff]/);
    }
  });

  it('interpolates whole messages and formats item plurals', () => {
    i18n.locale = 'en';
    expect(t('media.previewImage', { index: 2 })).toBe('Preview image 2');
    expect(itemCount(1)).toBe('1 item');
    expect(itemCount(3)).toBe('3 items');

    i18n.locale = 'zh';
    expect(t('media.previewImage', { index: 2 })).toBe('预览第 2 张图片');
    expect(itemCount(3)).toBe('3 项');
    i18n.locale = 'en';
  });

  it('provides Turnstile language codes synchronized with the UI locale', () => {
    expect(turnstileLanguage('zh')).toBe('zh-cn');
    expect(turnstileLanguage('en')).toBe('en');
  });
});

describe('localized API errors', () => {
  it('maps backend error codes to English copy', () => {
    i18n.locale = 'en';
    expect(apiErrorKey('RATE_LIMITED')).toBe('apiError.rateLimited');
    expect(apiErrorMessage('RATE_LIMITED')).toBe('Too many requests. Wait a moment and try again.');
    expect(apiErrorMessage('TURNSTILE_FAILED')).toBe('The human check did not pass. Reload the check and try again.');
    expect(apiErrorMessage('GIF_OUTPUT_TOO_LARGE')).toBe('This GIF is too large to convert.');
    expect(apiErrorMessage('TWEET_PARSE_FAILED')).not.toMatch(/[\u4e00-\u9fff]/);

    const backendCodes = [
      'DOWNLOAD_TOO_LARGE', 'FORBIDDEN_MEDIA_URL', 'GIF_BUSY', 'GIF_EMPTY', 'GIF_FFMPEG_FAILED',
      'GIF_INPUT_TOO_LARGE', 'GIF_OUTPUT_TOO_LARGE', 'GIF_TIMEOUT', 'INVALID_JSON',
      'INVALID_SIGNATURE', 'INVALID_URL', 'NOT_FOUND', 'PAYLOAD_TOO_LARGE', 'RATE_LIMITED',
      'TURNSTILE_FAILED', 'TURNSTILE_REQUIRED', 'TURNSTILE_TIMEOUT', 'TURNSTILE_UNAVAILABLE',
      'TWEET_PARSE_FAILED', 'UNSUPPORTED_MEDIA_TYPE', 'UPSTREAM_DOWNLOAD_FAILED', 'UPSTREAM_EMPTY',
      'UPSTREAM_ERROR', 'UPSTREAM_REDIRECT', 'UPSTREAM_UNAVAILABLE',
    ];
    for (const code of backendCodes) {
      expect(apiErrorKey(code), code).not.toBe('apiError.internal');
    }
  });

  it('maps backend error codes to Chinese copy and uses a safe fallback', () => {
    i18n.locale = 'zh';
    expect(apiErrorMessage('RATE_LIMITED')).toBe('请求太频繁了，请稍后再试。');
    expect(apiErrorMessage('UNKNOWN_CODE')).toBe('服务器暂时无法完成请求，请稍后再试。');
    i18n.locale = 'en';
  });
});

describe('locale-aware formatting', () => {
  it('formats compact counts differently in English and Chinese', () => {
    expect(formatCount(1200, 'en')).toBe('1.2K');
    expect(formatCount(3_400_000, 'en')).toBe('3.4M');
    expect(formatCount(1200, 'zh')).toBe('1200');
    expect(formatCount(12_000, 'zh')).toBe('1.2万');
    expect(formatCount(999, 'en')).toBe('999');
  });

  it('formats dates with the active language family', () => {
    const value = '2026-01-02T03:04:00Z';
    expect(formatDate(value, 'en')).not.toBe(formatDate(value, 'zh'));
    expect(formatDate(value, 'en')).not.toMatch(/[\u4e00-\u9fff]/);
  });
});
