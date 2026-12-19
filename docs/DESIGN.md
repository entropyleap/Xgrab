# Xgrab 设计基座

> 本文档是项目的开发基座：所有已确定的产品决策、架构与开发路径以本文档为准。
> 修改决策时，先改本文档，并在末尾“决策记录”中登记。

- 版本：v0.1
- 日期：2026-12-06
- 状态：V1 可运行

## 1. 产品定义

Xgrab 是一个自托管的 X (Twitter) 媒体保存网站：用户粘贴公开推文链接后，页面原地展示其中的图片、视频与 GIF，并提供原图、MP4 与“真 GIF”下载入口。它可以面向公开访客小范围推广，但仍不是公共转存服务，不做账号、收藏或媒体库；版权免责、限流、人机校验与资源上限是公开上线的一部分。

## 2. MVP 范围

做：

- 粘贴 `x.com` / `twitter.com` 推文链接，提取数字状态 ID
- 解析公开推文摘要与媒体列表：图片、视频、animated_gif
- 图片以 `name=orig` 原图下载；视频 MP4 按码率降序选择清晰度；GIF 同时提供原版 MP4 与 ffmpeg 转码真 `.gif`
- 所有下载/转码 URL 使用 HMAC-SHA256 签名，默认 5 分钟过期
- 单页暖白纸感瑞士排版界面，中英双语（默认英文，中文浏览器自动中文，可手动切换并持久化），支持浅色/深色、防闪烁主题切换、图片 Lightbox、视频预览与 GIF 转码状态反馈
- 页脚以克制文案说明仅限个人备份、尊重原作者版权、本站不存储媒体文件且与 X Corp. 无关，并并排提供公开联系邮箱 `contact@37degsi.com` 与公开仓库/反馈入口
- 可选 Cloudflare Turnstile 无感人机校验：后端环境变量控制，前端通过运行时配置按需加载，未配置时本地开发零侵入
- 单容器 Docker 部署，Hono 托管前端构建产物；前端构建产物与 API/下载链接使用相对路径，支持挂载在 `/xgrab/` 等子路径

明确不做：

- 数据库、登录、收藏、历史记录、批量抓取、定时任务
- 私有/受限推文绕过、X 官方付费 API、浏览器自动化或凭证注入
- 服务端长期保存媒体文件；GIF 临时文件只在转码期间存在并强制清理
- 公共无限制开放代理；限流和资源上限是 V1 的组成部分

## 3. 技术栈

- pnpm monorepo：`apps/api` + `apps/web`，全栈 TypeScript strict
- API：Hono + `@hono/node-server` + zod；Node 24+；Vitest 单元测试
- Web：Svelte 5 Runes + Vite + Tailwind CSS v4 + `@lucide/svelte`
- GIF：系统原生 ffmpeg 两遍调色板压制（默认 `/usr/bin/ffmpeg`）
- 部署：多阶段 Dockerfile，非 root `USER node`，docker compose 示例限制内存/CPU

## 4. 安全与部署底线

> 通用完整规范见父级产品目录的跨项目安全基线，本项目默认继承并在下方补充项目专属要求。

- **密钥三不进**：真实密钥只放 `.env` / `.env.production`，同时写入 `.gitignore` 和 `.dockerignore`（不进 Git、不进 Docker 镜像）；严禁写进前端或 `VITE_*` / `NEXT_PUBLIC_*` 变量，带 Key 请求一律走后端代理。Xgrab 的服务端密钥包括 `MEDIA_SIGNING_SECRET` 与可选 `TURNSTILE_SECRET_KEY`；Turnstile site key 本身是公开值，只能经 `/api/config` 或后端运行时转义注入 HTML meta 下发，不能写死进前端构建产物，secret 绝不进入前端。
- **运行时注入**：容器启动时通过 `env_file` 注入环境变量；宿主机 `.env.production` 权限 `600`；日志不打印 `process.env`；容器使用非 root 用户；无数据库端口。
- **运维与防刷**：含服务器公网 IP / SSH 路径的运维手册（如 `docs/OPS.md`）进 `.gitignore` 不入库；同步命令写死绝对源路径（禁 `./` 配 `--delete`）；所有 API 配按 IP 分桶限流与请求体大小上限。
- **SSRF 防线**：媒体代理只接受 HTTPS，主机名精确匹配 `pbs.twimg.com` / `video.twimg.com` / `ton.twimg.com`，不接受用户info、非默认端口或跳转；`redirect: 'manual'`。GIF 转码进一步只接受 `video.twimg.com`。
- **响应防线**：代理只放行 `image/*` 或 `video/*` Content-Type；下载附加 `Content-Disposition: attachment` 与 `X-Content-Type-Options: nosniff`；文件名去除换行、引号、控制字符与路径分隔符；API 错误不返回上游完整响应体、ffmpeg 原始 stderr 或内部堆栈。HTML 页面响应附加按实际内联防闪烁脚本计算 hash 的 CSP 与禁用 camera/microphone/geolocation/payment 的 Permissions-Policy；CSP 只精确放行 Turnstile、Cloudflare Web Analytics（边缘自动注入的公开 beacon）与媒体白名单所需来源。生产 HTTPS 边缘入口补充 HSTS，本地 HTTP 开发不强制启用 HSTS。

