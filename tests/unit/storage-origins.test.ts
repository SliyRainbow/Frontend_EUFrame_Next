import { createRequire } from 'node:module'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  STORAGE_ORIGINS_REFRESH_MS,
  STORAGE_ORIGINS_RETRY_MS,
  createBrowserPolicyPatcher,
  createStorageOrigins,
  exactStorageOrigins,
  runtimeRealtimeOrigins
} from '../../server/utils/storageOrigins'

const runtime = vi.hoisted(() => ({ config: {} as Record<string, unknown> }))

// nuxt-security 与 server/plugins 的插件都从这里取 defineNitroPlugin / useRuntimeConfig
vi.mock('nitropack/runtime', () => ({
  defineNitroPlugin: (plugin: unknown) => plugin,
  useRuntimeConfig: () => runtime.config,
  getRouteRules: () => ({})
}))

// 用 Nitro 自己的 hookable（5.x）：钩子排进微任务依次执行，所以 nuxt-security 启动时交出规则表那一刻，
// 后面的插件都已挂好钩子。6.x 遇到同步钩子当场执行，次序不同。
const nitroRequire = createRequire(createRequire(import.meta.url).resolve('nitropack/package.json'))
interface NitroHooks {
  hook: (name: string, handler: (...args: never[]) => unknown) => unknown
  callHook: (name: string, ...args: unknown[]) => Promise<unknown>
}
const { createHooks } = nitroRequire('hookable') as { createHooks: () => NitroHooks }

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

describe('exactStorageOrigins', () => {
  it('keeps exact https origins and plain http on this machine only', () => {
    expect(exactStorageOrigins([
      'https://file.eqmemory.cn',
      'https://acct.r2.cloudflarestorage.com',
      'https://file.eqmemory.cn',
      'http://localhost:9000',
      'http://127.0.0.1:9000',
      'http://[::1]:9000'
    ])).toEqual([
      'https://file.eqmemory.cn',
      'https://acct.r2.cloudflarestorage.com',
      'http://localhost:9000',
      'http://127.0.0.1:9000',
      'http://[::1]:9000'
    ])
  })

  it('drops anything that is not an exact origin, so nothing else gets into the header', () => {
    expect(exactStorageOrigins([
      'http://file.eqmemory.cn',
      'https://file.eqmemory.cn/',
      'https://file.eqmemory.cn/media',
      'https://File.eqmemory.cn',
      'https://*.eqmemory.cn',
      'https://evil.test;script-src',
      'https://evil.test script-src',
      'https://user@file.eqmemory.cn',
      'https://file.eqmemory.cn:443',
      '\'self\'',
      'blob:',
      42,
      null
    ])).toEqual([])
  })

  it('caps the list', () => {
    const many = Array.from({ length: 40 }, (_, index) => `https://s${index}.example.test`)
    expect(exactStorageOrigins(many)).toHaveLength(32)
  })
})

describe('runtimeRealtimeOrigins', () => {
  it('derives http(s) and ws(s) origins from runtime wsBase or public HTTPS siteUrl', () => {
    expect(runtimeRealtimeOrigins('https://ws.eqmemory.cn/realtime', 'https://eqmemory.cn'))
      .toEqual(['https://ws.eqmemory.cn', 'wss://ws.eqmemory.cn'])
    expect(runtimeRealtimeOrigins('', 'https://next.eqmemory.cn'))
      .toEqual(['https://next.eqmemory.cn', 'wss://next.eqmemory.cn'])
    expect(runtimeRealtimeOrigins('http://localhost:8080', 'http://localhost:3000'))
      .toEqual(['http://localhost:8080', 'ws://localhost:8080'])
    expect(runtimeRealtimeOrigins('', 'http://localhost:3000')).toEqual([])
    expect(runtimeRealtimeOrigins('http://ws.eqmemory.cn', 'https://eqmemory.cn')).toEqual([])
  })
})

