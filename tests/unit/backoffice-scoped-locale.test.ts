import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { resetNuxtImportMocks, setMockRoute, useNuxtApp } from '#imports'
import {
  loadScopedLocale,
  normalizeScopedLocale,
  resolveScopedLocaleForPath,
  type ScopedLocaleNuxtApp
} from '../../app/i18n/loadScopedLocale'
import backofficeMiddleware from '../../app/middleware/backoffice'
import merchantMiddleware from '../../app/middleware/merchant'
import backofficeLocalePlugin from '../../app/plugins/backofficeLocale'
import { useAuthDialog } from '../../app/composables/auth/useAuthDialog'
import { useMerchantWorkspace } from '../../app/composables/commerce/useMerchantWorkspace'
import type { LocaleCode } from '../../app/types/layout'

const authState = vi.hoisted(() => ({
  isAuthenticated: false,
  isBackoffice: false,
  sessionKey: 'A'
}))

vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => ({
    isAuthenticated: ref(authState.isAuthenticated),
    isBackoffice: ref(authState.isBackoffice),
    sessionKey: ref(authState.sessionKey)
  })
}))

const workspaceApi = vi.hoisted(() => ({
  fetchMyShop: vi.fn<() => Promise<unknown>>()
}))

vi.mock('../../app/features/commerce/api/merchantWorkspace', () => workspaceApi)

function createMockI18n(initialLocale: LocaleCode = 'zh-CN') {
  const locale = ref<LocaleCode>(initialLocale)
  const store: Record<LocaleCode, Record<string, unknown>> = {
    'zh-CN': {},
    'en-US': {}
  }
  const mergeLocaleMessage = vi.fn((code: LocaleCode, message: Record<string, unknown>) => {
    store[code] = { ...store[code], ...message }
  })
  return {
    i18n: { locale, mergeLocaleMessage },
    store,
    mergeLocaleMessage
  }
}

describe('loadScopedLocale', () => {
  it('normalizes locale codes and resolves backoffice scopes from paths', () => {
    expect(normalizeScopedLocale('zh-CN')).toBe('zh-CN')
    expect(normalizeScopedLocale('en-US')).toBe('en-US')
    expect(normalizeScopedLocale('en')).toBe('en-US')
    expect(normalizeScopedLocale(undefined)).toBe('zh-CN')

    expect(resolveScopedLocaleForPath('/admin')).toBe('admin')
    expect(resolveScopedLocaleForPath('/admin/users')).toBe('admin')
    expect(resolveScopedLocaleForPath('/merchant')).toBe('merchant')
    expect(resolveScopedLocaleForPath('/merchant/orders')).toBe('merchant')
    expect(resolveScopedLocaleForPath('/')).toBeNull()
    expect(resolveScopedLocaleForPath('/account/merchant')).toBeNull()
    expect(resolveScopedLocaleForPath('/admin-docs')).toBeNull()
  })

  it('dynamically loads and merges admin and merchant chunks with per-(locale, scope) memoization', async () => {
    const { i18n, store, mergeLocaleMessage } = createMockI18n('zh-CN')
    const nuxtApp: ScopedLocaleNuxtApp = { $i18n: i18n }

    await loadScopedLocale(nuxtApp, 'admin')
    expect(mergeLocaleMessage).toHaveBeenCalledTimes(1)
    expect(mergeLocaleMessage).toHaveBeenCalledWith('zh-CN', expect.objectContaining({ admin: expect.any(Object) }))
    expect((store['zh-CN'].admin as { brand?: string })?.brand).toBe('管理中心')

    // Calling again for the same (locale, scope) on the same $i18n instance is a no-op
    await loadScopedLocale(nuxtApp, 'admin')
    expect(mergeLocaleMessage).toHaveBeenCalledTimes(1)

    // Switching locale loads the en-US admin chunk
    i18n.locale.value = 'en-US'
    await loadScopedLocale(nuxtApp, 'admin')
    expect(mergeLocaleMessage).toHaveBeenCalledTimes(2)
    expect((store['en-US'].admin as { brand?: string })?.brand).toBe('Admin Center')

    // Merchant scope loads independently
    await loadScopedLocale(nuxtApp, 'merchant', 'zh-CN')
    expect(mergeLocaleMessage).toHaveBeenCalledTimes(3)
    expect((store['zh-CN'].merchant as { brand?: string })?.brand).toBe('商户中心')
  })

  it('isolates merge tracking across distinct $i18n instances for SSR requests', async () => {
    const first = createMockI18n('zh-CN')
    const second = createMockI18n('zh-CN')

    await loadScopedLocale({ $i18n: first.i18n }, 'admin')
    await loadScopedLocale({ $i18n: second.i18n }, 'admin')

    expect(first.mergeLocaleMessage).toHaveBeenCalledTimes(1)
    expect(second.mergeLocaleMessage).toHaveBeenCalledTimes(1)
    expect((second.store['zh-CN'].admin as { brand?: string })?.brand).toBe('管理中心')
  })

  it('returns cleanly when $i18n is unavailable', async () => {
    await expect(loadScopedLocale(undefined, 'admin')).resolves.toBeUndefined()
    await expect(loadScopedLocale({}, 'merchant')).resolves.toBeUndefined()
  })
})

