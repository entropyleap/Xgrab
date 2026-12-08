import { contentDisposition } from '../lib/filename.js';
import { isAllowedProxyContentType, validateWhitelistedMediaUrl } from '../lib/allowlist.js';
import { HttpError } from '../lib/errors.js';
import { isExpired, verifySignature, type SignedAction } from '../lib/signing.js';

export interface VerifiedMediaQuery {
  url: string;
  filename?: string;
  expiresAtSeconds: number;
}

export interface DownloadResourceLimits {
  maxBytes: number;
  timeoutMs: number;
}

function formatBytesAsMiB(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1024 / 1024))}MB`;
}

class DownloadLimitExceededError extends Error {
  constructor() {
    super('Download exceeded maximum size');
    this.name = 'DownloadLimitExceededError';
  }
}

export function limitedByteStream(body: ReadableStream<Uint8Array>, maxBytes: number): ReadableStream<Uint8Array> {
  let total = 0;
  return body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      total += chunk.byteLength;
      if (total > maxBytes) {
        controller.error(new DownloadLimitExceededError());
        return;
      }
      controller.enqueue(chunk);
    },
  }));
}

async function cancelUpstreamBody(response: Response): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
  }
}

export function verifySignedMediaQuery(params: URLSearchParams, action: SignedAction, secret: string): VerifiedMediaQuery {
  const url = params.get('url') ?? '';
  const sig = params.get('sig') ?? '';
  const expRaw = params.get('exp') ?? '';
  const filename = params.get('filename') ?? undefined;
  const expiresAtSeconds = Number(expRaw);

  if (!url || !sig || !Number.isInteger(expiresAtSeconds)) {
    throw new HttpError(401, 'INVALID_SIGNATURE', '下载链接无效，请重新解析推文');
  }
  if (filename && filename.length > 180) {
    throw new HttpError(401, 'INVALID_SIGNATURE', '下载链接无效，请重新解析推文');
  }

  const payload = { action, url, expiresAtSeconds, filename };
  if (!verifySignature(payload, sig, secret) || isExpired(expiresAtSeconds)) {
    throw new HttpError(401, 'INVALID_SIGNATURE', '下载链接已过期或无效，请重新解析推文');
  }

  return { url, filename, expiresAtSeconds };
}

export async function proxyDownload(
  query: VerifiedMediaQuery,
  limits: DownloadResourceLimits,
  fetchFn: typeof fetch = fetch,
): Promise<Response> {
  let target: URL;
  try {
    target = validateWhitelistedMediaUrl(query.url, 'download');
  } catch {
    throw new HttpError(403, 'FORBIDDEN_MEDIA_URL', '该媒体地址不在允许下载的范围内');
  }

  let upstream: Response;
  try {
    upstream = await fetchFn(target, {
      redirect: 'manual',
      signal: AbortSignal.timeout(limits.timeoutMs),
      headers: { 'user-agent': 'Xgrab/1.0 (+self-hosted media helper)' },
    });
  } catch {
    throw new HttpError(502, 'UPSTREAM_UNAVAILABLE', '暂时无法连接 X 媒体服务器，请稍后再试');
  }

  if (upstream.status >= 300 && upstream.status < 400) {
    await cancelUpstreamBody(upstream);
    throw new HttpError(502, 'UPSTREAM_REDIRECT', '媒体服务器返回了不允许跟随的重定向');
  }
  if (!upstream.ok) {
    await cancelUpstreamBody(upstream);
    throw new HttpError(502, 'UPSTREAM_ERROR', `媒体服务器暂时不可用（HTTP ${upstream.status}）`);
  }

  const contentType = upstream.headers.get('content-type');
  if (!isAllowedProxyContentType(contentType)) {
    await cancelUpstreamBody(upstream);
    throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', '上游返回的内容不是允许下载的图片或视频');
  }
  if (!upstream.body) {
    throw new HttpError(502, 'UPSTREAM_EMPTY', '媒体服务器没有返回内容');
  }

  const contentLengthRaw = upstream.headers.get('content-length');
  const contentLength = contentLengthRaw && /^\d+$/.test(contentLengthRaw) ? Number(contentLengthRaw) : undefined;
  if (contentLength !== undefined && contentLength > limits.maxBytes) {
    await cancelUpstreamBody(upstream);
    throw new HttpError(413, 'DOWNLOAD_TOO_LARGE', `媒体超过 ${formatBytesAsMiB(limits.maxBytes)} 下载上限`);
  }

  const headers = new Headers({
    'content-type': contentType ?? 'application/octet-stream',
    'content-disposition': contentDisposition(query.filename ?? 'xgrab-media'),
    'x-content-type-options': 'nosniff',
    'cache-control': 'private, no-store',
  });
  if (contentLength !== undefined) headers.set('content-length', String(contentLength));

  return new Response(limitedByteStream(upstream.body, limits.maxBytes), { status: 200, headers });
}
