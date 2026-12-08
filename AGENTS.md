# Xgrab 项目规则

- 设计基座：`docs/DESIGN.md`。所有开发以它为准；改动决策先更新该文档，并登记到“决策记录”。
- 当前进度：`docs/TODO.md` 顶部【当前焦点】是唯一事实来源；阶段定义见 `docs/DESIGN.md`。
- 技术栈：全栈 TypeScript strict；pnpm monorepo；Hono API（无数据库）+ Svelte 5 Runes/Vite/Tailwind CSS v4；Docker 单容器部署。
- 创始人通过 AI 编写代码，属于编程初学者：解释改动时用直白的语言，避免一次引入过多概念。

## 命令

- 安装依赖：`pnpm install`
- 本地 API：`pnpm dev:api`（默认 `127.0.0.1:8788`）
- 本地网页：`pnpm dev:web`（默认 `127.0.0.1:5174`，`/api` 代理到 8788）
- 类型检查：`pnpm typecheck`；测试：`pnpm test`；构建：`pnpm build`
- 命令需要 Node 24+（`.nvmrc`）；GIF 转码需要系统 `ffmpeg`（默认 `/usr/bin/ffmpeg`）

## 收尾与接力（跨会话协议，勿删）

- 收尾交接：重开对话或完成阶段节点时，先 `git status`/`git diff` 核对（diff 只看文件级摘要，出现 `.env`/凭证文件即停），再覆盖更新 `docs/TODO.md` 顶部【当前焦点】。只改文档不改代码，不自动 `git commit`
- 开局接力：用户说“接力”时，先读 `docs/TODO.md` 顶部【当前焦点】及指向的 DESIGN 章节，用 3–5 句复述断点、限制条件、第一步动作与验证方式，等用户确认后再写代码

## 硬性规则

- 密钥与部署安全以父级产品目录的跨项目安全基线与本项目 `docs/DESIGN.md` 安全章节为准：真实密钥不进 Git / Docker 镜像 / 前端，仅容器启动时 `env_file` 注入；含 IP/SSH 路径的运维手册不入库；同步命令写死绝对源路径
- 不引入数据库、账号体系或服务端持久化媒体存储；媒体只按签名 URL 即时代理/转码
- 出网媒体下载严格白名单：仅 HTTPS，且主机名精确等于 `pbs.twimg.com`、`video.twimg.com`、`ton.twimg.com`；GIF 转码进一步只允许 `video.twimg.com`；禁止跟随重定向
- 所有 `/api/download` 与 `/api/gif` 链接必须校验 HMAC-SHA256 签名和过期时间；密钥绝不硬编码或打印
- 资源受限的共享服务器保护不可绕过：GIF 并发锁、输入体积上限、ffmpeg 超时、按 IP 分桶限流默认值不得在未经用户确认时放宽
- 依赖只选发布超过 7 天的版本；不要放宽 `pnpm-workspace.yaml` 的 `minimumReleaseAge`，也不要为通过安装而批准依赖构建脚本，先问创始人
- 不要把代码仓库放进 Syncthing 同步目录；不要在父级产品目录根目录执行 git 写操作
