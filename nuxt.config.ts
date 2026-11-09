// https://nuxt.com/docs/api/configuration/nuxt-config
import { relative, resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'

const isProduction = process.env.NODE_ENV === 'production'
const configuredBuildDir = process.env.EUFRAME_NUXT_BUILD_DIR || '.nuxt'
const testsFromBuildDir = relative(resolve(configuredBuildDir), resolve('tests')).replaceAll('\\', '/')
const deploymentEnvironment = (process.env.NUXT_DEPLOYMENT_ENV || process.env.NUXT_ENV || '').trim().toLowerCase()
const requiresExplicitServiceConfig = isProduction
  || ['staging', 'preview', 'preprod'].includes(deploymentEnvironment)

function configuredServiceUrl(name: string, developmentFallback: string): string {
  const value = process.env[name]?.trim()
  if (!value) {
    if (requiresExplicitServiceConfig) {
      throw new Error(`[nuxt.config] ${name} must be set in ${deploymentEnvironment || 'production'} builds`)
    }
    return developmentFallback
  }

  try {
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('unsupported protocol')
  } catch {
    throw new Error(`[nuxt.config] ${name} must be an absolute http(s) URL`)
  }
  return value.replace(/\/$/, '')
}

const configuredApiProxyTarget = configuredServiceUrl('NUXT_API_PROXY_TARGET', 'http://localhost:8080')
const configuredSiteUrl = configuredServiceUrl(
  'NUXT_PUBLIC_SITE_URL',
  `http://localhost:${process.env.NUXT_PORT || '3000'}`
)
const configuredWsBase = configuredServiceUrl('NUXT_PUBLIC_WS_BASE', 'http://localhost:8080')
const configuredWsOrigin = configuredWsBase.replace(/^http/, 'ws')
/** 站点本身走 HTTPS 时，才让浏览器把 http 请求升级成 https、并记住只用 HTTPS */
const servesHttps = configuredSiteUrl.startsWith('https://')

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  buildDir: configuredBuildDir,
  ignore: ['.euframe-cache/**'],
  devtools: { enabled: true },
  sourcemap: { client: false, server: false },
  // Match package.json's Node runtime; monetary values use native bigint in SSR too.
  nitro: { esbuild: { options: { target: 'node24' } } },
  modules: ['@nuxtjs/color-mode', '@nuxtjs/i18n', '@pinia/nuxt', '@nuxt/eslint', 'nuxt-security'],
  // The HTTPS address exposed by a development reverse proxy is a valid origin
  // even though the internal Nuxt listener itself uses HTTP on loopback.
  devServer: {
    cors: {
      origin: [configuredSiteUrl, /^https?:\/\/(?:(?:[^:]+\.)?localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/]
    }
  },
  imports: {
    dirs: ['composables/ui']
  },
  css: ['~/assets/css/main.css'],
  app: {
    // layout 使用 out-in，避免两个 h-screen AppShell 同时参与布局。旧壳立即卸载，
    // 新壳由全局 CSS 做短促进入；同 layout 的页面动画仍由 app.vue 的 GSAP 钩子处理。
    layoutTransition: {
      name: 'layout',
      mode: 'out-in'
    },
    head: {
      // 全站标题模板只在此定义；页面用 useSeo 提供标题，避免模板跨路由叠加。
      // 默认 SEO 在 SSR 输出，页面可覆盖各项 metadata。
      titleTemplate: '%s - EUFrame NEXT - 下一代小马同人收录与整理平台',
      // 全局默认 title——给"未传 title"的页面（如未来某个忘了 useSeo 的页面）做兜底。
      // 首页明确用 useSeo 传"首页"作为 title，不走这个兜底。
      title: '探索',
      htmlAttrs: { lang: 'zh-CN' },
      link: [
        { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' }
      ],
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: 'EUFrame NEXT 是新一代小马同人收录与整理平台，汇集来自全球 Brony 社区的视频、图集、音乐、文学、游戏与周边创作。在这里，友谊的魔法以代码、画笔与音符延续。' },
        { name: 'theme-color', content: '#2563eb' },
        // OpenGraph：分享到社交平台时的卡片预览
        { property: 'og:site_name', content: 'EUFrame NEXT' },
        { property: 'og:type', content: 'website' },
        { property: 'og:title', content: 'EUFrame NEXT - 下一代小马同人收录与整理平台' },
        { property: 'og:description', content: '汇集来自全球 Brony 社区的视频、图集、音乐、文学、游戏与周边创作。' },
        { property: 'og:image', content: `${configuredSiteUrl}/og-default.png` },
        // Twitter card：Twitter / X 抓 og 也读 twitter:* 的话用 summary_large_image 卡型更显眼
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: 'EUFrame NEXT - 下一代小马同人收录与整理平台' },
        { name: 'twitter:description', content: '汇集来自全球 Brony 社区的视频、图集、音乐、文学、游戏与周边创作。' },
        { name: 'twitter:image', content: `${configuredSiteUrl}/og-default.png` }
      ]
    }
  },
  /**
   * 浏览器 API 默认同源，经下方允许的 Nitro 路径代理到内部 API。
   * 私有 SSR 请求由 plugins/auth-session.server.ts 等入口使用当前请求的 fetch 转发凭据。
   * wsBase 为 STOMP/SockJS 的后端地址；普通 HTTP 代理规则不承担 WebSocket Upgrade。
   */
  runtimeConfig: {
    apiProxyTarget: configuredApiProxyTarget,
    public: {
      apiBase: process.env.NUXT_PUBLIC_API_BASE || '',
      wsBase: configuredWsBase,
      // SEO / sitemap 的唯一可信 origin。生产环境必须显式注入，绝不从请求 Host 推断，
      // 避免 Host header poisoning 污染 canonical、OG URL 与 sitemap。
      siteUrl: configuredSiteUrl
    }
  },
  /**
   * Nitro proxy 设计：
   *
   * 不能粗暴 `/api/**` 全代理，必须避免把前端内部请求误送到后端。
   * 所以这里**正面白名单**，只把后端真有的路径前缀代理出去。
   *
   * 后端顶层路径（来源：grep RequestMapping）：
   *   /api/auth /api/users /api/messages /api/growth /api/search
   *   /api/content/* /api/admin/*
   *
   * /api/ws 故意不在这里——WebSocket 由前端代码直连 wsBase，不经 nitro。
   *
   * 加新接口时：如果新前缀不在下面这堆里，记得补一条 routeRule。
   */
  security: {
    nonce: true,
    headers: {
      crossOriginEmbedderPolicy: false,
      contentSecurityPolicy: {
        'default-src': ["'self'"],
        'script-src': ["'self'", "'strict-dynamic'", "'nonce-{{nonce}}'"],
        'script-src-attr': ["'none'"],
        'worker-src': ["'self'", 'blob:'],
        'style-src': ["'self'", "'unsafe-inline'"],
        'img-src': ["'self'", 'data:', 'blob:', 'https:'],
        'font-src': ["'self'", 'data:'],
        // 存储来源（媒体网关、对象存储）运行时从后端读，由 server/plugins/storage-origins.ts 补进来
        'connect-src': ["'self'", 'blob:', configuredWsBase, configuredWsOrigin],
        'media-src': ["'self'", 'blob:', 'https:'],
        'object-src': ["'none'"],
        'frame-ancestors': ["'none'"],
        'base-uri': ["'self'"],
        'form-action': ["'self'"],
        // 仅 HTTPS 站点启用请求升级；本地 HTTP 入口不能被强制升级到未提供的 TLS 端口。
        'upgrade-insecure-requests': servesHttps
      },
      xFrameOptions: 'DENY',
      xContentTypeOptions: 'nosniff',
      referrerPolicy: 'strict-origin-when-cross-origin',
      permissionsPolicy: {
        camera: [], microphone: [], geolocation: [], payment: [],
        fullscreen: ['self']
      },
      strictTransportSecurity: isProduction && servesHttps
        ? { maxAge: 31_536_000, includeSubdomains: true, preload: true }
        : false
    },
    requestSizeLimiter: false,
    rateLimiter: false,
    xssValidator: false,
    corsHandler: false,
    allowedMethodsRestricter: false,
    removeLoggers: false
  },
  routeRules: (() => {
    const target = configuredApiProxyTarget

    // 仅转发明确允许的业务路径，避免将全部后端端点暴露为代理入口。
    // CSP 的 nonce、Worker/blob 与存储来源规则在 security.headers 和 storage-origins 插件维护。
    const apiPrefixes = [
      '/api/auth',
      '/api/users',
      '/api/messages',
      '/api/growth',
      '/api/search',
      '/api/content',
      '/api/feed',
      '/api/forum',
      '/api/moderation',
      '/api/interaction',
      '/api/collections',
      '/api/recommendations',
      '/api/view-history',
      '/api/commerce',
      // 系统商城（装扮）的货架与别人穿着的装扮；买与穿戴在 /api/users/me/decorations
      '/api/decorations',
      '/api/system',
      '/api/admin'
    ]
    // 转发不替浏览器跟随跳转：媒体内容端点用 307 把浏览器送到媒体网关，必须由浏览器自己带着 cookie 去取；
    // Node 的 fetch 默认会在服务端跟过去，跨域时还会丢掉 cookie。
    const passRedirects = { redirect: 'manual' } as const
    // statusCode 用字面量类型：Nitro 的 routeRules 只接受具体的 HTTP 状态码联合，
    // 写成 number 会被判为不兼容。
    const rules: Record<string, {
      proxy?: { to: string; fetchOptions: typeof passRedirects }
      redirect?: { to: string; statusCode: 301 }
      headers?: Record<string, string>
    }> = {}
    for (const prefix of apiPrefixes) {
      // 前缀本身也可能就是接口（GET /api/recommendations、DELETE /api/view-history）。只挂 `/**` 的话，
      // Nitro 会把它转发成带尾斜杠的 `/api/xxx/`，而 Spring 不认尾斜杠——游客 403、登录用户 404。
      // 精确规则比通配规则更具体，同一路径上以它为准，查询串照带。
      rules[prefix] = { proxy: { to: `${target}${prefix}`, fetchOptions: passRedirects } }
      rules[`${prefix}/**`] = { proxy: { to: `${target}${prefix}/**`, fetchOptions: passRedirects } }
    }
    // 商户经营从账号中心搬进了独立的 /merchant 平台。旧地址多半躺在某些人的收藏夹里，
    // 留一条 301 比让他们撞 404 强；301 而非 302 是因为这次搬迁是永久的。
    rules['/account/shop/products'] = { redirect: { to: '/merchant/products', statusCode: 301 } }
    rules['/account/pass-orders'] = { redirect: { to: '/account/orders', statusCode: 301 } }
    // These pages receive one-use OAuth tickets in their URLs.
    for (const route of ['/auth/qq/bind', '/auth/qq/complete']) {
      rules[route] = { headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } }
    }
    return rules
  })(),
  /**
   * tests/ 走 vitest，自带的 #imports 别名（vitest.config.ts 里指向 tests/mocks/nuxt-imports.ts）
   * 与 Nuxt 生成的真实 #imports 模块定义不同——前者多导出了 resetNuxtImportMocks / setMockRoute
   * 等测试桩件函数。如果让 nuxi typecheck 也扫 tests/，就会拿 Nuxt 的 #imports 去校验测试代码，
   * 报一堆 "no exported member 'resetNuxtImportMocks'" 这种噪声。
   *
   * 通过这个 hook 把 tests/ 加进应用 tsconfig.exclude，避免应用检查误用 Nuxt 的 #imports。
   * tests/ 由 scripts/run-nuxt-task.mjs 使用 tsconfig.tests.json 单独检查，且复用同一套质量门禁。
   */
  hooks: {
    'prepare:types' ({ tsConfig }: { tsConfig: { exclude?: string[] } }) {
      const exclude = tsConfig.exclude ?? (tsConfig.exclude = [])
      if (!exclude.includes(testsFromBuildDir)) exclude.push(testsFromBuildDir)
      if (!exclude.includes(`${testsFromBuildDir}/**/*`)) exclude.push(`${testsFromBuildDir}/**/*`)
    }
  },
  /** Vite 开发服务器仅允许明确的本地调试来源；生产 Nitro 服务不使用此规则。 */
  vite: {
    plugins: [tailwindcss()],
    vue: {
      template: {
        compilerOptions: {
          isCustomElement: (tag: string) => tag.startsWith('md-')
        }
      }
    },
    server: {
      allowedHosts: ['nextdev.eqmemory.cn', 'localhost', '127.0.0.1']
    }
  },
  colorMode: {
    preference: 'system',
    fallback: 'light',
    classSuffix: '',
    // Cookie 让 SSR 与客户端读取相同的主题偏好；项目专用 key 避免与其他站点冲突。
    storage: 'cookie',
    storageKey: 'euframe_color_mode_v2'
  },
  i18n: {
    restructureDir: '.',
    strategy: 'no_prefix',
    defaultLocale: 'zh-CN',
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: 'euframe_locale',
      redirectOn: 'root'
    },
    locales: [
      { code: 'zh-CN', language: 'zh-CN', name: '简体中文' },
      { code: 'en-US', language: 'en-US', name: 'English' }
    ],
    vueI18n: 'i18n.config.ts'
  }
})
