# EUFrame NEXT · 前端

Nuxt 4 SSR 应用，使用 Vue 3、Pinia、Tailwind CSS、Material Web 和中英文 i18n。
包括五类作品、论坛、推荐、创作者工作台、账号中心、商城、商户平台及运营后台。

配套后端：[Backend_EUFrame_Next](https://github.com/SliyRainbow/Backend_EUFrame_Next)。
开发、数据库与事务规范统一维护在后端的 `docs/README.md`，不在两端复制。

## 本地运行

使用 Node 24.15.0+（CI 使用 Node 24），执行 `npm ci` 后运行 `npm run dev`。
Node 版本须同时满足 Nuxt 和 nuxt-security 的要求，项目在 `package.json` 中声明了支持范围。
生产构建必须显式配置以下环境变量：

```dotenv
NUXT_API_PROXY_TARGET=http://127.0.0.1:8080
NUXT_PUBLIC_API_BASE=
NUXT_PUBLIC_WS_BASE=http://127.0.0.1:8080
NUXT_PUBLIC_SITE_URL=http://localhost:3000
```

浏览器 REST 请求经 Nitro 的 `/api` 白名单代理访问后端，认证使用 HttpOnly Cookie。
WebSocket 直接连接 `NUXT_PUBLIC_WS_BASE`，使用短期 ticket。私有 SSR 请求使用当前请求的凭据，
账号状态和缓存不能作为进程级单例共享。后端 bigint ID 在前端保持字符串。

## 质量检查

```sh
npm audit --audit-level=high
npm run lint
npm run typecheck
npm run test:unit
npx playwright install chromium
npm run test:e2e
```

Playwright 默认先执行生产构建，再启动预览服务，因此 CI 无需重复运行 `npm run build`。
单独交付构建时执行 `npm run build`，产物为 `.output/`。
需要真实后端的浏览器用例通过 `EUFRAME_E2E_LIVE_BACKEND` 显式开启；默认 CI 使用接口夹具。

## 目录与清理

- `app/pages` 负责路由与组合，`app/features` 放领域接口、模型与展示映射。
- `app/services/http.ts` 统一响应解包、错误与会话刷新；`server` 放 Nitro 扩展。
- `tests` 保留单元、组件、页面和浏览器回归；测试夹具不放入 `public`。
- `public` 中的文件原样对外发布，只保留实际使用的静态资源。默认分享图是 `og-default.png`，图标是 `favicon.ico`。
- `.nuxt`、`.euframe-cache`、`.output`、`coverage`、`test-results`、`playwright-report` 都是可重新生成的目录。停止相关开发或预览进程后可以清理；`npm ci` 可重建 `node_modules`。

环境文件、上传内容和数据库备份不是构建缓存，不属于常规清理范围。
