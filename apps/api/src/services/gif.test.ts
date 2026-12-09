import { existsSync } from 'node:fs';
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convertGif } from './gif.js';
import type { VerifiedMediaQuery } from './download.js';

const tempDirs: string[] = [];

async function makeFakeFfmpeg(outputBytes: number) {
  const dir = await mkdtemp(join(tmpdir(), 'xgrab-fake-ffmpeg-'));
  tempDirs.push(dir);
  const ffmpegPath = join(dir, 'ffmpeg');
  const argsLogPath = join(dir, 'args.jsonl');
  const script = `#!/usr/bin/env node
const fs = require('fs');
const out = process.argv[process.argv.length - 1];
fs.appendFileSync(${JSON.stringify(argsLogPath)}, JSON.stringify(process.argv.slice(2)) + '\\n');
fs.writeFileSync(out, Buffer.alloc(out.endsWith('.gif') ? ${outputBytes} : 1, 7));
`;
  await writeFile(ffmpegPath, script);
  await chmod(ffmpegPath, 0o755);
  return { ffmpegPath, argsLogPath };
}

async function makeFailingFfmpeg(stderrText: string) {
  const dir = await mkdtemp(join(tmpdir(), 'xgrab-failing-ffmpeg-'));
  tempDirs.push(dir);
  const ffmpegPath = join(dir, 'ffmpeg');
  const script = `#!/usr/bin/env node
console.error(${JSON.stringify(stderrText)});
process.exit(1);
`;
  await writeFile(ffmpegPath, script);
  await chmod(ffmpegPath, 0o755);
  return ffmpegPath;
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const query: VerifiedMediaQuery = {
  url: 'https://video.twimg.com/tweet_video/example.mp4',
  filename: 'example.gif',
  expiresAtSeconds: 2_000_000_000,
};

function fetchVideo(body: string, headers: Record<string, string> = {}) {
  return vi.fn(async () => new Response(body, {
    status: 200,
    headers: { 'content-type': 'video/mp4', ...headers },
  })) as typeof fetch;
}

describe('convertGif resource guards', () => {
  it('runs ffmpeg with argument arrays and returns a bounded GIF response', async () => {
    const { ffmpegPath, argsLogPath } = await makeFakeFfmpeg(128);
    const response = await convertGif(query, {
      maxGifInputBytes: 1024,
      maxGifOutputBytes: 200,
      gifFfmpegTimeoutMs: 5_000,
      ffmpegPath,
    }, fetchVideo('fake-video'));

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/gif');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect((await response.arrayBuffer()).byteLength).toBe(128);

    const lines = (await readFile(argsLogPath, 'utf8')).trim().split('\n').map((line) => JSON.parse(line) as string[]);
    expect(lines).toHaveLength(2);
    expect(lines.every(Array.isArray)).toBe(true);
    expect(lines.every((args) => args.includes('-threads') && args.includes('1'))).toBe(true);
  });

  it('counts actual input bytes even when content-length lies', async () => {
    const { ffmpegPath, argsLogPath } = await makeFakeFfmpeg(1);
    await expect(convertGif(query, {
      maxGifInputBytes: 10,
      maxGifOutputBytes: 200,
      gifFfmpegTimeoutMs: 5_000,
      ffmpegPath,
    }, fetchVideo('01234567890', { 'content-length': '1' }))).rejects.toMatchObject({
      status: 413,
      code: 'GIF_INPUT_TOO_LARGE',
    });
    expect(existsSync(argsLogPath)).toBe(false);
  });

  it('rejects oversized GIF output before reading it into memory', async () => {
    const { ffmpegPath } = await makeFakeFfmpeg(300);
    await expect(convertGif(query, {
      maxGifInputBytes: 1024,
      maxGifOutputBytes: 200,
      gifFfmpegTimeoutMs: 5_000,
      ffmpegPath,
    }, fetchVideo('fake-video'))).rejects.toMatchObject({
      status: 413,
      code: 'GIF_OUTPUT_TOO_LARGE',
    });
  });

  it('logs ffmpeg stderr server-side without exposing it in the API error', async () => {
    const stderrMarker = 'secret-ffmpeg-stderr-with-/tmp/internal-path';
    const ffmpegPath = await makeFailingFfmpeg(stderrMarker);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    try {
      await expect(convertGif(query, {
        maxGifInputBytes: 1024,
        maxGifOutputBytes: 200,
        gifFfmpegTimeoutMs: 5_000,
        ffmpegPath,
      }, fetchVideo('fake-video'))).rejects.toMatchObject({
        status: 502,
        code: 'GIF_FFMPEG_FAILED',
        message: 'GIF 转码失败，请稍后再试',
      });

      const logged = errorSpy.mock.calls.flat().join('\n');
      expect(logged).toContain(stderrMarker);
    } finally {
      errorSpy.mockRestore();
    }
  });
});
