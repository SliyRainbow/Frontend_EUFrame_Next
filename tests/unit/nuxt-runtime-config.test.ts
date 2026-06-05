describe('nuxt runtime configuration', () => {
  it('uses offline-friendly Nuxt UI fonts and resolves the root i18n config file', async () => {
    vi.stubGlobal('defineNuxtConfig', (config: unknown) => config)

    const { default: config } = await import('../../nuxt.config')
    const nuxtConfig = config as {
      ui?: {
        fonts?: boolean
      }
      i18n?: {
        restructureDir?: string
        vueI18n?: string
      }
    }

    expect(nuxtConfig.ui?.fonts).toBe(false)
    expect(nuxtConfig.i18n?.restructureDir).toBe('.')
    expect(nuxtConfig.i18n?.vueI18n).toBe('i18n.config.ts')
  })

  it('enables a global page transition with out-in mode for route switching', async () => {
    vi.stubGlobal('defineNuxtConfig', (config: unknown) => config)

    const { default: config } = await import('../../nuxt.config')
    const nuxtConfig = config as {
      app?: {
        pageTransition?: { name?: string; mode?: string }
      }
    }

    expect(nuxtConfig.app?.pageTransition?.name).toBe('page')
    expect(nuxtConfig.app?.pageTransition?.mode).toBe('out-in')
  })

  it('keeps apiBase empty so requests stay same-origin (proxied via nitro routeRules)', async () => {
    vi.stubGlobal('defineNuxtConfig', (config: unknown) => config)

    const { default: config } = await import('../../nuxt.config')
    const nuxtConfig = config as {
      runtimeConfig?: {
        public?: {
          apiBase?: string
        }
      }
      routeRules?: Record<string, { proxy?: string }>
    }

    // 浏览器侧请求 /api/** 都打到同源，由 nitro routeRules 代理到后端。
    // 这是为了让 HttpOnly cookie 跨刷新保留——真正的后端地址写在 routeRules。
    expect(nuxtConfig.runtimeConfig?.public?.apiBase).toBe('')
    // routeRules 是按业务前缀的白名单（不能用 /api/** 一刀切，
    // 否则 @nuxt/ui 的 /api/_nuxt_icon 会被误送到后端 → 500）。
    expect(nuxtConfig.routeRules?.['/api/auth/**']?.proxy).toMatch(/localhost:8080.*\/api\/auth/)
    expect(nuxtConfig.routeRules?.['/api/users/**']?.proxy).toMatch(/localhost:8080.*\/api\/users/)
    // 反例：/api/** 不应当存在（一刀切的代理被有意去掉了）
    expect(nuxtConfig.routeRules?.['/api/**']).toBeUndefined()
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
