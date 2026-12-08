# 开发进度

> 阶段定义与已完成里程碑以 `DESIGN.md` 为准；本文件只维护当前焦点、待办队列与已知问题。本文档不记录服务器拓扑、私有项目或运维手册细节。

## 当前焦点（Active Handoff）

- **阶段锚点**：DESIGN.md 第 5.5、7、8 节——公开推广前加固与公开仓库门面/隐私清理均已完成；下一阶段是生产侧启用 Turnstile
- **Git 状态**：main；公开仓 `https://github.com/entropyleap/Xgrab`；公开上线加固代码已推送并通过 CI/Deploy
- **代码断点**：无半成品。README 门面已补齐，内部拓扑/隐私残留已清出全部入库文档，`pnpm typecheck`、`pnpm test`（15 文件 66 测试）、`pnpm build` 已通过
- **部署状态**：公开实例 `https://tools.37degsi.com/xgrab/` 正常；生产环境已使用可信代理头解析真实客户端 IP；Turnstile 环境变量尚未填写，因此 `/api/config` 当前返回 `null`
- **下一步第一件事**：维护者在 Cloudflare 后台创建 Turnstile widget，把 Site Key 和 Secret Key 填入生产环境变量并重启服务，验证 `/api/config` 只返回 site key；随后按通用清单把源站 80/443 收紧为仅 Cloudflare IP（保留 SSH 管理通道）

## 待办队列

- [x] 创建公开仓库并配置 CI/CD
- [x] 部署 Xgrab 应用容器
- [x] 支持子路径挂载与可信反向代理真实客户端 IP
- [x] 添加公开推广用版权免责页脚
- [x] 实现可选 Cloudflare Turnstile 人机校验与测试
- [x] 部署公开上线加固更新并复核公开入口
- [ ] 填写生产 Turnstile 密钥并重启验证
- [ ] 收紧源站防火墙，仅允许 Cloudflare 回源访问 80/443
- [ ] V1.x 候选：端到端测试、解析失败原因细分、下载文件名优化、更多上游容错

## 已知问题

- Syndication / FxTwitter / VxTwitter 都是非官方公开上游，X 或镜像站可随时变更或限流；当前设计已做三级降级，但不保证长期可用
- 公共反向代理属于部署环境基础设施，不属于本仓库；本应用只需要求代理由可信边缘层覆写真实客户端 IP 头，并按子路径转发到应用容器
- Docker bind-mount 单个配置文件时不能用 `mv` 替换宿主文件后只 reload，否则容器可能仍持有旧 inode；应写入目标文件并重启容器验证实际生效
