describe('nuxt runtime configuration', () => {
  it('resolves the root i18n config file after the Nuxt UI migration', async () => {
    vi.stubGlobal('defineNuxtConfig', (config: unknown) => config)

    const { default: config } = await import('../../nuxt.config')
    const nuxtConfig = config as unknown as {
      i18n?: {
        restructureDir?: string
        vueI18n?: string
      }
    }

    expect(nuxtConfig).not.toHaveProperty('ui')
    expect(nuxtConfig.i18n?.restructureDir).toBe('.')
    expect(nuxtConfig.i18n?.vueI18n).toBe('i18n.config.ts')
  })

  it('coordinates page and layout transitions without stacking full-height shells', async () => {
    vi.stubGlobal('defineNuxtConfig', (config: unknown) => config)
    const { default: config } = await import('../../nuxt.config')
    const nuxtConfig = config as unknown as {
      app?: { layoutTransition?: { name?: string; mode?: string } }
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

  it('keeps apiBase empty so requests stay same-origin (proxied via nitro routeRules)', async () => {
    vi.stubGlobal('defineNuxtConfig', (config: unknown) => config)

    const { default: config } = await import('../../nuxt.config')
    const nuxtConfig = config as unknown as {
      runtimeConfig?: {
        public?: {
          apiBase?: string
          siteUrl?: string
        }
      }
      security?: {
        headers?: {
          contentSecurityPolicy?: Record<string, string[]>
        }
      }
      routeRules?: Record<string, { proxy?: { to?: string; fetchOptions?: { redirect?: string } } }>
    }

    // 浏览器侧请求 /api/** 都打到同源，由 nitro routeRules 代理到后端。
    // 这是为了让 HttpOnly cookie 跨刷新保留——真正的后端地址写在 routeRules。
    expect(nuxtConfig.runtimeConfig?.public?.apiBase).toBe('')
    expect(nuxtConfig.runtimeConfig?.public?.siteUrl).toBe(
      process.env.NUXT_PUBLIC_SITE_URL || (process.env.NODE_ENV === 'production' ? 'https://eqmemory.cn' : 'http://localhost:3000')
    )
    expect(nuxtConfig.runtimeConfig?.public).not.toHaveProperty('uploadOrigins')
    expect(nuxtConfig.security?.headers?.contentSecurityPolicy?.['connect-src']).not.toContain('https:')
    // 裁剪器要读回用户刚选的本地图片（blob:）；少了它头像裁剪框一片空白
    expect(nuxtConfig.security?.headers?.contentSecurityPolicy?.['connect-src']).toContain('blob:')
    // routeRules 是按业务前缀的白名单（不能用 /api/** 一刀切，
    // 否则 @nuxt/ui 的 /api/_nuxt_icon 会被误送到后端 → 500）。
    const expectedApiProxyTarget = (process.env.NUXT_API_PROXY_TARGET?.trim() || 'http://localhost:8080').replace(/\/$/, '')
    expect(nuxtConfig.routeRules?.['/api/auth/**']?.proxy?.to).toBe(`${expectedApiProxyTarget}/api/auth/**`)
    expect(nuxtConfig.routeRules?.['/api/users/**']?.proxy?.to).toBe(`${expectedApiProxyTarget}/api/users/**`)
    // 跳转交给浏览器：媒体内容端点的 307 要由浏览器带着 cookie 去媒体网关取，服务端不能替它跟过去
    expect(nuxtConfig.routeRules?.['/api/content/**']?.proxy?.fetchOptions).toEqual({ redirect: 'manual' })
    // 前缀本身也是接口时（GET /api/recommendations）要有精确规则：只靠 /** 会被转成带尾斜杠的路径，后端不认
    expect(nuxtConfig.routeRules?.['/api/recommendations']?.proxy?.to).toBe(`${expectedApiProxyTarget}/api/recommendations`)
    expect(nuxtConfig.routeRules?.['/api/view-history']?.proxy?.to).toBe(`${expectedApiProxyTarget}/api/view-history`)
    // 反例：/api/** 不应当存在（一刀切的代理被有意去掉了）
    expect(nuxtConfig.routeRules?.['/api/**']).toBeUndefined()
    // 媒体由浏览器直连网关，两种环境均不提供文件转发入口。
    expect(nuxtConfig.routeRules?.['/media/**']).toBeUndefined()
    expect(nuxtConfig.runtimeConfig).not.toHaveProperty('mediaGatewayProxyTarget')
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
    expect(scriptSources).toContain("'nonce-{{nonce}}'")
    expect(scriptSources).toContain("'wasm-unsafe-eval'")
    expect(scriptSources).not.toContain("'unsafe-eval'")
    expect(scriptSources).not.toContain("'unsafe-inline'")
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
      expect(sources).toEqual(["'self'", 'blob:', expect.stringMatching(/^https?:\/\//), expect.stringMatching(/^wss?:\/\//)])
    } finally {
      vi.unstubAllEnvs()
      vi.resetModules()
    }
  })
})