describe('createStorageOrigins', () => {
  let clock = 0
  const now = () => clock

  beforeEach(() => {
    clock = 1_000
  })

  it('loads once, then refreshes only when due', async () => {
    const load = vi.fn(async () => ['https://file.eqmemory.cn'])
    const onUpdate = vi.fn()
    const origins = createStorageOrigins({ load, onUpdate, now })

    await Promise.all([origins.refresh(), origins.refresh()])
    expect(load).toHaveBeenCalledTimes(1)
    expect(onUpdate).toHaveBeenCalledWith(['https://file.eqmemory.cn'])
    expect(origins.current()).toEqual(['https://file.eqmemory.cn'])

    origins.refreshIfDue()
    expect(load).toHaveBeenCalledTimes(1)

    clock += STORAGE_ORIGINS_REFRESH_MS
    origins.refreshIfDue()
    await origins.refresh()
    expect(load).toHaveBeenCalledTimes(2)
    // 列表没变不再通知
    expect(onUpdate).toHaveBeenCalledTimes(1)
  })

  it('keeps the last list while the backend cannot answer, and asks again sooner', async () => {
    const load = vi.fn<() => Promise<unknown>>(async () => ['https://file.eqmemory.cn'])
    const onUpdate = vi.fn()
    const onError = vi.fn()
    const origins = createStorageOrigins({ load, onUpdate, onError, now })
    await origins.refresh()

    load.mockRejectedValue(new Error('connect ECONNREFUSED'))
    clock += STORAGE_ORIGINS_REFRESH_MS
    await origins.refresh()
    clock += STORAGE_ORIGINS_RETRY_MS
    await origins.refresh()
    // 答非所问也算没答上来
    load.mockResolvedValue({ origins: [] })
    clock += STORAGE_ORIGINS_RETRY_MS
    await origins.refresh()

    expect(origins.current()).toEqual(['https://file.eqmemory.cn'])
    expect(onUpdate).toHaveBeenCalledTimes(1)
    // 连续失败只报一次
    expect(onError).toHaveBeenCalledTimes(1)

    load.mockResolvedValue([])
    origins.refreshIfDue()
    expect(load).toHaveBeenCalledTimes(4)
    clock += STORAGE_ORIGINS_RETRY_MS
    origins.refreshIfDue()
    await origins.refresh()
    // 后台撤掉了所有外部存储：来源跟着撤掉
    expect(origins.current()).toEqual([])
    expect(onUpdate).toHaveBeenLastCalledWith([])
  })
})

describe('createBrowserPolicyPatcher', () => {
  it('replaces frozen rules instead of editing them, without piling sources up', () => {
    const configured = deepFreeze({
      headers: { contentSecurityPolicy: { 'default-src': ['\'self\''], 'connect-src': ['\'self\'', 'blob:'] } },
      nonce: true
    })
    const rules: Record<string, unknown> = { '/**': configured, '/plain': { headers: { xFrameOptions: 'DENY' } } }
    const patch = createBrowserPolicyPatcher()

    patch(rules, ['https://file.eqmemory.cn'])
    patch(rules, ['https://file.eqmemory.cn', 'https://acct.r2.cloudflarestorage.com'])

    expect(rules['/**']).toMatchObject({
      nonce: true,
      headers: {
        contentSecurityPolicy: {
          'default-src': ['\'self\''],
          'connect-src': ['\'self\'', 'blob:', 'https://file.eqmemory.cn', 'https://acct.r2.cloudflarestorage.com']
        }
      }
    })
    expect(configured.headers.contentSecurityPolicy['connect-src']).toEqual(['\'self\'', 'blob:'])
    expect(rules['/plain']).toEqual({ headers: { xFrameOptions: 'DENY' } })

    patch(rules, [])
    expect(rules['/**']).toMatchObject({ headers: { contentSecurityPolicy: { 'connect-src': ['\'self\'', 'blob:'] } } })
  })

  it('keeps payment destinations separate from storage and revokes a replaced gateway', () => {
    const rules = { '/**': { headers: { contentSecurityPolicy: {
      'connect-src': ['\'self\''], 'form-action': ['\'self\'']
    } } } }
    const patch = createBrowserPolicyPatcher()
    patch(rules, ['https://storage.example.test'], ['https://pay.example.test'])
    patch(rules, ['https://storage.example.test'], ['https://newpay.example.test'])
    expect(rules['/**'].headers.contentSecurityPolicy['form-action']).toEqual(['\'self\'', 'https://newpay.example.test'])
    expect(rules['/**'].headers.contentSecurityPolicy['connect-src']).toEqual(['\'self\'', 'https://storage.example.test'])
    patch(rules, [], [])
    expect(rules['/**'].headers.contentSecurityPolicy['form-action']).toEqual(['\'self\''])
  })

  it('leaves rules without connect-src alone, since those fall back to default-src', () => {
    const rules: Record<string, unknown> = { '/**': { headers: { contentSecurityPolicy: { 'default-src': ['\'self\''] } } } }
    createBrowserPolicyPatcher()(rules, ['https://file.eqmemory.cn'])
    expect(rules['/**']).toEqual({ headers: { contentSecurityPolicy: { 'default-src': ['\'self\''] } } })
  })
})

