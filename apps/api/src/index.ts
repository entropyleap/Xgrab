import { existsSync } from 'node:fs';
import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { loadConfig } from './config.js';

function resolveStaticRoot(): string | undefined {
  if (process.env.WEB_DIST_DIR?.trim()) return process.env.WEB_DIST_DIR.trim();
  for (const candidate of ['apps/web/dist', '../web/dist', 'public']) {
    if (existsSync(candidate)) return candidate;
  }
  return undefined;
}

const config = loadConfig();
if (config.ephemeralSigningSecret) {
  console.warn('[xgrab] MEDIA_SIGNING_SECRET 未设置：开发模式已生成进程内临时密钥，重启后旧下载链接会失效。');
}

const app = createApp({ config, staticRoot: resolveStaticRoot() });

serve(
  {
    fetch: app.fetch,
    hostname: config.host,
    port: config.port,
  },
  (info) => {
    console.log(`[xgrab] listening on http://${config.host}:${info.port}`);
  },
);
