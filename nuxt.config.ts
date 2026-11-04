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
      // 全局默认 SEO 头。具体页面用 useSeo({ title }) 覆盖；title 走 titleTemplate 拼接成
      // "页面标题 - EUFrame NEXT - 下一代小马同人收录与整理平台"。
      // SSR 阶段直接渲入 HTML，对 OG / Twitter / 搜索引擎都即时可见。
      //
      // 三段式格式：页面名 - 网站名 - 副标题
      //   - 页面名靠前：浏览器标签页和搜索结果第一眼能看到具体内容
      //   - 网站名在中：品牌强化
      //   - 副标题在尾：作为 SEO 关键词进搜索摘要（"小马同人"是核心检索词）
      // 这跟腾讯视频"首页 - 腾讯视频 - 中国领先的在线流媒体平台"是同款思路。
      //
      // 关键约束：页面级 useSeo **不要**注入 titleTemplate，否则 SPA 切换时会出现
      // 跨路由泄漏 bug（旧页面的 titleTemplate 还没销毁就作用在新页面上，导致新页面
      // <title> 丢后缀，刷新才恢复）。这条规则在 useSeo composable 里强制——它没暴露
      // titleTemplate 选项。
      //
      // 各页面覆盖建议的描述长度：70-90 个汉字（约 150-160 字符），第一句独立可读，
      // 因为 Google 摘要会在 ~155 字符处截断。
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
   * 关键设计：apiBase 默认是空串。
   *
   * 浏览器视角下，所有 /api/** 请求都打到当前源（localhost:3000 / euframe.com），
   * 由 nitro 反向代理到真实后端（见下方 routeRules）。这样：
   *   - 前后端同源，HttpOnly cookie 自然跨页面刷新保留
   *   - 不再触发跨站请求 → CORS 简化、SameSite=Lax 不会误伤
   *   - 生产部署时把 NUXT_API_PROXY_TARGET 改成内网后端地址即可
   *
   * SSR 阶段同样跑代理：plugins/auth-session.ts 里的 $fetch('/api/users/me')
   * 经由 nitro 转发，不需要再手写 baseURL。
   *
   * wsBase：WebSocket（STOMP-over-SockJS）专用绝对地址。
   * Nitro 的 routeRules.proxy 只是普通 HTTP 反向代理，**不处理 Upgrade 头**——
   * 浏览器发 ws:// 经过 nitro 时 Upgrade 字段被剥掉，后端收到普通 GET 然后报
   * "Handshake failed due to invalid Upgrade header: null"。所以 WS 必须直连后端。
   * WS 鉴权走短期 ticket（authToken Authorization 头），不依赖 cookie，跨域无碍。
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
        // 必须显式写：nuxt-security 默认开着它。站点走 http（本地开发、本机预览）时开着它，浏览器会把站内地址
        // 浏览器会把站内请求升级成 https；HTTP 调试入口没有 TLS 时会报 ERR_SSL_PROTOCOL_ERROR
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

    // 安全响应头：仅作用于非 /api 路由（HTML 页面、静态资源），
    // 因为 Nitro routeRules 是最长前缀匹配，/api/** 走代理规则不会落到这里。
    //
    // CSP 关键约束：
    //   - script-src 使用 nuxt-security 的逐请求 nonce，SSR hydration 内联脚本不依赖 unsafe-inline。
    //   - worker-src 'self' blob:：artplayer 弹幕插件用 Web Worker 渲染，Worker 从 blob: URL
    //     创建。不显式设 worker-src 会回退到 script-src，blob: 被拦掉导致弹幕加载失败。
    //   - connect-src 含 wsBase：WebSocket 直连后端不经 Nitro 代理，CSP 必须显式放行其 ws:// / wss:// origin。
    //   - connect-src 含存储来源：播放器用 fetch 读字幕、歌词文件（再转成 VTT / 逐行歌词），跟着内容地址跳到媒体网关
    //     或对象存储；作品分片由浏览器直传对象存储。img-src / media-src 管不到 fetch，不列出来字幕和歌词会被静默拦掉。
    //     来源随后台的存储位置变，运行时从后端读（server/plugins/storage-origins.ts），只列确切来源，不放行整个 https:。
    //   - connect-src 含 blob:：头像/横幅/店铺头像的裁剪器（vue-advanced-cropper）要读回用户刚选的本地图片
    //     （blob: 地址）来校正 EXIF 方向；不放行时裁剪框一片空白、「完成裁剪」没有产出。blob: 只能指向
    //     本页自己创建的对象，放行它不开任何跨站通道。
    //   - frame-ancestors 'none' + X-Frame-Options: DENY 双保险防点击劫持。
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
  /**
   * Vite dev server 的 allowedHosts：开发期通过 nginx 反代用域名访问（nextdev.eqmemory.cn）
   * 时，Host 头不是 localhost，Vite 5 默认会以"DNS rebinding 防护"为由拒绝并提示
   * "Blocked request. This host ... is not allowed"。
   *
   * 这里显式加白本地开发域名。生产环境跑的是 build 产物（Nitro 服务端），
   * 不会经过 Vite dev server，所以这条配置只在 nuxt dev 时生效，对 build 没副作用。
   *
   * 如果以后再加 dev 域名（比如 staging.eqmemory.cn 也连本地服务调试），追加进数组即可。
   */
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
    /**
     * 持久化方式：cookie（默认 localStorage）。
     *
     * 改成 cookie 的原因：localStorage 只有浏览器才能读，SSR 渲染时永远拿不到，
     * 导致服务端用配置里的 preference='system' 渲染初始 HTML；浏览器水合时
     * 偶发性时序问题（注入的 inline script 与 Vue hydration 抢跑）会让
     * useColorMode() 的初始 reactive state 仍然是 'system'，紧接着把
     * 这个 'system' 写回 localStorage，覆盖掉用户之前手动选的 'dark'——
     * 表现就是"多次刷新页面后，黑夜模式被重置成跟随系统"。
     *
     * cookie 在 SSR 阶段就能通过请求头读到，服务端用真实偏好渲染初始 HTML，
     * 客户端读到的也是同一个值，不再有"system 覆盖 dark"的时序窗口。
     *
     * storageKey 显式命名为项目专属，避免跟其它使用同款模块的子站冲突。
     */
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
