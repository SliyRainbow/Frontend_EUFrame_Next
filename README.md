# EUFrame NEXT · 前端

**EUFrame NEXT** 是新一代小马（MLP / Brony）同人作品收录与交流平台，这是它的前端仓库。

用 Nuxt 4（SSR）和 Vue 3 编写，界面采用 Material Design 3 风格，支持浅色、深色与自定义主题色。站内包含视频、音乐、图集、小说、游戏五类作品的浏览与投稿，也带了社区论坛、周边商城、创作者工作台、商户中心和管理后台；侧栏边上探出脑袋的小马是站内吉祥物「溯光」。

配套后端：[Backend_EUFrame_Next](https://github.com/SliyRainbow/Backend_EUFrame_Next)

---

## 技术栈

| 层次 | 选型 |
| :--- | :--- |
| 框架 | Nuxt 4.6、Vue 3.5、Vue Router 5、TypeScript 6（strict） |
| 样式与动效 | Tailwind CSS 4、`@material/web`、Material Design 3 色阶令牌、GSAP、View Transitions API |
| 状态管理 | `useState`（SSR 请求隔离）、Pinia、`app/runtime/*.client.ts`（客户端单例） |
| 编辑与媒体 | Tiptap 3、Artplayer（含弹幕）、全局音频与 LRC 歌词播放器、Live2D Cubism Core |
| 实时与图表 | STOMP over SockJS、Apache ECharts 6 |
| 安全与多语言 | `nuxt-security`（CSP Nonce）、HttpOnly Cookie 会话、`@nuxtjs/i18n`（中英双语） |
| 测试 | Vitest 4 + Vue Test Utils + happy-dom、Playwright |

---

## 本地启动

需要 **Node.js `24.15.0` 或更高版本**。

```bash
npm ci
npm run dev
```

启动后打开 `http://localhost:3000`，默认会把 `/api/*` 反向代理到本机的 `http://localhost:8080`。如果后端跑在别的地址，在项目根目录建一份 `.env` 即可（全是服务地址，不含密钥）：

```dotenv
NUXT_API_PROXY_TARGET=http://127.0.0.1:8080
NUXT_PUBLIC_API_BASE=
NUXT_PUBLIC_WS_BASE=http://127.0.0.1:8080
NUXT_PUBLIC_SITE_URL=http://localhost:3000
```

- 只在本地跑前端、但要连线上测试接口并读取受保护的 R2 媒体时，参考 [`LOCALHOST.md`](infrastructure/local-development/LOCALHOST.md) 或 [`infrastructure/local-development/README.md`](infrastructure/local-development/README.md)。
- 生产与预发构建会强制检查上面四个环境变量，漏配直接报错退出。执行 `npm run build` 生成 `.output/` 后，用 `npm start` 启动。

---

## 目录结构

```text
app/
  pages/                 路由页面
  layouts/               布局外壳（default / admin / merchant）
  components/            通用控件与各业务组件
  composables/           跨组件状态、分页与请求封装
  features/<业务>/       按业务拆分的逻辑（ESLint 与单测会检查依赖方向）
    api/                 接口请求与数据转换
    model/               类型与纯业务规则（不发请求、不依赖 Vue 状态）
    presentation/        展示格式转换
    realtime/            弹幕等实时事件协议
  services/              底层 HTTP 封装（services/http.ts）与 STOMP 连接
  runtime/               仅客户端运行的单例（音乐播放、上传队列等）
  config/                导航菜单与后台设置表单定义
  i18n/locales/          中英文词条（zh-CN / en-US）
  assets/css/            MD3 令牌与全局样式
server/                  Nitro 服务端插件与路由（动态存储 CSP、Sitemap）
tests/                   unit / components / pages / e2e
```

---

## 开发约定

1. **REST 请求统一走 `app/services/http.ts`**：它负责解包 `Result`、给写请求加上 `X-EUFrame-CSRF: 1` 头、带 Cookie 以及处理登录态静默刷新。业务接口按领域放进 `app/features/<业务>/api/`，不要在组件里直接调 `fetch`。
2. **ID 一律用字符串**：后端主键是 64 位长整型，超出 JS 安全整数范围，不要对 ID 调 `Number()` 或 `parseInt()`。
3. **新增顶层接口前缀记得加白名单**：[`nuxt.config.ts`](nuxt.config.ts) 里的 `apiPrefixes` 只转发列出的前缀，后端新开顶层 `/api/<xxx>` 时要同步补上，否则浏览器里会 404。
4. **WebSocket 直连后端**：Nitro 的普通路由代理不转发 WebSocket Upgrade，连接走 `NUXT_PUBLIC_WS_BASE`，鉴权用 `/api/auth/ws-ticket` 换取的短期票据。
5. **注意 SSR 状态隔离**：跨组件状态用 `useState`，不要在普通 `.ts` 顶层放可变的 `ref` / `reactive`，否则会在不同用户的 SSR 请求之间串数据。纯浏览器对象放 `app/runtime/*.client.ts`。
6. **主滚动容器在 `AppShell` 内部**：常规页面在 `[data-testid="app-content"]` 内滚动而不是 `window`，滚动位置恢复由 `router.options.ts` 和 `utils/layout-scroll.ts` 处理。
7. **中英文词条同步改**：改 `zh-CN` 时记得同步改 `en-US`，单测会检查两边键名是否对齐。

---

## 测试与检查

```bash
npm run lint               # ESLint
npm run typecheck          # 类型检查（应用与测试分开校验）
npm run test:unit          # Vitest 单元、组件与页面测试
npm run test:e2e           # Playwright 浏览器测试
npm run audit:dependencies # 依赖漏洞检查
```

`typecheck` 和 `build` 使用独立的 `.euframe-cache` 目录，不会覆盖正在运行的 `npm run dev` 缓存，开发时可以同时跑。