describe('backoffice and merchant middleware scoped locale loading', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useAuthDialog().closeAuthDialog()
    useMerchantWorkspace().reset()
    workspaceApi.fetchMyShop.mockReset()
    authState.isAuthenticated = false
    authState.isBackoffice = false
  })

  it('loads admin locale only when backoffice access is granted', async () => {
    const nuxtApp = useNuxtApp()
    const originalI18n = nuxtApp.$i18n
    const fresh = createMockI18n('en-US')
    ;(nuxtApp as unknown as ScopedLocaleNuxtApp).$i18n = fresh.i18n

    try {
      const to = { path: '/admin/users', fullPath: '/admin/users' } as Parameters<typeof backofficeMiddleware>[0]
      const from = { path: '/', fullPath: '/' } as Parameters<typeof backofficeMiddleware>[1]

      // Unauthenticated guest -> does not load admin locale
      await backofficeMiddleware(to, from)
      expect(fresh.mergeLocaleMessage).not.toHaveBeenCalled()

      // Ordinary user -> does not load admin locale
      authState.isAuthenticated = true
      await backofficeMiddleware(to, from)
      expect(fresh.mergeLocaleMessage).not.toHaveBeenCalled()

      // Backoffice user -> loads admin locale for active locale
      authState.isBackoffice = true
      await backofficeMiddleware(to, from)
      expect(fresh.mergeLocaleMessage).toHaveBeenCalledTimes(1)
      expect((fresh.store['en-US'].admin as { brand?: string })?.brand).toBe('Admin Center')
    } finally {
      ;(nuxtApp as unknown as { $i18n: typeof originalI18n }).$i18n = originalI18n
    }
  })

  it('loads merchant locale when entering merchant routes and skips it for non-merchants', async () => {
    const nuxtApp = useNuxtApp()
    const originalI18n = nuxtApp.$i18n
    const fresh = createMockI18n('zh-CN')
    ;(nuxtApp as unknown as ScopedLocaleNuxtApp).$i18n = fresh.i18n

    try {
      const to = { path: '/merchant/orders', fullPath: '/merchant/orders' } as Parameters<typeof merchantMiddleware>[0]
      const from = { path: '/', fullPath: '/' } as Parameters<typeof merchantMiddleware>[1]

      // Non-merchant redirected to /account/merchant -> does not load merchant locale
      authState.isAuthenticated = true
      workspaceApi.fetchMyShop.mockResolvedValueOnce(null)
      await merchantMiddleware(to, from)
      expect(fresh.mergeLocaleMessage).not.toHaveBeenCalled()

      // Active merchant -> loads merchant locale
      useMerchantWorkspace().reset()
      workspaceApi.fetchMyShop.mockResolvedValueOnce({
        merchantId: '11',
        displayName: 'Test Shop',
        summary: null,
        logoUrl: null,
        avatarUrl: null,
        status: 'ACTIVE',
        tierCode: 'STANDARD',
        active: true,
        canFulfilOrders: true
      })
      await merchantMiddleware(to, from)
      expect(fresh.mergeLocaleMessage).toHaveBeenCalledTimes(1)
      expect((fresh.store['zh-CN'].merchant as { brand?: string })?.brand).toBe('商户中心')
    } finally {
      ;(nuxtApp as unknown as { $i18n: typeof originalI18n }).$i18n = originalI18n
    }
  })
})

describe('backofficeLocale plugin', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('loads scoped locale on live locale switches for admin and merchant routes, and ignores public routes', async () => {
    const fresh = createMockI18n('zh-CN')
    const hooks = new Map<string, (...args: unknown[]) => unknown>()
    const mockNuxtApp = {
      $i18n: fresh.i18n,
      hook: vi.fn((name: string, cb: (...args: unknown[]) => unknown) => {
        hooks.set(name, cb)
        return () => hooks.delete(name)
      })
    }

    setMockRoute({ path: '/' })
    const setup = (backofficeLocalePlugin as unknown as { setup: (app: unknown) => void }).setup
    setup(mockNuxtApp)

    // Public route: live switch does not load admin or merchant locales
    fresh.i18n.locale.value = 'en-US'
    await nextTick()
    await vi.dynamicImportSettled()
    expect(fresh.mergeLocaleMessage).not.toHaveBeenCalled()

    // Admin route: i18n:beforeLocaleSwitch loads admin locale before switch completes
    setMockRoute({ path: '/admin/dashboard' })
    const beforeSwitch = hooks.get('i18n:beforeLocaleSwitch')
    expect(beforeSwitch).toBeTypeOf('function')
    await beforeSwitch?.({ oldLocale: 'en-US', newLocale: 'zh-CN', initialSetup: false })
    expect(fresh.mergeLocaleMessage).toHaveBeenCalledTimes(1)
    expect((fresh.store['zh-CN'].admin as { brand?: string })?.brand).toBe('管理中心')

    // Merchant route: reactive locale.value change loads merchant locale
    setMockRoute({ path: '/merchant/orders' })
    fresh.i18n.locale.value = 'zh-CN'
    await nextTick()
    await vi.dynamicImportSettled()
    expect(fresh.mergeLocaleMessage).toHaveBeenCalledTimes(2)
    expect((fresh.store['zh-CN'].merchant as { brand?: string })?.brand).toBe('商户中心')
  })
})
