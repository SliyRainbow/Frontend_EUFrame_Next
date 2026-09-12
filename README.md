# EUFrame NEXT · 前端

小马同人内容收录与整理平台的前端。Nuxt 4 SSR 应用，覆盖五类作品（视频 / 音乐 / 图集 /
文学 / 游戏）的浏览与投稿、论坛、账号中心、创作者工作台与运营后台。

配套后端：[Backendend_EUFrame_Next](https://github.com/SliyRainbow/Backendend_EUFrame_Next)

---

## 技术选型

| 层次 | 选型 |
| --- | --- |
| 框架 | Nuxt 4.5、Vue 3.5、Vue Router 5、TypeScript 6（strict） |
| 样式 | Tailwind CSS 4、Material Web（`md-*` 自定义元素）、Material Design 3 令牌 |
| 状态 | `useState`（按 SSR 请求隔离）、Pinia（消息中心 / 签到）、`app/runtime/*.client.ts` 单例 |
| 富文本 / 媒体 | Tiptap 3、Artplayer + 弹幕插件、自研音频播放器、图片裁剪 |
| 实时 | STOMP over SockJS，直连后端（不经 Nitro 代理） |
| 安全 | nuxt-security、逐请求 CSP nonce、HttpOnly cookie 会话 |
| i18n | `@nuxtjs/i18n`，中英双语，按业务域拆分词条 |
| 测试 | Vitest + happy-dom + Vue Test Utils，Playwright（E2E） |

---

## 快速开始

```bash
npm ci
cp .env.example .env    # 按需修改后端地址
npm run dev             # http://localhost:3000
```

`.env` 只含 4 个非敏感的服务地址，没有任何密钥：

| 变量 | 说明 |
| --- | --- |
| `NUXT_API_PROXY_TARGET` | Nitro 把 `/api/**` 反向代理到的后端地址 |
| `NUXT_PUBLIC_API_BASE` | 浏览器侧 baseURL，**留空**以走同源代理 |
| `NUXT_PUBLIC_WS_BASE` | WebSocket 后端绝对地址（必须直连，见下） |
| `NUXT_PUBLIC_SITE_URL` | canonical origin，用于 SEO / OG / sitemap |

生产与 staging 构建会强制要求显式配置以上地址，缺失直接构建失败，避免误用开发默认值。

---

## 质量门禁

```bash
npm run lint        # ESLint
npm run typecheck   # vue-tsc（应用与测试分别用不同 tsconfig）
npm run test        # Vitest
npm run build       # Nuxt 生产构建
npm run test:e2e    # Playwright
```

当前基线：**929 个单元测试通过**，typecheck 与 lint 均无告警。CI（`.github/workflows/quality.yml`）
在每次 push 与 PR 上依次执行 lint → typecheck → 单测 → 构建 → E2E。

2026-09-13 本地完整 E2E 为 18/18 通过（单 worker，含 4 个依赖真实后端的场景）；CI 默认仍需显式启用 `EUFRAME_E2E_LIVE_BACKEND` 才运行这 4 个场景。构建依赖弃用/体积告警不包含在 lint 结果中。

`scripts/run-nuxt-task.mjs` 为 build / generate / typecheck 分配独立的 `.euframe-cache` 构建目录，
因此这些命令**不会覆盖正在运行的 `npm run dev` 的 `.nuxt` 目录**。

---

## 目录结构

```
app/
  pages/          文件路由（48 个页面）
  components/     展示与交互组件
  composables/    状态编排与业务行为
  services/       按域划分的 REST 客户端（统一经 services/http.ts）
  features/content/
    api/          内容域接口
    model/        传输模型
    presentation/ 各类详情的展示模型
    realtime/     视频弹幕 socket
  runtime/        仅客户端的运行时单例（音乐播放器、上传任务、消息中心、签到）
  stores/         Pinia
  config/         导航与后台设置的 schema 驱动配置
  i18n/locales/   zh-CN / en-US
  plugins/ middleware/ layouts/ utils/ types/
server/           Nitro 服务端路由（目前仅 sitemap）
tests/            unit / components / pages / e2e
```

---

## 关键约定

接手开发前请先了解这几条，它们都对应过真实的线上问题：

**1. 所有 REST 请求走 `app/services/http.ts`**
它统一负责 `Result` 信封解包、`ApiError` 封装、写请求自动附加 `X-EUFrame-CSRF: 1` 头、
`credentials: 'include'`。绕过它就会丢掉全局 401 处理与错误提示。
唯一的例外是 `plugins/auth-session.server.ts`，SSR 阶段需要手动透传入站 cookie。

**2. ID 一律当字符串处理**
后端主键是 bigint，超出 JavaScript 安全整数范围。接口返回的 ID 多为字符串，
前端用 `utils/id.ts` 的 `normalizeId` 归一。**不要对 ID 调 `Number()` 或 `parseInt()`**。

**3. 新增后端接口前缀要同步 Nitro 白名单**
`nuxt.config.ts` 的 `apiPrefixes` 是正面白名单，只有列出的前缀才会被代理到后端。
新增顶层前缀（如 `/api/foo`）不登记就会在浏览器里 404。

**4. WebSocket 必须直连后端**
Nitro 的 `routeRules.proxy` 是普通 HTTP 反向代理，不处理 `Upgrade` 头。
WS 走 `NUXT_PUBLIC_WS_BASE`，鉴权用 `/api/auth/ws-ticket` 换取的 5 分钟短期票据。

**5. SSR 请求内的展示状态用 `useState`，不要用模块级 `ref`**
Nitro 是单进程多请求，模块作用域的响应式变量会在不同用户的 SSR 请求之间泄漏。
需要在同一 Nuxt 应用内合并请求或缓存时，以 `useNuxtApp()` 实例作为 WeakMap 归属，并把会话键纳入有效性；不要用 `useState` 返回的 ref 对象做身份键。退出登录或切换账号时，未完成请求必须失效。只有确定仅在客户端运行的状态才可以放进 `app/runtime/*.client.ts`。

**6. 滚动由 AppShell 内部容器接管**
路由 `scrollBehavior` 返回 `false`，滚动位置由 `utils/page-scroll-buffer.ts` 与
`utils/layout-scroll.ts` 协作恢复。直接操作 `window.scrollY` 不会生效。

**7. 后台使用 Material Web 自定义元素**
`md-*` 标签在 `nuxt.config.ts` 中注册为 custom element。修改输入/菜单类组件时
请沿用现有包装器与测试约定。
