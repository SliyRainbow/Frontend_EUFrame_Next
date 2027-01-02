// https://nuxt.com/docs/api/configuration/nuxt-config
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { relative, resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import type { MascotManifest } from './app/features/mascot/engine/types'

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

function optionalServiceUrl(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) return ''

  try {
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('unsupported protocol')
  } catch {
    throw new Error(`[nuxt.config] ${name} must be an absolute http(s) URL`)
  }
  return value.replace(/\/+$/, '')
}

const configuredApiProxyTarget = configuredServiceUrl('NUXT_API_PROXY_TARGET', 'http://localhost:8080')
const configuredSiteUrl = configuredServiceUrl(
  'NUXT_PUBLIC_SITE_URL',
  `http://localhost:${process.env.NUXT_PORT || '3000'}`
)
const configuredWsBase = optionalServiceUrl('NUXT_PUBLIC_WS_BASE')
const initialCspWsHttpOrigin = new URL(
  configuredWsBase || (requiresExplicitServiceConfig ? configuredSiteUrl : 'http://localhost:8080')
).origin
const initialCspWsSocketOrigin = initialCspWsHttpOrigin.replace(/^http/, 'ws')
/** 仅当站点对外采用 HTTPS 时才启用不安全请求自动升级与 HSTS。 */
const servesHttps = configuredSiteUrl.startsWith('https://')

