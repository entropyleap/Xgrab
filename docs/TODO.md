# 开发进度

> 阶段定义与已完成里程碑以 `DESIGN.md` 为准；本文件只维护当前焦点、待办队列与已知问题。本文档不记录服务器拓扑、私有项目或运维手册细节。

## 当前焦点（Active Handoff）

- **阶段锚点**：DESIGN.md 第 5、7、8 节——本轮完成上线前安全小加固：GIF ffmpeg 错误脱敏、上游非媒体 URL 信任边界收紧、Turnstile 重建状态同步、CSP/Permissions-Policy、生产 HTTPS 边缘 HSTS、页脚与 README 联系邮箱
- **Git 状态**：main；公开仓 `https://github.com/entropyleap/Xgrab`；本轮安全加固改动将随当前 main 发布流程推进
- **代码断点**：无半成品。`pnpm typecheck`、`pnpm test`（21 文件 97 测试）、`pnpm build` 已通过；本机 Docker daemon 不可用，`docker build` 由 CI 实机验证；本地生产模式浏览器验证了 CSP 下 Turnstile、语言/主题切换重绘、图片/视频/GIF 预览、GIF 转码响应与 375px 页脚零横向溢出
- **部署状态**：公开实例 `https://tools.37degsi.com/xgrab/` 当前仍待本轮发布；生产 HTTPS 边缘已先补充 HSTS，发布后要复核 CSP、Permissions-Policy、Turnstile、媒体与页脚
- **下一步第一件事**：提交推送后盯 CI/Deploy，并完成线上安全响应头与功能复核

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
