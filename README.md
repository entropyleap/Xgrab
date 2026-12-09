# Xgrab

**English** | [简体中文](./README.zh-CN.md)

> A self-hosted, storageless web tool for saving media from public X posts.

Paste a public X post link, preview its images, videos, and GIFs in place, and download the media you need. Xgrab does not use a database, does not store media files, and does not require an account.

**Live demo:** https://tools.37degsi.com/xgrab/

## Features

- **Original images**: requests image variants at their original available size
- **Multiple MP4 qualities**: preview videos and choose from the available bitrate variants
- **True GIF conversion**: converts X’s looping MP4 GIFs into real `.gif` files with the system ffmpeg palette workflow
- **Bilingual interface**: English by default, automatic Chinese detection, and a manual English/Chinese switch
- **Warm paper-like UI**: Swiss-inspired typography, light and dark themes, desktop and mobile layouts
- **No database or media storage**: no accounts, history, media library, or server-side media retention
- **Short-lived signed links**: download and conversion links use HMAC-SHA256 signatures and expire after 5 minutes
- **Optional Cloudflare Turnstile**: invisible-first human verification for public instances; local development remains frictionless when unconfigured
- **Resource guards**: per-IP rate limits, GIF concurrency limits, input/output size limits, upstream timeouts, and ffmpeg timeouts

## Tech stack

- Svelte 5 + Runes
- Vite
- Tailwind CSS v4
- Hono + strict TypeScript
- System ffmpeg
- Single-container Docker deployment

## Run locally

Requirements:

- Node.js 24+
- pnpm 12+ (preferably through Corepack)
- ffmpeg, required only for true GIF conversion

```bash
git clone https://github.com/entropyleap/Xgrab.git
cd Xgrab
corepack enable
pnpm install
cp .env.example .env
```

Start the API:

```bash
pnpm dev:api
```

In another terminal, start the web app:

```bash
pnpm dev:web
```

Open:

```text
http://localhost:5174/
```

For local development, `MEDIA_SIGNING_SECRET` may remain empty. The server will generate a process-local temporary secret at startup, so old signed links stop working after a restart. Production must use a fixed secret:

```bash
openssl rand -base64 48
```

Useful checks:

```bash
pnpm typecheck
pnpm test
pnpm build
```

## Self-host with Docker

Copy the production environment example:

```bash
cp .env.production.example .env.production
```

Edit `.env.production` and set at least:

```bash
MEDIA_SIGNING_SECRET=replace-with-output-from-openssl-rand-base64-48
```

Build and start:

```bash
docker compose -f docker-compose.example.yml up -d --build
```

Check the health endpoint:

```bash
curl http://localhost:8788/api/health
```

See the complete environment variable reference in:

- [`.env.example`](.env.example) for local development
- [`.env.production.example`](.env.production.example) for production

Real `.env` and `.env.production` files must not be committed to Git or copied into Docker images.

## Mounting under a subpath

Frontend assets, API calls, and download links use relative paths, so Xgrab can be mounted under a subpath such as `/xgrab/`. The reverse proxy must strip that prefix before forwarding requests. Example Caddy configuration:

```caddyfile
tools.example.com {
    handle_path /xgrab/* {
        reverse_proxy localhost:8788
    }
}
```

With this configuration, visitors use `https://tools.example.com/xgrab/`, while the application still receives unprefixed paths such as `/api/parse` and `/api/download`.

When running behind a reverse proxy, configure `TRUSTED_IP_HEADER` according to the header your trusted proxy layer uses for the real client address. For a correctly configured Cloudflare edge, for example:

```bash
TRUSTED_IP_HEADER=cf-connecting-ip
```

Do not trust visitor-supplied forwarding headers unless your proxy boundary strips or overwrites them. Otherwise, rate limiting can be bypassed with forged client addresses.

## Optional Cloudflare Turnstile

Turnstile protects public instances from automated abuse. It is enabled only when both variables are configured:

```bash
TURNSTILE_SITE_KEY=public-site-key
TURNSTILE_SECRET_KEY=server-only-secret-key
```

Behavior:

- The backend injects only the public site key into the served HTML meta tag at runtime; the frontend falls back to `GET /api/config` when the meta tag is unavailable
- The secret key never enters HTML, frontend code, Git, or Docker images
- When enabled, every `POST /api/parse` requires a one-time Turnstile token
- The widget language follows the selected interface language
- If either variable is missing, verification is skipped automatically for local development

## Copyright and disclaimer

Xgrab is intended only for personal backup of media from public posts. Respect the original creators’ copyright and do not redistribute media without permission.

Xgrab does not store media files, does not provide a media library, accounts, or bulk scraping, and is not affiliated with X Corp. The software is provided “as is”, without warranty of any kind.

For questions, feedback, or copyright concerns, contact [contact@37degsi.com](mailto:contact@37degsi.com).

## License

Released under the [MIT License](LICENSE).