describe('storage origins plugin', () => {
  const storageOriginsPlugin = '../../server/plugins/storageOrigins'
  const backend = { origins: ['https://file.eqmemory.cn'] as unknown, paymentOrigins: ['https://pay.example.test'] }
  const fetchMock = vi.fn(async (_url: string, _options?: unknown) => ({ data: { origins: backend.origins, payments: { formOrigins: backend.paymentOrigins } } }))

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-13T08:00:00Z'))
    backend.origins = ['https://file.eqmemory.cn']
    backend.paymentOrigins = ['https://pay.example.test']
    fetchMock.mockClear()
    vi.stubGlobal('$fetch', fetchMock)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  async function startNitro() {
    vi.stubGlobal('defineNuxtConfig', (config: unknown) => config)
    const { default: nuxtConfig } = await import('../../nuxt.config')
    const security = (nuxtConfig as unknown as { security: { headers: Record<string, unknown>, nonce: boolean } }).security
    // 和 Nitro 一样：运行时配置深冻结
    runtime.config = deepFreeze({
      apiProxyTarget: 'http://backend.test',
      nitro: { routeRules: {} },
      security: { enabled: true, nonce: security.nonce, headers: security.headers }
    })

    const nitroApp = { hooks: createHooks() }
    type Plugin = { default: (app: typeof nitroApp) => unknown }
    // 和 Nitro 一样：模块的插件在前、server/plugins 扫到的在后，先全部载入，再一口气依次执行
    const plugins = await Promise.all([
      import('../../node_modules/nuxt-security/dist/runtime/nitro/plugins/00-routeRules.js'),
      import('../../node_modules/nuxt-security/dist/runtime/nitro/plugins/40-cspSsrNonce.js'),
      import('../../node_modules/nuxt-security/dist/runtime/nitro/plugins/50-updateCsp.js'),
      import('../../node_modules/nuxt-security/dist/runtime/nitro/plugins/70-securityHeaders.js'),
      // 按路径载入：插件的类型由服务端 tsconfig 检查（那里有 Nitro 与 nuxt-security 钩子的类型），不进测试的类型程序
      import(/* @vite-ignore */ storageOriginsPlugin)
    ]) as unknown as Plugin[]
    for (const plugin of plugins) plugin.default(nitroApp)
    return nitroApp
  }

  async function renderPage(nitroApp: Awaited<ReturnType<typeof startNitro>>) {
    const headers = new Map<string, string>()
    const event = {
      path: '/',
      context: {},
      node: {
        req: { headers: {} },
        res: {
          setHeader: (name: string, value: string) => headers.set(name.toLowerCase(), value),
          getHeader: (name: string) => headers.get(name.toLowerCase()),
          removeHeader: (name: string) => headers.delete(name.toLowerCase())
        }
      }
    }
    await nitroApp.hooks.callHook('request', event)
    await nitroApp.hooks.callHook('render:response', {}, { event })
    return headers.get('content-security-policy') ?? ''
  }

  it('puts the storage origins from the backend into the CSP header nuxt-security writes', async () => {
    const nitroApp = await startNitro()

    await vi.waitFor(async () => expect(await renderPage(nitroApp)).toContain('https://file.eqmemory.cn'))
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock).toHaveBeenCalledWith('http://backend.test/api/v1/system/storage/origins', { timeout: 5000 })
    const csp = await renderPage(nitroApp)
    expect(csp).toContain('form-action \'self\' https://pay.example.test;')
    expect(csp).not.toMatch(/form-action[^;]*[ *]https:[ ;]/)
    expect(csp).toMatch(/connect-src 'self' blob: \S+ \S+ https:\/\/file\.eqmemory\.cn;/)
    expect(csp).not.toMatch(/connect-src[^;]* https:[ ;]/)
    // 每个页面仍有自己的 nonce（Live2D Cubism WebAssembly 同时需要 'wasm-unsafe-eval'）
    expect(csp).toMatch(/script-src 'self' 'strict-dynamic' 'nonce-[^']+'(?: 'wasm-unsafe-eval')?;/)
  })

  it('picks up storage changed in the admin within a refresh interval', async () => {
    const nitroApp = await startNitro()
    await vi.waitFor(async () => expect(await renderPage(nitroApp)).toContain('https://file.eqmemory.cn'))
    backend.origins = ['https://acct.r2.cloudflarestorage.com']

    await renderPage(nitroApp)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    vi.setSystemTime(Date.now() + STORAGE_ORIGINS_REFRESH_MS)

    await vi.waitFor(async () => expect(await renderPage(nitroApp)).toContain('https://acct.r2.cloudflarestorage.com;'))
    expect(fetchMock).toHaveBeenCalledTimes(4)
    expect(await renderPage(nitroApp)).not.toContain('https://file.eqmemory.cn')
  })
})