export default defineNuxtConfig({
  modules: ['@nuxtjs/color-mode', '@nuxtjs/i18n', '@pinia/nuxt', '@nuxt/eslint', 'nuxt-security'],
  components: [
    { path: '~/components/ui', pathPrefix: false },
    '~/components'
  ],
  imports: {
    dirs: ['composables/ui']
  },
  devtools: { enabled: true },
  app: {
    // layout 使用 out-in，避免两个 h-screen AppShell 同时参与布局。跨 layout 切换由 app.vue 驱动浏览器原生
    // View Transitions API 实现顶栏/侧栏锚定与主区共享轴动画，不支持的环境回退至全局 CSS 与 GSAP 进入；
    // 同 layout 的页面动画仍由 app.vue 的 GSAP 钩子处理。
    layoutTransition: {
      name: 'layout',
      mode: 'out-in'
    },
    head: {
      // 提供初始 SEO 默认值；站点名称加载后由 app.vue 维护动态标题模板。
      titleTemplate: '%s - EUFrame NEXT - 下一代小马同人收录与整理平台',
      // 全局默认页面标题（供未显式调用 useSeo 的路由使用；首页已通过 useSeo 指定专属标题）。
      title: '探索',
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
        // Twitter 分享卡片元数据，采用大图摘要样式呈现站点封面
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: 'EUFrame NEXT - 下一代小马同人收录与整理平台' },
        { name: 'twitter:description', content: '汇集来自全球 Brony 社区的视频、图集、音乐、文学、游戏与周边创作。' },
        { name: 'twitter:image', content: `${configuredSiteUrl}/og-default.png` }
      ]
    }
  },
  css: ['~/assets/css/main.css'],
  colorMode: {
    preference: 'system',
    fallback: 'light',
    classSuffix: '',
    // Cookie 让 SSR 与客户端读取相同的主题偏好；项目专用 key 避免与其他站点冲突。
    storage: 'cookie',
    storageKey: 'euframe_color_mode_v2'
  },
  /**
   * 浏览器 API 默认同源，由服务端运行时中间件 `server/middleware/apiProxy.ts`
   * 按白名单动态转发至 `runtimeConfig.apiProxyTarget`（支持启动期 `NUXT_API_PROXY_TARGET` 覆盖）。
   * 私有 SSR 请求由 `plugins/authSession.server.ts` 等入口通过当前请求上下文转发凭据。
   * `wsBase` 为 STOMP/SockJS 实时通道地址；普通 HTTP 代理不承担 WebSocket Upgrade。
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
  buildDir: configuredBuildDir,
  ignore: ['.euframe-cache/**'],
  /**
   * 静态路由规则仅保留重定向与敏感页面缓存头；
   * 后端 API 反向代理已移至 `server/middleware/apiProxy.ts` 在运行时解析上游地址，
   * 避免将构建期环境地址固化进 Nitro 编译产物。
   */
  routeRules: (() => {
    const rules: Record<string, {
      redirect?: { to: string, statusCode: 301 }
      headers?: Record<string, string>
    }> = {}
    // 保留旧商户入口、通行证订单入口与旧版接口文档路径的永久重定向。
    rules['/account/shop/products'] = { redirect: { to: '/merchant/products', statusCode: 301 } }
    rules['/account/pass-orders'] = { redirect: { to: '/account/orders', statusCode: 301 } }
    rules['/docs/api-reference'] = { redirect: { to: '/docs/reference', statusCode: 301 } }
    // 以下页面通过 URL 接收一次性 OAuth 票据或授权参数，禁止缓存与 Referer 外泄。
    for (const route of ['/auth/qq/bind', '/auth/qq/complete', '/oauth/authorize', '/account/applications']) {
      rules[route] = { headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } }
    }
    return rules
  })(),
  sourcemap: { client: false, server: false },
  // The HTTPS address exposed by a development reverse proxy is a valid origin
  // even though the internal Nuxt listener itself uses HTTP on loopback.
  devServer: {
    cors: {
      origin: [configuredSiteUrl, /^https?:\/\/(?:(?:[^:]+\.)?localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/]
    }
  },
  compatibilityDate: '2025-07-15',
  // Match package.json's Node runtime; monetary values use native bigint in SSR too.
  nitro: {
    esbuild: { options: { target: 'node24' } },
    hooks: {
      async compiled(nitro) {
        if (nitro.options.dev) return
        const modelDir = resolve(nitro.options.output.publicDir, 'mascot/model')
        let rawManifest: string
        try {
          rawManifest = await readFile(resolve(modelDir, 'manifest.json'), 'utf8')
        } catch {
          // Optional mascot asset bundle: webmasters disabling or removing default Live2D assets can still build cleanly.
          return
        }
        const manifest: MascotManifest = JSON.parse(rawManifest)
        for (const entry of Object.values(manifest.files).flat()) {
          const bytes = await readFile(resolve(modelDir, entry.path))
          if (bytes.length !== entry.bytes || createHash('sha256').update(bytes).digest('hex') !== entry.sha256) {
            throw new Error(`Built mascot asset does not match manifest: ${entry.path}`)
          }
        }
      }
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
  /**
   * 应用类型检查排除使用模拟 Nuxt 导入的测试目录。
   * 测试通过 tsconfig.tests.json 独立检查，并纳入相同的质量门禁。
   */
  hooks: {
    'prepare:types'({ tsConfig }: { tsConfig: { exclude?: string[] } }) {
      const exclude = tsConfig.exclude ?? (tsConfig.exclude = [])
      if (!exclude.includes(testsFromBuildDir)) exclude.push(testsFromBuildDir)
      if (!exclude.includes(`${testsFromBuildDir}/**/*`)) exclude.push(`${testsFromBuildDir}/**/*`)
    }
  },
  eslint: {
    config: {
      stylistic: {
        indent: 2,
        quotes: 'single',
        semi: false,
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  },
  i18n: {
    restructureDir: '.',
    langDir: 'app/i18n/locales',
    strategy: 'no_prefix',
    defaultLocale: 'zh-CN',
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: 'euframe_locale',
      redirectOn: 'root'
    },
    locales: [
      { code: 'zh-CN', language: 'zh-CN', name: '简体中文', file: 'zh-CN.ts' },
      { code: 'en-US', language: 'en-US', name: 'English', file: 'en-US.ts' }
    ],
    vueI18n: 'i18n.config.ts'
  },
  /**
   * CSP 使用请求 nonce 授权脚本；媒体存储来源由服务端插件补充。
   */
  security: {
    nonce: true,
    headers: {
      crossOriginEmbedderPolicy: false,
      contentSecurityPolicy: {
        'default-src': ['\'self\''],
        // wasm-unsafe-eval 仅供看板娘 Live2D Cubism Core 5 编译 WebAssembly 模块，不开放通用 unsafe-eval
        'script-src': ['\'self\'', '\'strict-dynamic\'', '\'nonce-{{nonce}}\'', '\'wasm-unsafe-eval\''],
        'script-src-attr': ['\'none\''],
        'worker-src': ['\'self\'', 'blob:'],
        'style-src': ['\'self\'', '\'unsafe-inline\''],
        'img-src': ['\'self\'', 'data:', 'blob:', 'https:'],
        'font-src': ['\'self\'', 'data:'],
        // 外部存储来源与运行时覆盖的实时通道来源由 server/plugins/storageOrigins.ts 动态并入
        'connect-src': ['\'self\'', 'blob:', initialCspWsHttpOrigin, initialCspWsSocketOrigin],
        'media-src': ['\'self\'', 'blob:', 'https:'],
        'object-src': ['\'none\''],
        'frame-ancestors': ['\'none\''],
        'base-uri': ['\'self\''],
        'form-action': ['\'self\''],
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
  }
})
