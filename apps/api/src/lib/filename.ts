import { extname } from 'node:path';

export function extensionFromUrl(rawUrl: string, fallback: string): string {
  try {
    const ext = extname(new URL(rawUrl).pathname).toLowerCase();
    return /^\.[a-z0-9]{1,8}$/.test(ext) ? ext : fallback;
  } catch {
    return fallback;
  }
}

export function safeFilename(parts: Array<string | number | undefined>, extension: string): string {
  const stem = parts
    .filter((part): part is string | number => part !== undefined && part !== '')
    .join('-')
    .normalize('NFKD')
    .replace(/[^\w.-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 110) || 'xgrab-media';
  return `${stem}${extension}`;
}

export function contentDisposition(filename: string): string {
  const ascii = (filename
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\/:;]/g, '_')
    .slice(0, 180) || 'xgrab-media');
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16)}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}
