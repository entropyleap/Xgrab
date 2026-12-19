FROM node:24-bookworm-slim AS deps
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY tsconfig.base.json ./
COPY apps ./apps
RUN pnpm build

FROM node:24-bookworm-slim AS runtime
LABEL org.opencontainers.image.source="https://github.com/entropyleap/Xgrab"
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production \
    API_HOST=0.0.0.0 \
    API_PORT=8788 \
    FFMPEG_PATH=/usr/bin/ffmpeg \
    WEB_DIST_DIR=/app/public
WORKDIR /app
COPY --from=build /app/apps/api/dist/index.js ./server/index.js
COPY --from=build /app/apps/web/dist ./public
USER node
EXPOSE 8788
CMD ["node", "server/index.js"]
