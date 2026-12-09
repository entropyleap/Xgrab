import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import { isVideoContentType, validateWhitelistedMediaUrl } from '../lib/allowlist.js';
import { HttpError } from '../lib/errors.js';
import { contentDisposition } from '../lib/filename.js';
import type { AppConfig } from '../config.js';
import type { VerifiedMediaQuery } from './download.js';

function formatBytesAsMiB(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1024 / 1024))}MB`;
}

class InputTooLargeError extends Error {
  constructor() {
    super('GIF input exceeded maximum size');
    this.name = 'InputTooLargeError';
  }
}

async function downloadInputToFile(target: URL, destination: string, maxBytes: number, timeoutMs: number, fetchFn: typeof fetch): Promise<void> {
  let upstream: Response;
  try {
    upstream = await fetchFn(target, {
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'user-agent': 'Xgrab/1.0 (+self-hosted media helper)' },
    });
  } catch {
    throw new HttpError(502, 'UPSTREAM_UNAVAILABLE', '暂时无法连接 X 视频服务器，请稍后再试');
  }

  if (upstream.status >= 300 && upstream.status < 400) {
    throw new HttpError(502, 'UPSTREAM_REDIRECT', '视频服务器返回了不允许跟随的重定向');
  }
  if (!upstream.ok) {
    throw new HttpError(502, 'UPSTREAM_ERROR', `视频服务器暂时不可用（HTTP ${upstream.status}）`);
  }
  if (!isVideoContentType(upstream.headers.get('content-type'))) {
    throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', 'GIF 转码来源不是允许的视频内容');
  }
  if (!upstream.body) {
    throw new HttpError(502, 'UPSTREAM_EMPTY', '视频服务器没有返回内容');
  }

  const contentLength = Number(upstream.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new HttpError(413, 'GIF_INPUT_TOO_LARGE', `视频超过 ${formatBytesAsMiB(maxBytes)} 输入上限，无法在当前服务器转为 GIF`);
  }

  let total = 0;
  const counter = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      total += chunk.byteLength;
      if (total > maxBytes) {
        callback(new InputTooLargeError());
        return;
      }
      callback(null, chunk);
    },
  });

  try {
    const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeWebReadableStream<Buffer>);
    await pipeline(nodeStream, counter, createWriteStream(destination));
  } catch (error) {
    if (error instanceof InputTooLargeError) {
      throw new HttpError(413, 'GIF_INPUT_TOO_LARGE', `视频超过 ${formatBytesAsMiB(maxBytes)} 输入上限，无法在当前服务器转为 GIF`);
    }
    throw new HttpError(502, 'UPSTREAM_DOWNLOAD_FAILED', '下载待转码视频失败，请稍后再试');
  }
}

function ffmpegError(logMessage: string, stderr: string): HttpError {
  const detail = stderr.trim();
  console.error(detail ? `[xgrab] ${logMessage}\n${detail}` : `[xgrab] ${logMessage}`);
  return new HttpError(502, 'GIF_FFMPEG_FAILED', 'GIF 转码失败，请稍后再试');
}

async function runFfmpeg(ffmpegPath: string, args: string[], timeoutMs: number): Promise<void> {
  if (timeoutMs <= 0) {
    throw new HttpError(502, 'GIF_TIMEOUT', 'GIF 转码超时，请稍后再试');
  }

  await new Promise<void>((resolve, reject) => {
    let stderr = '';
    let timedOut = false;
    let settled = false;
    const child = spawn(ffmpegPath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);

    child.stderr?.on('data', (chunk: Buffer) => {
      stderr = `${stderr}${chunk.toString('utf8')}`.slice(-4000);
    });
    child.on('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(ffmpegError(`无法启动 ffmpeg：${error.message}`, stderr));
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (timedOut) {
        reject(new HttpError(502, 'GIF_TIMEOUT', `GIF 转码超过 ${Math.max(1, Math.round(timeoutMs / 1000))} 秒上限，已中止`));
      } else if (code !== 0) {
        reject(ffmpegError('GIF 转码失败', stderr));
      } else {
        resolve();
      }
    });
  });
}

export async function convertGif(query: VerifiedMediaQuery, config: Pick<AppConfig, 'maxGifInputBytes' | 'maxGifOutputBytes' | 'gifFfmpegTimeoutMs' | 'ffmpegPath'>, fetchFn: typeof fetch = fetch): Promise<Response> {
  let target: URL;
  try {
    target = validateWhitelistedMediaUrl(query.url, 'gif');
  } catch {
    throw new HttpError(403, 'FORBIDDEN_MEDIA_URL', 'GIF 转码只允许 X 视频服务器地址');
  }

  const tempDir = await mkdtemp(join(tmpdir(), 'xgrab-gif-'));
  const inputPath = join(tempDir, 'input.mp4');
  const palettePath = join(tempDir, 'palette.png');
  const outputPath = join(tempDir, 'output.gif');

  try {
    await downloadInputToFile(target, inputPath, config.maxGifInputBytes, config.gifFfmpegTimeoutMs, fetchFn);

    const scaleAndFps = 'fps=15,scale=min(720\\,iw):-2:flags=lanczos';
    const deadline = Date.now() + config.gifFfmpegTimeoutMs;
    await runFfmpeg(
      config.ffmpegPath,
      ['-hide_banner', '-loglevel', 'error', '-y', '-i', inputPath, '-vf', `${scaleAndFps},palettegen`, '-threads', '1', palettePath],
      deadline - Date.now(),
    );
    await runFfmpeg(
      config.ffmpegPath,
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-i',
        inputPath,
        '-i',
        palettePath,
        '-filter_complex',
        `[0:v]${scaleAndFps}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4`,
        '-threads',
        '1',
        outputPath,
      ],
      deadline - Date.now(),
    );

    const outputInfo = await stat(outputPath).catch(() => undefined);
    if (!outputInfo || outputInfo.size === 0) {
      throw new HttpError(502, 'GIF_EMPTY', 'GIF 转码没有产生有效文件');
    }
    if (outputInfo.size > config.maxGifOutputBytes) {
      throw new HttpError(413, 'GIF_OUTPUT_TOO_LARGE', `转码后的 GIF 超过 ${formatBytesAsMiB(config.maxGifOutputBytes)} 输出上限`);
    }
    const gif = await readFile(outputPath);

    return new Response(new Uint8Array(gif), {
      status: 200,
      headers: {
        'content-type': 'image/gif',
        'content-length': String(gif.byteLength),
        'content-disposition': contentDisposition(query.filename ?? 'xgrab.gif'),
        'x-content-type-options': 'nosniff',
        'cache-control': 'private, no-store',
      },
    });
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}