## 5. 架构与数据流

### 5.1 解析管线

`POST /api/parse` 接收 `{ "url": "..." }`：

1. 提取状态 ID：支持 `x.com` / `twitter.com`（含 `www.`、`mobile.`）路径中的 `/status/<digits>`，忽略查询与hash；拒绝非数字或超长 ID
2. 读取 5 分钟内存 TTL 缓存；缓存键为状态 ID，缓存只存未签名的规范化数据，避免缓存命中时签名剩余寿命被侵蚀
3. 主源请求 Twitter Syndication `https://cdn.syndication.twimg.com/tweet-result`，按公开算法 `((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '')` 计算 token
4. 主源失败依次降级 `https://api.fxtwitter.com/2/status/<id>`、`https://api.vxtwitter.com/Twitter/status/<id>`
5. 三种上游统一规范化为内部结构；`tweet.url` 不采信上游返回值，而是按 `screenName + id` 重新生成规范 X 链接，作者头像与视频/GIF poster 仅保留合法 HTTPS 且主机名精确等于 `pbs.twimg.com` 的 URL；响应时现场生成 5 分钟签名下载/转码链接

### 5.2 下载代理

`GET /api/download`：

- 校验 `url`、`exp`、`sig`（`filename` 也纳入签名 canonical payload）
- 白名单与 Content-Type 检查后，用 `ReadableStream` 零缓冲透传上游 body；默认上游超时 30 秒（`DOWNLOAD_UPSTREAM_TIMEOUT_MS`）且默认下载硬上限 64MB（`MAX_DOWNLOAD_BYTES`）
- 不跟随重定向；上游非 2xx 或重定向返回 502/415 类结构化错误

### 5.3 GIF 转码

`GET /api/gif`：

- 同样验签；目标仅允许 `https://video.twimg.com/...`
- 下载到 `os.tmpdir()` 下本次请求专属临时目录；默认输入硬上限 15MB（`MAX_GIF_INPUT_BYTES`）
- 并发锁默认最多 2（`MAX_GIF_CONCURRENCY`），等待队列最多为并发数 2 倍，满了直接返回繁忙；ffmpeg `-threads 1`，每次转码 25 秒总超时（`GIF_FFMPEG_TIMEOUT_MS`）
- 两遍调色板：先 `palettegen`，再 `paletteuse`；最高 720px 宽、15fps；默认输出硬上限 20MB（`MAX_GIF_OUTPUT_BYTES`）；`finally` 强制删除临时目录

### 5.4 限流与缓存

- 固定窗口计数器按 `namespace:ip` 分桶；parse / download / gif 独立限额；桶数量硬上限 10000，超限时惰性过期并淘汰最旧桶，防随机 IP 撑爆内存；IPv6 客户端按 /64 归一（IPv4-mapped 还原为 IPv4），避免轮换同一前缀内的地址绕过限流
- 默认：parse 30 次/分钟，download 120 次/分钟，gif 4 次/分钟；生产可经环境变量收紧
- 反向代理下通过 `TRUSTED_IP_HEADER` 指定可信客户端 IP 头；未指定时使用 Node socket 地址，不盲信可伪造的 `x-forwarded-for`
- 解析 TTL 缓存默认 5 分钟、最多 500 条，采用惰性过期 + LRU-ish 淘汰，防内存泄漏

### 5.5 Turnstile 人机校验

