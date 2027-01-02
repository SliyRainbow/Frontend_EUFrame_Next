describe('nuxt runtime configuration', () => {
  it('resolves the root i18n config file and lazy-loads locale files after the Nuxt UI migration', async () => {
    vi.stubGlobal('defineNuxtConfig', (config: unknown) => config)

    const { default: config } = await import('../../nuxt.config')
    const { readFile } = await import('node:fs/promises')
    const { resolve } = await import('node:path')
    const i18nConfigSource = await readFile(resolve(process.cwd(), 'i18n.config.ts'), 'utf8')
    const nuxtConfig = config as unknown as {
      i18n?: {
        restructureDir?: string
        langDir?: string
        locales?: Array<{ code?: string, file?: string }>
        vueI18n?: string
      }
    }

    expect(nuxtConfig).not.toHaveProperty('ui')
    expect(nuxtConfig.i18n?.restructureDir).toBe('.')
    expect(nuxtConfig.i18n?.langDir).toBe('app/i18n/locales')
    expect(nuxtConfig.i18n?.locales).toEqual([
      expect.objectContaining({ code: 'zh-CN', file: 'zh-CN.ts' }),
      expect.objectContaining({ code: 'en-US', file: 'en-US.ts' })
    ])
    expect(nuxtConfig.i18n?.vueI18n).toBe('i18n.config.ts')
    expect(i18nConfigSource).not.toContain('app/i18n/locales')
    expect(i18nConfigSource).not.toMatch(/\bmessages\s*:/)
  })

  it('coordinates page and layout transitions without stacking full-height shells', async () => {
    vi.stubGlobal('defineNuxtConfig', (config: unknown) => config)
    const { default: config } = await import('../../nuxt.config')
    const nuxtConfig = config as unknown as {
      app?: { layoutTransition?: { name?: string, mode?: string } }
    }
    const { readFile } = await import('node:fs/promises')
    const { resolve } = await import('node:path')
    const source = await readFile(resolve(process.cwd(), 'app/app.vue'), 'utf8')
    const css = await readFile(resolve(process.cwd(), 'app/assets/css/main.css'), 'utf8')

    expect(nuxtConfig.app?.layoutTransition).toEqual({ name: 'layout', mode: 'out-in' })
    expect(source).toContain('setupCrossLayoutViewTransition(router, nuxtApp)')
    expect(source).toContain('isCrossLayoutNavigation(to, from)')
    expect(source).toContain('crossingLayout.value ? false : sameLayoutPageTransition')
    expect(source).toContain('createSameLayoutPageTransition')
    expect(source).toContain('applyPendingLayoutScroll(scope ?? document, route.hash)')
    expect(source).toContain('<NuxtLoadingIndicator')
    expect(source).toContain('<NuxtPage :transition="pageTransition" />')
    expect(css).toContain('.layout-leave-active')
    expect(css).toMatch(/\.layout-leave-active \{\s*transition: none;/)
    expect(css).toMatch(/\.layout-enter-active[\s\S]*?var\(--ui-duration-standard\)/)
    expect(css).toContain('translateY(4px)')
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.layout-enter-active/)
  })

  it('does not block client hydration on root-level asynchronous settings loading', async () => {
    const { readFile } = await import('node:fs/promises')
    const { resolve } = await import('node:path')
    const source = await readFile(resolve(process.cwd(), 'app/app.vue'), 'utf8')

    expect(source).toContain('onServerPrefetch(() => siteSettings.ensureLoaded())')
    expect(source).not.toContain('await siteSettings.ensureLoaded()')
  })

  it('keeps apiBase empty for same-origin requests and avoids build-time baked proxy routeRules', async () => {
    vi.stubGlobal('defineNuxtConfig', (config: unknown) => config)

    const { default: config } = await import('../../nuxt.config')
    const nuxtConfig = config as unknown as {
      runtimeConfig?: {
        apiProxyTarget?: string
        public?: {
          apiBase?: string
          wsBase?: string
          siteUrl?: string
        }
      }
      security?: {
        headers?: {
          contentSecurityPolicy?: Record<string, string[]>
        }
      }
      routeRules?: Record<string, {
        proxy?: unknown
        redirect?: { to?: string, statusCode?: number }
        headers?: Record<string, string>
      }>
    }

    // 浏览器侧请求保持同源（HttpOnly Cookie 跨刷新保留），后端代理地址通过 runtimeConfig
    // 在运行期动态解析（server/middleware/apiProxy.ts），不写死在静态 routeRules 中。
    expect(nuxtConfig.runtimeConfig?.public?.apiBase).toBe('')
    expect(nuxtConfig.runtimeConfig?.public?.wsBase).toBe((process.env.NUXT_PUBLIC_WS_BASE?.trim() || '').replace(/\/+$/, ''))
    const expectedApiProxyTarget = (process.env.NUXT_API_PROXY_TARGET?.trim() || 'http://localhost:8080').replace(/\/$/, '')
    expect(nuxtConfig.runtimeConfig?.apiProxyTarget).toBe(expectedApiProxyTarget)
    expect(nuxtConfig.runtimeConfig?.public?.siteUrl).toBe(
      process.env.NUXT_PUBLIC_SITE_URL || (process.env.NODE_ENV === 'production' ? 'https://eqmemory.cn' : 'http://localhost:3000')
    )
    expect(nuxtConfig.runtimeConfig?.public).not.toHaveProperty('uploadOrigins')
    expect(nuxtConfig.security?.headers?.contentSecurityPolicy?.['connect-src']).not.toContain('https:')
    // 头像裁剪器需要读取本地选择的 blob: 对象 URL
    expect(nuxtConfig.security?.headers?.contentSecurityPolicy?.['connect-src']).toContain('blob:')

    const bakedProxies = Object.entries(nuxtConfig.routeRules ?? {}).filter(([, rule]) => rule && 'proxy' in rule && rule.proxy !== undefined)
    expect(bakedProxies).toEqual([])
    expect(nuxtConfig.routeRules?.['/account/shop/products']?.redirect).toEqual({ to: '/merchant/products', statusCode: 301 })
    expect(nuxtConfig.routeRules?.['/oauth/authorize']?.headers).toEqual({ 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' })
  })

  it('uses per-request CSP nonces instead of allowing arbitrary inline scripts', async () => {
    vi.stubGlobal('defineNuxtConfig', (config: unknown) => config)

    const { default: config } = await import('../../nuxt.config')
    const nuxtConfig = config as unknown as {
      modules?: string[]
      security?: {
        nonce?: boolean
        headers?: {
          contentSecurityPolicy?: Record<string, string[]>
          permissionsPolicy?: Record<string, string[]>
        }
      }
    }
    const scriptSources = nuxtConfig.security?.headers?.contentSecurityPolicy?.['script-src'] ?? []

    expect(nuxtConfig.modules).toContain('nuxt-security')
    expect(nuxtConfig.security?.nonce).toBe(true)
    expect(scriptSources).toContain('\'nonce-{{nonce}}\'')
    expect(scriptSources).toContain('\'wasm-unsafe-eval\'')
    expect(scriptSources).not.toContain('\'unsafe-eval\'')
    expect(scriptSources).not.toContain('\'unsafe-inline\'')
    expect(nuxtConfig.security?.headers?.permissionsPolicy?.fullscreen).toEqual(['self'])
  })

  it('persists selected locale across route changes using an i18n cookie', async () => {
    vi.stubGlobal('defineNuxtConfig', (config: unknown) => config)

    const { default: config } = await import('../../nuxt.config')
    const nuxtConfig = config as {
      i18n?: {
        strategy?: string
        detectBrowserLanguage?: {
          useCookie?: boolean
          cookieKey?: string
          redirectOn?: string
        }
      }
    }

    expect(nuxtConfig.i18n?.strategy).toBe('no_prefix')
    expect(nuxtConfig.i18n?.detectBrowserLanguage?.useCookie).toBe(true)
    expect(nuxtConfig.i18n?.detectBrowserLanguage?.cookieKey).toBe('euframe_locale')
    expect(nuxtConfig.i18n?.detectBrowserLanguage?.redirectOn).toBe('root')
  })

  it('asks browsers for HTTPS only when the site itself is served over HTTPS', async () => {
    vi.stubGlobal('defineNuxtConfig', (config: unknown) => config)
    const securityHeaders = async () => {
      vi.resetModules()
      const { default: config } = await import('../../nuxt.config')
      return (config as unknown as {
        security?: { headers?: { contentSecurityPolicy?: Record<string, unknown>, strictTransportSecurity?: unknown } }
      }).security?.headers
    }
    try {
      // HTTP 调试入口不能把站内请求升级到没有提供 TLS 的端口。
      vi.stubEnv('NUXT_PUBLIC_SITE_URL', 'http://localhost:3000')
      let headers = await securityHeaders()
      expect(headers?.contentSecurityPolicy?.['upgrade-insecure-requests']).toBe(false)
      expect(headers?.strictTransportSecurity).toBe(false)

      vi.stubEnv('NODE_ENV', 'production')
      vi.stubEnv('NUXT_API_PROXY_TARGET', 'http://127.0.0.1:8080')
      vi.stubEnv('NUXT_PUBLIC_WS_BASE', 'https://eqmemory.cn')
      vi.stubEnv('NUXT_PUBLIC_SITE_URL', 'https://eqmemory.cn')
      headers = await securityHeaders()
      expect(headers?.contentSecurityPolicy?.['upgrade-insecure-requests']).toBe(true)
      expect(headers?.strictTransportSecurity).toMatchObject({ maxAge: 31_536_000, includeSubdomains: true })

      // 生产包在本机用 http 预览：两样都不发
      vi.stubEnv('NUXT_PUBLIC_SITE_URL', 'http://127.0.0.1:3002')
      headers = await securityHeaders()
      expect(headers?.contentSecurityPolicy?.['upgrade-insecure-requests']).toBe(false)
      expect(headers?.strictTransportSecurity).toBe(false)
    } finally {
      vi.unstubAllEnvs()
      vi.resetModules()
    }
  })

  it('leaves storage origins to the backend instead of build-time variables', async () => {
    vi.stubGlobal('defineNuxtConfig', (config: unknown) => config)
    try {
      // 老的构建期变量不再起作用：媒体网关、对象存储的来源由 server/plugins/storage-origins.ts 运行时从后端读
      vi.stubEnv('NUXT_PUBLIC_MEDIA_ORIGINS', 'https://cdn.example.test')
      vi.stubEnv('NUXT_PUBLIC_UPLOAD_ORIGINS', 'https://upload.example.test')
      vi.resetModules()
      const { default: config } = await import('../../nuxt.config')
      const sources = (config as unknown as { security?: { headers?: { contentSecurityPolicy?: Record<string, string[]> } } })
        .security?.headers?.contentSecurityPolicy?.['connect-src']
      expect(sources).toEqual(['\'self\'', 'blob:', expect.stringMatching(/^https?:\/\//), expect.stringMatching(/^wss?:\/\//)])
    } finally {
      vi.unstubAllEnvs()
      vi.resetModules()
    }
  })
})
