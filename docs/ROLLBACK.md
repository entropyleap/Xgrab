# Xgrab 回滚手册（1 页）

> 目标：线上新版本异常时，把服务快速切回上一个已验证镜像。本文是公开仓库通用手册，不写服务器 IP、SSH 私钥路径或生产密钥；实际连接方式只放在本地被忽略的运维手册中。

## 适用边界

- Xgrab 无数据库、无业务持久化；回滚只涉及容器镜像与静态前端产物。
- 每次 CD 部署使用不可变镜像：`ghcr.io/entropyleap/xgrab:sha-<commit 前 12 位>`。
- `latest` 只在健康检查通过后更新，因此不要手工把 `latest` 当作精确回滚目标；优先选择明确的 `sha-*` tag。
- Registry 与 VPS 默认保留最近 5 个 `sha-*` 版本；更早版本可能已被清理。

## 1. 找到可回退镜像

在服务器上执行（连接方式见本地 OPS 手册）：

```bash
docker images ghcr.io/entropyleap/xgrab --format '{{.Repository}}:{{.Tag}}  {{.CreatedAt}}'
```

选择目标版本，例如：

```bash
export ROLLBACK_IMAGE=ghcr.io/entropyleap/xgrab:sha-<commit12>
```

如果服务器上没有该 tag，可先用临时 registry 凭据拉取；不要在服务器长期保存 registry token。

## 2. 执行回滚

```bash
cd /opt/xgrab
XGRAB_IMAGE="$ROLLBACK_IMAGE"   docker compose --env-file .env.production -f docker-compose.prod.yml up -d
```

该命令只重建 `xgrab` 容器，通常只有秒级中断。

## 3. 验证

```bash
curl -sf http://127.0.0.1:8788/api/health
docker ps --filter name=xgrab --format '{{.Names}} {{.Image}} {{.Status}}'
```

再从公网打开一次 Xgrab 页面，实际解析一个公开推文链接，确认页面与媒体列表能返回。若是前端静态资源异常，优先确认浏览器拿到的是新 HTML；强刷后再判断是否为镜像问题。

## 4. 什么时候不要只回滚镜像

以下情况要先停止并排查，不要盲目反复切换：

- `.env.production` 被改错或缺少必要变量；
- 边缘代理/Cloudflare 层故障，容器本身健康；
- 上游 X/Syndication/FxTwitter 故障导致解析失败；
- 磁盘写满导致容器或 Docker 行为异常。

## 5. 回滚后处理

- 保留失败版本的 Actions 日志与容器日志关键片段；
- 在修复 PR 合并前，不要手动把 `latest` 指向坏版本；
- 修复后重新走正常 CI/CD，不直接改服务器源码。