- `TURNSTILE_SITE_KEY` 与 `TURNSTILE_SECRET_KEY` 同时配置时才启用；只配置其中一个视为未启用，避免本地开发和尚未填 Key 的实例被误锁
- `GET /api/config` 只返回公开的 `turnstileSiteKey` 或 `null`，绝不返回 secret；该接口保留用于本地开发与兼容回退
- 后端托管生产 `index.html` 时，只把公开 site key 经严格属性转义后注入 `<meta name="xgrab-turnstile-site-key">`，secret 绝不进入 HTML；前端优先同步读取该 meta，读不到再回退 `GET /api/config`，从而减少首屏一次串行请求
- 前端 Turnstile 使用显式状态机（`loading-config` / `disabled` / `loading-widget` / `verifying` / `interactive` / `ready` / `error`）：配置或 token 未就绪时的解析请求只排队等待，绝不抢跑发送无 token 请求；token 就绪后自动继续最近一次挂起解析，清空输入或改掉链接会取消挂起
- 启用后每次 `POST /api/parse` 都必须携带一次性 `turnstileToken`，即使命中解析缓存也不能跳过校验；前端每次请求后重置 widget 获取新 token
- Turnstile 脚本加载超时放宽到 20 秒；失败或超时后清理 script 标签与 onload 回调并重置加载 Promise，使用户点击“重新加载验证”能真正重试
- 前端接入完整 widget 生命周期：需要交互时提示并滚动到验证框，token 过期后自动静默 reset 续期，error/timeout 显示当前界面语言的状态与重试按钮；widget 使用 `flexible` 尺寸与 `interaction-only` 外观，render language 跟随界面语言（`en` / `zh-cn`），手动切换语言或主题时重绘 widget 但不取消已提交的解析请求；销毁旧 widget 时同步失效状态机中的旧缓存 token 并回到 `verifying`，同时使用 render generation 忽略旧 widget 迟到回调，避免 stale token 残留
- 后端调用 `https://challenges.cloudflare.com/turnstile/v0/siteverify`，附带按可信代理解析出的客户端 IP；默认 5 秒超时，失败、过期、超时或 Cloudflare 不可用都返回明确中文结构化错误，且不进入推文上游解析

## 6. API 契约（V1）

### `GET /api/config`

成功 200：

```json
{ "turnstileSiteKey": "公开-site-key-或-null" }
```

只暴露 Turnstile 公开 site key；未同时配置 site/secret 时返回 `null`，绝不暴露 secret。

### `POST /api/parse`

请求体：

```json
{ "url": "https://x.com/name/status/123", "turnstileToken": "可选；启用 Turnstile 时必填" }
```

成功 200：

```json
{
  "tweet": {
    "id": "123",
    "url": "https://x.com/name/status/123",
    "text": "...",
    "createdAt": "...",
    "author": { "name": "...", "screenName": "...", "avatarUrl": "..." },
    "stats": { "likes": 0, "reposts": 0, "replies": 0, "views": 0 }
  },
  "media": [
    { "kind": "image", "downloadUrl": "api/download?...", "previewUrl": "https://pbs.twimg.com/...", "width": 1200, "height": 800 }
  ]
}
```

失败统一：

```json
{ "error": { "code": "INVALID_URL", "message": "请输入有效的 X/Twitter 推文链接" } }
```

Turnstile 启用后新增错误：`TURNSTILE_REQUIRED` / `TURNSTILE_FAILED` 用 403 提示重新完成或刷新校验；`TURNSTILE_UNAVAILABLE` 用 503、`TURNSTILE_TIMEOUT` 用 504 提示稍后再试。后端错误文案保持清晰中文且不暴露 Cloudflare 原始错误码或 secret；`code` 是稳定机器契约，前端必须按 `code` 映射成当前界面语言，而不是直接依赖中文 `message`。

### `GET /api/download` / `GET /api/gif`

- 签名错误/过期：401
- 非白名单 URL：403
- 上游类型不允许：415
- 下载输出超限或 GIF 输入/输出超限：413
- GIF 转码超时/失败：502
- 成功：二进制流 + `Content-Disposition: attachment` + `X-Content-Type-Options: nosniff`

## 7. 界面设计（UI 风格 B）

视觉令牌（与同域兄弟工具 meme4u 统一浅/深背景与圆角体系，保留 Xgrab 靛蓝主按钮以区分）：

