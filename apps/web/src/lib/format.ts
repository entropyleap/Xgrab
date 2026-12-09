import { i18n, localeForIntl, t, type Locale } from './i18n.svelte';

function currentLocale(locale?: Locale): Locale {
  return locale ?? i18n.locale;
}

function trimDecimal(value: number): string {
  return value.toFixed(1).replace(/\.0$/, '');
}

export function formatBitrate(bitrate?: number, locale?: Locale): string {
  if (!bitrate) return t('format.unknownBitrate', {}, currentLocale(locale));
  return `${(bitrate / 1_000_000).toFixed(bitrate >= 1_000_000 ? 1 : 2)} Mbps`;
}

export function formatDimensions(width?: number, height?: number, locale?: Locale): string {
  return width && height ? `${width}×${height}` : t('format.unknownDimensions', {}, currentLocale(locale));
}

export function formatDuration(durationMs?: number, locale?: Locale): string {
  if (!durationMs || durationMs <= 0) return t('format.unknownDuration', {}, currentLocale(locale));
  const totalSeconds = Math.round(durationMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes > 0 ? `${minutes}:${String(seconds).padStart(2, '0')}` : `0:${String(seconds).padStart(2, '0')}`;
}

export function formatCount(value?: number, locale?: Locale): string {
  if (value === undefined) return '—';
  const resolvedLocale = currentLocale(locale);
  if (resolvedLocale === 'zh') {
    if (value >= 10_000) return `${trimDecimal(value / 10_000)}万`;
    return String(value);
  }
  if (value >= 1_000_000) return `${trimDecimal(value / 1_000_000)}M`;
  if (value >= 1_000) return `${trimDecimal(value / 1_000)}K`;
  return String(value);
}

export function formatDate(value?: string, locale?: Locale): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(localeForIntl(currentLocale(locale)), { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function filenameFromContentDisposition(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]);
    } catch {
      return fallback;
    }
  }
  const asciiMatch = /filename="?([^";]+)"?/i.exec(header);
  return asciiMatch?.[1] ?? fallback;
}
