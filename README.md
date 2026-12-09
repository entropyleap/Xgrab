# Xgrab

> A self-hosted, storageless web tool for saving media from public X posts.

Xgrab 是一个自托管的 X (Twitter) 媒体保存工具：粘贴公开推文链接后，在页面原地查看并下载其中的图片、视频与 GIF。

**在线体验：** https://tools.37degsi.com/xgrab/

## 核心特性

- **原图直取**：图片按 `name=orig` 获取原始尺寸版本
- **多码率 MP4**：视频按码率列出清晰度，可预览并选择下载
- **真 GIF 转换**：使用系统原生 ffmpeg 两遍调色板（`palettegen` + `paletteuse`），把 X 的循环 MP4 转成真正的 `.gif`
- **暖白纸感界面**：瑞士排版风格，支持浅色 / 深色模式，桌面端与手机端均可使用
- **零数据库、零存储**：不保存账号、历史记录或媒体文件；媒体只按请求即时代理或临时转码
- **短时效签名链接**：下载与转码链接使用 HMAC-SHA256 签名，默认 5 分钟过期
- **可选 Turnstile 防刷**：支持 Cloudflare Turnstile 无感人机校验；未配置时本地开发不受影响
- **资源保护**：内置按 IP 限流、GIF 并发锁、输入 / 输出体积上限与 ffmpeg 超时

## 技术栈

- Svelte 5 + Runes
- Vite
- Tailwind CSS v4
- Hono + TypeScript strict
- 系统 ffmpeg
- Docker 单容器部署

## 快速本地运行

要求：

- Node.js 24+
- pnpm 12+（建议通过 Corepack 启用）
- ffmpeg（仅“转为真 GIF”需要）

```bash
git clone https://github.com/entropyleap/Xgrab.git
cd Xgrab
corepack enable
pnpm install
cp .env.example .env
```

启动 API：

```bash
pnpm dev:api
```

另开一个终端启动网页：

```bash
pnpm dev:web
```

然后访问：

```text
http://127.0.0.1:5174/
```

本地开发时 `MEDIA_SIGNING_SECRET` 可以留空，服务会在启动时生成只属于当前进程的临时密钥；重启后旧签名链接会失效。生产环境必须设置固定密钥：

```bash
openssl rand -base64 48
```

常用检查：

```bash
pnpm typecheck
pnpm test
pnpm build
```

## Docker 自部署

复制生产环境变量示例：

```bash
cp .env.production.example .env.production
```

编辑 `.env.production`，至少填入：

```bash
MEDIA_SIGNING_SECRET=使用-openssl-rand-base64-48-生成的随机值
```

构建并启动：

```bash
docker compose -f docker-compose.example.yml up -d --build
```

健康检查：

```bash
curl http://127.0.0.1:8788/api/health
```

完整环境变量说明请直接查看：

- [`.env.example`](.env.example)：本地开发
- [`.env.production.example`](.env.production.example)：生产部署

真实的 `.env` / `.env.production` 不应提交进 Git，也不应打进 Docker 镜像。

## 子路径挂载

前端资源、API 与下载链接都使用相对路径，因此可以把 Xgrab 挂在 `/xgrab/` 这类子路径下。关键是反向代理要在转发前剥离前缀。例如 Caddy：

```caddyfile
tools.example.com {
    handle_path /xgrab/* {
        reverse_proxy 127.0.0.1:8788
    }
}
```

这样浏览器访问 `https://tools.example.com/xgrab/`，应用内部仍会收到 `/api/parse`、`/api/download` 等无前缀路径。

如果 Xgrab 位于反向代理之后，请根据你的可信代理层设置 `TRUSTED_IP_HEADER`，例如 Cloudflare 场景使用：

```bash
TRUSTED_IP_HEADER=cf-connecting-ip
```

不要在没有可信代理边界的情况下盲目信任访客提交的 `X-Forwarded-For` 或 `X-Real-IP`，否则限流会按伪造 IP 分桶。

## Cloudflare Turnstile（可选）

Turnstile 用于公开实例的人机校验，只有同时配置下面两个变量时才会启用：

```bash
TURNSTILE_SITE_KEY=公开-site-key
TURNSTILE_SECRET_KEY=服务端-secret-key
```

行为：

- 前端优先读取后端运行时注入 HTML 的公开 meta site key，缺失时回退 `GET /api/config`
- Secret Key 永远不会进入 HTML、前端、Git 或 Docker 镜像
- 启用后，每次 `POST /api/parse` 都必须携带一次性 Turnstile token
- 两个变量未同时配置时自动跳过，本地开发零侵入

## 版权与免责声明

Xgrab 仅用于个人备份公开推文中的媒体内容。请尊重原作者版权，不要未经授权二次分发。

本站不存储任何媒体文件，不提供媒体库、账号或批量抓取能力，与 X Corp. 无关。使用本工具即表示你理解并接受其按“现状”提供，作者不承担因使用本工具产生的责任。

## 许可证

本项目采用 [MIT License](LICENSE) 开源。