- 浅色：中性灰底 `#E8E9EC`，纯白顶栏与卡片 `#FFFFFF`，浅灰交互底 `#F1F2F4`，1px 分隔线 `#E1E3E7`，控件边界 `#7A7F88`，深黑字 `#000000`，次要字 `#5A5F69`，靛蓝强调 `#2B4C7E`
- 深色：深灰底 `#1B1C1F`，顶栏与卡片 `#232428`，交互底 `#2D2F33`，分隔线 `#34363B`，控件边界 `#868B94`，亮白字 `#F4F5F7`，次要字 `#A3A8B1`，点缀 `#7BA3D6`
- 几何圆角与顶栏：与 meme4u 统一圆角体系（按钮 `8px`、输入与卡片 `12px–16px`、按钮按下微缩 `0.96`）；56px 实底顶栏（`bg-card` + 底部细线），采用 meme4u 同款无边框幽灵图标按钮布局，并在顶栏提供同域 `Xgrab` ↔ `meme4u` 轻切换；主题（`tools37-theme`）与语言（`tools37-locale`）通过同源 `localStorage` 共享同步
- 字体：Helvetica/Arial/system-ui 无衬线正文；URL、分辨率、码率、时长、ORIG/MP4/GIF 角标使用等宽字体与 `tabular-nums`
- 布局：56px 极简 Header；首屏单焦点居中文案与输入框；结果在输入框下方原地展开；内容最大宽度约 1120px，卡片用圆角细边框与轻量阴影

交互：

- 界面默认英文；优先使用用户保存在 localStorage 的手动语言选择，否则按 `navigator.languages` 顺序取第一个受支持语言，`zh*` 使用中文，其余回退英文。切换按钮位于顶栏主题按钮旁，切换会同步 `document.documentElement.lang`、标题、界面文案、数字/日期格式与 Turnstile 语言
- “粘贴”按钮读取剪贴板；输入框粘贴有效链接后自动解析；“清空”复位
- 图片按 1/2/3/4 自适应网格，点击进入 Lightbox 原图预览，Esc/关闭按钮退出
- 视频用原生 `<video>` 预览；清晰度切换是分段器，显示分辨率/码率/时长
- GIF 用静音循环 MP4 预览；双按钮为“下载原版 MP4”“转为真 .gif”；转码中禁用按钮并显示状态
- 加载使用骨架屏；错误用明确中文说明下一步（检查链接、推文不存在/未公开、稍后再试）
- Turnstile 优先读取后端注入的公开 meta site key，缺失时回退 `/api/config`；保留 interaction-only 简洁外观，但等待 token 时显示当前界面语言的明确状态，需要手动交互时滚动到验证框，失败/超时提供“重新加载验证”按钮；flexible 尺寸适配手机窄屏
- 页脚固定在内容之后，使用 12px 低对比文字与细线分隔；右侧以等宽字体邮箱 `contact@37degsi.com` 与仓库/反馈链接并排，宽屏右对齐一行、窄屏自然换行，375px 手机端不能横向溢出或喧宾夺主

## 8. 开发路径

- V1：可运行单体应用，范围如本文档；完成标准为 `pnpm typecheck`、`pnpm test`、`pnpm build` 通过，Dockerfile 可构建语义清晰，手工输入公开推文可展示媒体
- V1.x 候选：解析失败原因细分、下载文件名优化、更多上游容错、端到端测试、部署文档（运维细节仍不入库）

## 决策记录

