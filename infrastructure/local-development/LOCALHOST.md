# localhost 连接线上后端

媒体网关允许精确来源 `http://localhost:3600` 使用有效签名链接，不绑定出口 IP，也不自动到期。
开发结束时由管理员关闭 Worker 的 `MEDIA_DEVELOPMENT_ENABLED`，同步仓库配置并移除对应 WAF 例外。
每条媒体链接仍会按签名有效期到期；资源权限、签名、文件范围和单次下载核销继续检查。

## 启动本地前端

使用项目要求的 Node 24.15.0+，在前端根目录执行 `npm ci`。将以下值合并到自己的 `.env`，保留其他本地设置：

```dotenv
NUXT_PORT=3600
NUXT_API_PROXY_TARGET=https://next.eqmemory.cn
NUXT_PUBLIC_API_BASE=
NUXT_PUBLIC_WS_BASE=https://next.eqmemory.cn
NUXT_PUBLIC_SITE_URL=http://localhost:3600
```

`NUXT_PORT` 设置开发服务的实际监听端口；`NUXT_PUBLIC_SITE_URL` 用于站点公开地址，不会改变监听端口。
`NUXT_PUBLIC_API_BASE` 留空，浏览器使用本地同源 `/api` 代理；代理保留媒体 307 跳转，由浏览器直连 Cloudflare。
代理目标填写线上后端 origin，不加 `/api` 后缀。修改环境变量后重新启动：

```sh
node scripts/run-nuxt-task.mjs dev --host 127.0.0.1 --port 3600
```

已配置 `NUXT_PORT=3600` 时，也可使用通常的 `npm run dev`。若旧进程仍显示 3000，在原终端按 Ctrl+C 停止后重新启动；
命令行显式传入的 `--port` 优先于环境变量。

浏览器打开 **http://localhost:3600**。必须使用 `localhost` 和 `3600`；`127.0.0.1`、其他端口和域名不在这项例外中。
此模式不需要配置 hosts、证书或 Caddy。

## 自动检查

保持本地前端运行，在另一个终端执行：

```sh
node infrastructure/local-development/check-media.mjs --asset-id=6858 --browser-channel=msedge
```

脚本通过独立的无头 Edge 浏览器访问本地页面，检查真实 `/api` 代理、307 后的网关响应、HEAD、Range、
无媒体 Cookie 读取、错误签名和直接打开被拒绝。输出只包含检查结果，不输出 Cookie、签名链接或凭据。
全部成功时退出码为 0，并输出 `"passed": true`。

`6858` 是本次验证使用的公开图片资产 ID；若以后被移除，换成线上仍公开的图片资产 ID。
未安装 Edge 时，可安装 Playwright Chromium 后省略 `--browser-channel=msedge`；也可指定已安装的 `chrome`。
脚本只验证媒体读取链路，账号登录、WebSocket 和上传需要分别验证。

## 交给其他开发者前的浏览器检查

1. 用新的无痕窗口打开 `http://localhost:3600`，开发者工具 Network 勾选 Disable cache。
2. 打开有公开图片的作品。图片请求应先走本地 `/api/content/media-assets/<ID>/content`，返回 307，
   再由浏览器向 `https://file.eqmemory.cn/v2/o/...` 请求，最终为 200 或 206，图片正常显示。
3. 打开可播放的视频或音频，播放并拖动进度。Range 请求应返回 206；有字幕、歌词的作品应正常显示文本。
4. 本地开发的网关响应应为 `Cache-Control: private, no-store`；带 Origin 的请求应返回
   `Access-Control-Allow-Origin: http://localhost:3600`。这些请求不要求 `eqmemory.cn` 的媒体 Cookie。
5. 将一条媒体网关链接直接放进新标签页打开，应返回 403。改用 `http://127.0.0.1:3600` 访问本地页面，
   媒体也应被拒绝；完成后换回 `localhost`。
6. 在线上 `https://next.eqmemory.cn` 打开相同作品，确认常规会话仍能显示媒体。

先在本机通过以上检查，再把代码和这份说明交给同事；不需要提供 Cloudflare Token、媒体签名密钥或自己的 Cookie。

## 失败时看哪一段

| 现象 | 检查位置 |
| --- | --- |
| 本地 `/api` 返回 502 | `.env` 的 `NUXT_API_PROXY_TARGET`、网络与线上后端可用性 |
| `/api` 返回 401/403，没有 307 | 该资源是否公开、后端权限和入口策略；Worker 开关只处理网关 |
| 已有 307，网关返回 403 `session` / `embedding` | Worker 的开发开关、精确来源、页面 Referer；确认已重启本地前端 |
| 网关 403 且响应是 Cloudflare HTML | WAF 的 localhost 例外是否仍带旧的时间限制或来源不匹配 |
| 网关返回 `token` / `expired` | 从页面重新请求签名链接，不复用旧地址；核查后端与 Worker 配置 |
| Network 显示 CSP 或 CORS 错误 | 检查页面 CSP 的存储来源、Origin 与网关 CORS；不要将浏览器 API 改成跨域直连来绕过 |

R2 分片上传使用独立的桶 CORS；这项开关只覆盖读取与已有下载授权，不自动放行上传或线上 API 的跨域访问。
来源头可伪造，该例外不能识别具体开发者；仍须持有后端签发的有效链接。
