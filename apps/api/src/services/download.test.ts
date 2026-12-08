import { describe, expect, it, vi } from 'vitest';
import { limitedByteStream, proxyDownload, type VerifiedMediaQuery } from './download.js';

const query: VerifiedMediaQuery = {
  url: 'https://pbs.twimg.com/media/example.jpg?name=orig',
  filename: 'example.jpg',
  expiresAtSeconds: 2_000_000_000,
};

const limits = { maxBytes: 10, timeoutMs: 1_000 };

function mediaResponse(body: string | null, headers: Record<string, string> = {}, status = 200): Response {
  return new Response(body, {
    status,
    headers: { 'content-type': 'image/jpeg', ...headers },
  });
}

describe('proxyDownload resource and SSRF defenses', () => {
  it('uses manual redirect handling and an upstream timeout signal', async () => {
    let seenInit: RequestInit | undefined;
    const fetchMock = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      seenInit = init;
      return mediaResponse('ok');
    });

    const response = await proxyDownload(query, limits, fetchMock as typeof fetch);
    expect(response.status).toBe(200);
    expect(seenInit?.redirect).toBe('manual');
    expect(seenInit?.signal).toBeInstanceOf(AbortSignal);
  });

  it('rejects upstream redirects instead of following them', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 302 }));
    await expect(proxyDownload(query, limits, fetchMock as typeof fetch)).rejects.toMatchObject({
      status: 502,
      code: 'UPSTREAM_REDIRECT',
    });
  });

  it('rejects declared over-limit downloads before streaming bytes to the client', async () => {
    const fetchMock = vi.fn(async () => mediaResponse('01234567890', { 'content-length': '11' }));
    await expect(proxyDownload(query, limits, fetchMock as typeof fetch)).rejects.toMatchObject({
      status: 413,
      code: 'DOWNLOAD_TOO_LARGE',
    });
  });

  it('rejects non-media content types', async () => {
    const fetchMock = vi.fn(async () => mediaResponse('<html></html>', { 'content-type': 'text/html' }));
    await expect(proxyDownload(query, limits, fetchMock as typeof fetch)).rejects.toMatchObject({
      status: 415,
      code: 'UNSUPPORTED_MEDIA_TYPE',
    });
  });
});

describe('limitedByteStream', () => {
  it('counts actual streamed bytes rather than trusting content-length', async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(6));
        controller.enqueue(new Uint8Array(5));
        controller.close();
      },
    });
    const response = new Response(limitedByteStream(stream, 10));
    await expect(response.text()).rejects.toThrow('Download exceeded maximum size');
  });

  it('passes through bytes unchanged when within the limit', async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('0123456789'));
        controller.close();
      },
    });
    const response = new Response(limitedByteStream(stream, 10));
    expect(await response.text()).toBe('0123456789');
  });
});