| 日期 | 决策 | 理由（含为什么不用其他方案） |
| --- | --- | --- |
| 2026-12-06 | 采用无数据库、即时代理/转码架构 | 产品只是保存单个公开推文媒体；持久化媒体库会扩大版权、存储与运维风险 |
| 2026-12-06 | Syndication 主源，FxTwitter/VxTwitter 降级 | Syndication 结构最接近原始媒体变体；公共镜像可用性不稳定，因此只作降级而非主源 |
| 2026-12-06 | 下载链接 HMAC 签名 + 短时效过期 | 防把服务当公共代理刷流量；不引入登录也能给自托管实例兜底 |
| 2026-12-06 | GIF 用系统 ffmpeg 两遍调色板 | 真 GIF 质量显著好于直出；并发锁、输入上限、超时避免拖垮同机其他服务 |
| 2026-12-06 | 不复制其他项目的数据库/适配器分层 | Xgrab 无业务持久化，过重分层会增加初学维护成本；仍保留纯函数模块便于单测 |
| 2026-12-06 | GIF 等待队列限制为并发数 2 倍，满员直接繁忙 | 并发锁只限制同时转码数，不限制排队会把共享服务器拖入长时间积压；个人自用场景宁可快速失败 |
| 2026-12-07 | 下载/转码签名有效期定为 5 分钟 | 进一步缩短链接被外泄后的可用窗口；个人自用场景下 5 分钟足够完成下载或转码 |
| 2026-12-07 | 前端资源与 API/下载链接采用相对路径 | 边缘代理用 `handle_path /xgrab/*` 剥离前缀后，应用无需感知挂载前缀；日后更换子路径不必重新构建前端 |
| 2026-12-07 | 下载代理和 GIF 转码增加字节级硬上限 | 限制资源受限共享服务器上的网络、CPU 和内存峰值，防止异常大文件拖垮同机服务 |
| 2026-12-07 | 生产环境采用独立公共反向代理，且代理层不属于业务仓库 | 公网入口必须由共享代理按域名/路径分发；代理只转发到本机回环端口上的业务服务，不复制任何项目前端文件，保证应用容器独立演进 |
| 2026-12-08 | Cloudflare 代理后只在边缘层信任官方 CF 网段并统一覆写真实客户端 IP 头 | 直接信任访客提交的 `CF-Connecting-IP` / `X-Real-IP` 会被伪造；边缘层按 TCP 对端判断可信代理，再统一覆写 `CF-Connecting-IP`、`X-Real-IP`、`X-Forwarded-For`，让限流按真实访客而非 Cloudflare 节点分桶 |
| 2026-12-08 | 公开推广前加入克制版权免责页脚 | 工具只定位个人备份公开推文内容；明确不存储媒体、与 X Corp. 无关并链接公开仓库，能降低误用与版权沟通成本，且不需要账号或私有联系方式 |
| 2026-12-08 | Turnstile 采用环境变量驱动与 `/api/config` 运行时下发 | site key 可以公开但不能写死进前端，secret 必须只留服务端；双 Key 同时存在才强制校验，保证本地开发和未填 Key 前的既有实例零破坏 |
| 2026-12-08 | 公开仓库文档只保留通用架构决策，具体部署拓扑与运维细节不入库 | 仓库对公众可见；门面信息由 README 承担，内部运维细节只留本地被忽略的运维手册，降低信息暴露面 |
| 2026-12-09 | Turnstile 改为公开 meta 优先下发、前端状态机排队与完整生命周期恢复 | 首屏少一次串行请求；配置或 token 未就绪时不再抢跑撞 403；脚本失败可真正重试，交互、过期、超时都有明确反馈，兼顾手机端慢网络与无感体验 |
| 2026-12-09 | 网页采用零依赖 Runes 双语字典，默认英文并以浏览器语言自动识别中文；README 英文为主、简体中文单独成文 | Xgrab 面向公开自托管用户，默认英文更符合全球受众；`navigator.languages` 比 IP 定位更即时且不误判代理用户；不引入 i18n 框架可避免为约几十个字符串增加运行时复杂度，稳定错误码映射也避免后端中文消息污染英文界面 |
| 2026-12-09 | 收紧上游非媒体元数据信任边界并补齐现代浏览器响应头 | fallback 上游只作为公开推文数据来源，不应控制链接目标或非必要外链；CSP/Permissions-Policy/HSTS 属于低成本纵深防御，但 CSP 必须按真实内联脚本 hash、Turnstile/媒体来源以及边缘自动注入的 Cloudflare Web Analytics beacon 精确放行，避免破坏可用性 |
| 2026-12-11 | 与同域兄弟工具 meme4u 统一中性背景、圆角与顶栏布局，并通过同源 IndexedDB 实现图片/GIF 一键「做成梗图」联动 | 两应用保持各自独立仓库、安全边界与主按钮强调色（Xgrab 靛蓝、meme4u 荧光黄），同时统一浅/深背景色阶、圆角规范、meme4u 风格 56px 顶栏及同源 `tools37-theme` / `tools37-locale` 偏好，消除跨工具切换割裂感；媒体交接走同源 IndexedDB 一次性通道（图片拉签名原图、GIF 拉 ffmpeg 真 `.gif`），零新后端接口且不破坏 meme4u 纯静态隐私承诺 |
| 2026-12-19 | 生产交付改为 GHCR 固定 SHA 镜像 + VPS 只拉镜像；容器根文件系统只读并以 bounded tmpfs 承接 ffmpeg 临时文件；Registry/VPS 保留最近 5 个 sha 版本 | 小内存 VPS 不再承担现场 pnpm/vite/ffmpeg 镜像构建压力，部署对象与 CI 验证对象一致，回滚变成明确镜像 tag 切换；ffmpeg 已核查只写 `/tmp`，因此 read-only rootfs 不破坏功能；保留 5 版兼顾秒级回滚与小磁盘水位 |
