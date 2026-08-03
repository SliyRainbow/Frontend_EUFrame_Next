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

  it('keeps SPA route feedback lightweight while preserving the scroll hook', async () => {
    const { readFile } = await import('node:fs/promises')
    const { resolve } = await import('node:path')
    const source = await readFile(resolve(process.cwd(), 'app/app.vue'), 'utf8')
    const css = await readFile(resolve(process.cwd(), 'app/assets/css/main.css'), 'utf8')

    expect(source).toContain("name: 'page'")
    expect(source).toContain("mode: 'out-in' as const")
    expect(source).toContain('onBeforeLeave: preparePageLeave')
    expect(source).toContain('onLeave: animatePageLeave')
    expect(source).toContain('onBeforeEnter: preparePageEnter')
    expect(source).toContain('onEnter: animatePageEnter')
    expect(source).toContain("ease: 'power2.inOut'")
    expect(source).toContain('y: -5')
    expect(source).toContain('y: 5')
    expect(source).toContain('<NuxtLoadingIndicator')
    expect(source).toContain('<NuxtPage :transition="pageTransition" />')
    expect(css).toContain('.page-enter-active')
    expect(css).toContain('.page-leave-active')
    expect(css).toContain('transition: none')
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
    const nuxtConfig = config as {
      runtimeConfig?: {
        public?: {
          apiBase?: string
          siteUrl?: string
        }
      }
      routeRules?: Record<string, { proxy?: string }>
    }

    // 浏览器侧请求 /api/** 都打到同源，由 nitro routeRules 代理到后端。
    // 这是为了让 HttpOnly cookie 跨刷新保留——真正的后端地址写在 routeRules。
    expect(nuxtConfig.runtimeConfig?.public?.apiBase).toBe('')
    expect(nuxtConfig.runtimeConfig?.public?.siteUrl).toBe(
      process.env.NUXT_PUBLIC_SITE_URL || (process.env.NODE_ENV === 'production' ? 'https://eqmemory.cn' : 'http://localhost:3000')
    )
    // routeRules 是按业务前缀的白名单（不能用 /api/** 一刀切，
    // 否则 @nuxt/ui 的 /api/_nuxt_icon 会被误送到后端 → 500）。
    const expectedApiProxyTarget = (process.env.NUXT_API_PROXY_TARGET?.trim() || 'http://localhost:8080').replace(/\/$/, '')
    expect(nuxtConfig.routeRules?.['/api/auth/**']?.proxy).toBe(`${expectedApiProxyTarget}/api/auth/**`)
    expect(nuxtConfig.routeRules?.['/api/users/**']?.proxy).toBe(`${expectedApiProxyTarget}/api/users/**`)
    // 反例：/api/** 不应当存在（一刀切的代理被有意去掉了）
    expect(nuxtConfig.routeRules?.['/api/**']).toBeUndefined()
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
})
