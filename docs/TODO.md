# 开发进度

> 阶段定义与已完成里程碑以 `DESIGN.md` 为准；本文件只维护当前焦点、待办队列与已知问题。本文档不记录服务器拓扑、私有项目或运维手册细节。

## 当前焦点（Active Handoff）

- **阶段锚点**：DESIGN.md 第 4、5、7、8 节——上线前安全小加固已经完成并发布：GIF ffmpeg 错误脱敏、上游非媒体 URL 信任边界收紧、Turnstile 重建状态同步、CSP/Permissions-Policy、生产 HTTPS 边缘 HSTS、联系邮箱与 Dependabot 安全更新
- **Git 状态**：main；公开仓 `https://github.com/entropyleap/Xgrab`；代码发布线为 `8634a1b` + CSP beacon 修正 `7c5e1e0`
- **代码断点**：无半成品。`pnpm typecheck`、`pnpm test`（21 文件 97 测试）、`pnpm build` 通过；CI 的 `docker build` 通过；本地与公开实例浏览器验证均无 CSP 违规
- **部署状态**：公开实例 `https://tools.37degsi.com/xgrab/` 已上线本轮版本；线上已复核 HSTS/CSP/Permissions-Policy、公开 `/api/config`、Turnstile 自动放行后的真实推文解析、图片/视频代理下载、GIF 预览与真 GIF 转码、语言/主题切换重绘、375px 页脚零横向溢出
- **下一步第一件事**：若继续加固，优先评估源站 Cloudflare IP 名单自动刷新与 GitHub branch protection；功能侧再回到 V1.x 候选队列

## 待办队列

- [x] 创建公开仓库并配置 CI/CD
- [x] 部署 Xgrab 应用容器
- [x] 支持子路径挂载与可信反向代理真实客户端 IP
- [x] 添加公开推广用版权免责页脚
- [x] 实现可选 Cloudflare Turnstile 人机校验与测试
- [x] 部署公开上线加固更新并复核公开入口
- [x] 填写生产 Turnstile 密钥并重启验证
- [x] 修复 Turnstile 慢网络竞态、脚本重试与手机端交互提示
- [x] 完成网页端中英双语、双语 README 与 Turnstile 语言同步
- [x] 完成上线前安全小加固、现代浏览器响应头与联系邮箱
- [ ] 收紧源站防火墙，仅允许 Cloudflare 回源访问 80/443
- [ ] V1.x 候选：端到端测试、解析失败原因细分、下载文件名优化、更多上游容错

## 已知问题

- Syndication / FxTwitter / VxTwitter 都是非官方公开上游，X 或镜像站可随时变更或限流；当前设计已做三级降级，但不保证长期可用
- 公共反向代理属于部署环境基础设施，不属于本仓库；本应用只需要求代理由可信边缘层覆写真实客户端 IP 头，并按子路径转发到应用容器
- Docker bind-mount 单个配置文件时不能用 `mv` 替换宿主文件后只 reload，否则容器可能仍持有旧 inode；应写入目标文件并重启容器验证实际生效
