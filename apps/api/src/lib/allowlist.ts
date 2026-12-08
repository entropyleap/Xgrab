export const ALLOWED_MEDIA_HOSTS = new Set(['pbs.twimg.com', 'video.twimg.com', 'ton.twimg.com']);

export type MediaUrlMode = 'download' | 'gif';

export class MediaUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MediaUrlError';
  }
}

export function validateWhitelistedMediaUrl(rawUrl: string, mode: MediaUrlMode = 'download'): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new MediaUrlError('媒体链接格式无效');
  }

  const hostname = url.hostname.toLowerCase();
  const hostAllowed = mode === 'gif' ? hostname === 'video.twimg.com' : ALLOWED_MEDIA_HOSTS.has(hostname);

  if (url.protocol !== 'https:' || !hostAllowed || url.username || url.password || (url.port && url.port !== '443')) {
    throw new MediaUrlError('媒体链接不在允许范围内');
  }

  return url;
}

export function isWhitelistedMediaUrl(rawUrl: unknown, mode: MediaUrlMode = 'download'): rawUrl is string {
  if (typeof rawUrl !== 'string') return false;
  try {
    validateWhitelistedMediaUrl(rawUrl, mode);
    return true;
  } catch {
    return false;
  }
}

export function isAllowedProxyContentType(contentType: string | null): boolean {
  if (!contentType) return false;
  const mime = contentType.split(';', 1)[0]?.trim().toLowerCase() ?? '';
  return mime.startsWith('image/') || mime.startsWith('video/');
}

export function isVideoContentType(contentType: string | null): boolean {
  if (!contentType) return false;
  const mime = contentType.split(';', 1)[0]?.trim().toLowerCase() ?? '';
  return mime.startsWith('video/');
}
