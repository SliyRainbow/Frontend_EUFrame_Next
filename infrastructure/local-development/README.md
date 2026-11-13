# 本地前端访问受保护的线上媒体

直接使用 `http://localhost:3600`、连接线上后端的配置与验证步骤见 [localhost 开发验证](LOCALHOST.md)。以下配置用于通过 HTTPS 开发域名沿用常规媒体会话校验。

适用于只在本机运行 Nuxt、API 使用线上后端的开发环境。Nuxt 继续监听 `127.0.0.1:3600`，浏览器通过 `https://nextdev.eqmemory.cn` 访问本机 HTTPS 入口。

```text
浏览器 https://nextdev.eqmemory.cn
  → 本机 Caddy :443
  → 本机 Nuxt :3600
  → 线上 API

浏览器媒体请求 → file.eqmemory.cn
```

媒体请求继续使用后端签发的 URL、`euframe_media` Cookie 和网关的嵌入校验。Caddy 只转发本地 Nuxt 请求，媒体字节仍由浏览器直接向文件网关读取。

## 站点管理员准备

- Worker 的 `MEDIA_ALLOWED_ORIGINS` 和 R2 桶 CORS 必须允许 `https://nextdev.eqmemory.cn`。目前线上这两处已有该来源。
- 线上后端的 `EUFRAME_ALLOWED_ORIGINS` 也需包含该来源，保留原有条目。当前线上预检对该来源返回 `403 Invalid CORS request`；配置由管理员应用并重新加载后端后，才能完整使用浏览器 API。
- 使用支持 Fetch Metadata 的现代浏览器。网关前置 WAF 的旧浏览器 Referer 回退规则也应与可信开发域名保持一致，不能将任何 `localhost` 请求视为免鉴权身份。

Cloudflare 管理令牌、R2 访问密钥及媒体签名密钥均不需要分发到开发者的前端环境。

## 开发者一次性配置

1. 安装 [Caddy](https://caddyserver.com/docs/install)。
2. 在本机 hosts 中加入：

   ```text
   127.0.0.1 nextdev.eqmemory.cn
   ```

   Windows 文件为 `C:\Windows\System32\drivers\etc\hosts`，编辑需要管理员权限；macOS/Linux 为 `/etc/hosts`。映射仅影响本机，此时该开发域名展示本机代码。
3. 将 [env.example](env.example) 中的值合并到自己的 `.env`，保留其他本地设置。`NUXT_PUBLIC_API_BASE` 留空，让浏览器 API 使用同源路径；`NUXT_API_PROXY_TARGET` 指向线上 API 的实际 origin。

## 启动

在前端项目根目录打开两个终端。

终端一运行 Nuxt：

```sh
node scripts/run-nuxt-task.mjs dev --host 127.0.0.1 --port 3600
```

终端二运行本地 HTTPS 入口：

```sh
caddy run --config infrastructure/local-development/Caddyfile --adapter caddyfile
```

首次运行时，在另一个终端信任 Caddy 为本机生成的开发 CA：

```sh
caddy trust --address 127.0.0.1:20360
```

信任证书可能需要管理员权限，具体机制见 [Caddy 本地 HTTPS](https://caddyserver.com/docs/automatic-https#local-https)。证书及私钥由 Caddy 保存在开发者本机，不加入仓库。

使用浏览器打开 **`https://nextdev.eqmemory.cn`**，按正常流程登录。地址使用默认 HTTPS 端口；不要在浏览器地址后添加 `:3600`，否则它会成为另一条 Origin。

当前 Nuxt 的热更新服务与开发监听器共用入口，Caddy 的反向代理支持 WebSocket 升级。停止开发时在两个终端按 Ctrl+C；若要访问原远程开发站，移除本机 hosts 映射。

## 排查访问失败

- 本地 `443` 或 `20360` 被占用：将此站点配置合并到已有 HTTPS 代理，或调整本地代理的管理端口；不要关闭不属于本项目的服务。
- `Invalid CORS request`：检查线上后端允许来源是否包含精确的 `https://nextdev.eqmemory.cn`。
- `[storage-origins] fetch failed`：检查 Nuxt 服务端的 `NUXT_API_PROXY_TARGET`，不能只设置浏览器侧 API 地址。
- 网关返回 `session`、`embedding` 或 `origin`：确认浏览器使用受信任证书的 HTTPS 开发域名；在浏览器存储面板核查媒体 Cookie 的 Domain、Secure 和 SameSite 属性，不复制或输出 Cookie 值。
- 直接输入复制的媒体链接仍可能被拒绝，这是原有嵌入与会话绑定规则的结果。

来源规则见 [Cookie 的 Domain 与 SameSite](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)；代理行为见 [Caddy reverse_proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy)。
