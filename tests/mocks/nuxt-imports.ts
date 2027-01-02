import { computed, reactive, ref } from 'vue'
import { vi } from 'vitest'
import enUS from '../../app/i18n/locales/en-US'
import enUSAdmin from '../../app/i18n/locales/en-US/admin'
import enUSMerchant from '../../app/i18n/locales/en-US/merchant'
import zhCN from '../../app/i18n/locales/zh-CN'
import zhCNAdmin from '../../app/i18n/locales/zh-CN/admin'
import zhCNMerchant from '../../app/i18n/locales/zh-CN/merchant'
import type { LocaleCode, ThemeMode } from '../../app/types/layout'

const locale = ref<LocaleCode>('zh-CN')
const colorPreference = ref<ThemeMode>('light')
const routeState = reactive<{
  params: Record<string, string | string[]>
  path: string
  query: Record<string, string | string[]>
  readonly fullPath: string
}>({
  params: {},
  path: '/',
  query: {},
  /** 与 vue-router 一样：路径加查询串 */
  get fullPath() {
    const search = new URLSearchParams()
    for (const [key, value] of Object.entries(this.query)) {
      for (const entry of Array.isArray(value) ? value : [value]) search.append(key, entry)
    }
    const query = search.toString()
    return query ? `${this.path}?${query}` : this.path
  }
})
const routerState = {
  push: vi.fn(async (_target: unknown) => undefined as unknown),
  replace: vi.fn(async (_target: unknown) => undefined as unknown),
  /** 与 useRoute() 同一份：读 router.currentRoute.value 的组件也拿得到 setMockRoute 设的路径 */
  currentRoute: computed(() => routeState)
}

const messages: Record<LocaleCode, Record<string, unknown>> = {
  'zh-CN': { ...zhCN, ...zhCNAdmin, ...zhCNMerchant },
  'en-US': { ...enUS, ...enUSAdmin, ...enUSMerchant }
}

function getMessage(source: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((current, segment) => {
    if (!current || typeof current !== 'object') {
      return undefined
    }

    return (current as Record<string, unknown>)[segment]
  }, source)
}

function interpolate(template: string, values: Record<string, unknown>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = values[key]
    return value === undefined || value === null ? `{${key}}` : String(value)
  })
}

export function useI18n() {
  return {
    locale,
    n(value: number) { return new Intl.NumberFormat(locale.value).format(value) },
    setLocale(value: LocaleCode) {
      locale.value = value
    },
    mergeLocaleMessage(code: LocaleCode, message: Record<string, unknown>) {
      messages[code] = { ...messages[code], ...message }
    },
    t(key: string, values?: Record<string, unknown>) {
      const message = getMessage(messages[locale.value], key)

      if (typeof message !== 'string') return key
      return values ? interpolate(message, values) : message
    },
    te(key: string) {
      const message = getMessage(messages[locale.value], key)

      return typeof message === 'string'
    },
    tm(key: string) {
      return getMessage(messages[locale.value], key)
    }
  }
}

export function useColorMode() {
  return {
    get preference() {
      return colorPreference.value
    },
    set preference(value: ThemeMode) {
      colorPreference.value = value
    },
    get value() {
      return colorPreference.value
    }
  }
}

export function useRuntimeConfig() {
  return {
    public: {
      apiBase: 'http://localhost:8080',
      siteUrl: 'https://euframe.example'
    }
  }
}

export function useRoute() {
  return routeState
}

export function useRouter() {
  return routerState
}

/**
 * vue-router onBeforeRouteLeave 桩：只记下注册的守卫，用例调用 routeLeaveGuards 里的守卫来模拟「离开当前页」。
 * 真实运行时守卫挂在当前路由记录上；测试里没有 RouterView，不收集就无从触发。
 */
export const routeLeaveGuards: Array<() => unknown> = []
export const routeUpdateGuards: Array<(to: typeof routeState, from: typeof routeState) => unknown> = []
export const onBeforeRouteLeave = vi.fn((guard: () => unknown) => { routeLeaveGuards.push(guard) })
export const onBeforeRouteUpdate = vi.fn((guard: (to: typeof routeState, from: typeof routeState) => unknown) => { routeUpdateGuards.push(guard) })

/** Nuxt navigateTo 桩：只记录调用，用例通过 navigateTo.mock.calls 断言跳转目标。 */
export const navigateTo = vi.fn(async (_to: unknown, _options?: { replace?: boolean }) => undefined as unknown)

/** Nuxt clearError 桩：记录错误页恢复与重定向调用。 */
export const clearError = vi.fn(async (_options?: { redirect?: string }) => undefined as unknown)

/** Nuxt preloadRouteComponents 桩：测试环境不实际拉取异步分包，仅记录预加载意图。 */
export const preloadRouteComponents = vi.fn(async (_to: unknown) => undefined as unknown)

/**
 * Nuxt useNuxtApp 桩件：仅提供 $i18n / runWithContext 这两个被业务代码消费的字段。
 * 真实运行时还有 hook / vueApp 等，但测试不依赖它们；按需补即可。
 *
 * payload / static：useAsyncData 的 getCachedData 会从这两处取已缓存数据。
 * 测试里默认空对象——没有跨用例缓存命中；用例需要时可通过 nuxtAppPayload.data[key] = xxx 注入。
 */
export const nuxtAppPayload = {
  data: {} as Record<string, unknown>,
  state: {} as Record<string, unknown>,
  serverRendered: true
}
export const nuxtAppStatic = {
  data: {} as Record<string, unknown>
}

let nuxtApp = {
  $i18n: useI18n(),
  payload: nuxtAppPayload,
  static: nuxtAppStatic,
  isHydrating: false,
  hook: vi.fn((_name: string, _cb: (...args: unknown[]) => unknown) => () => {}),
  runWithContext<T>(fn: () => T): T {
    return fn()
  }
}

export function useNuxtApp() {
  return nuxtApp
}

/**
 * Nuxt useState 桩件：模块级 ref 池，按 key 共享。
 * 测试里跟生产语义一致——同 key 多次调拿到同一个 ref，等价于 SSR 透传后 client 继承。
 * 用 resetNuxtImportMocks 清空避免用例间串台。
 */
const stateStore = new Map<string, ReturnType<typeof ref>>()

export function useState<T>(key: string, init?: () => T) {
  const existing = stateStore.get(key)
  if (existing) return existing as ReturnType<typeof ref<T>>
  const payloadKey = `$s${key}`
  const initial = payloadKey in nuxtAppPayload.state
    ? nuxtAppPayload.state[payloadKey] as T
    : init ? init() : (undefined as unknown as T)
  const created = ref<T>(initial)
  stateStore.set(key, created)
  Object.defineProperty(nuxtAppPayload.state, payloadKey, {
    configurable: true,
    enumerable: true,
    get: () => created.value,
    set: (value) => { created.value = value as T }
  })
  return created
}

export function useRequestHeaders<K extends string>(_keys?: K[]): Record<K, string> {
  // 测试默认无入站 cookie；用例里需要时可以临时 mock
  return {} as Record<K, string>
}

export function useRequestFetch() {
  return (globalThis as { $fetch?: typeof globalThis.$fetch }).$fetch
}

/**
 * h3 createError 桩件，契约对齐 h3 1.15：
 *   - 字符串直接构造错误；已经是 H3Error 的输入原样返回（重复包装幂等）
 *   - 其余输入保留 message/statusCode/statusMessage/data，并把原始错误挂到 cause
 *
 * 业务载荷（statusCode/data）必须能穿透，否则用例会掩盖真实的错误分支行为。
 */
export class MockH3Error extends Error {
  static __h3_error__ = true
  statusCode = 500
  statusMessage?: string
  data?: unknown
}

export type CreateErrorInput = string | (Partial<MockH3Error> & { message?: string, cause?: unknown })

export function createError(input: CreateErrorInput): MockH3Error {
  if (typeof input === 'string') return new MockH3Error(input)
  if ((input as { constructor?: { __h3_error__?: boolean } }).constructor?.__h3_error__ === true) {
    return input as MockH3Error
  }
  const error = new MockH3Error(input.message ?? input.statusMessage ?? '', { cause: input.cause ?? input })
  if (input.data) error.data = input.data
  if (input.statusCode) error.statusCode = input.statusCode
  if (input.statusMessage) error.statusMessage = input.statusMessage
  return error
}

/**
 * Nuxt useAsyncData 桩件：跨用例共享同 key 的 data ref，模拟 Nuxt 4 的 SWR 行为。
 *
 * 简化点：
 *   - 不模拟真实的 Suspense/SSR 同构；测试里同步就触发一次 fetcher
 *   - getCachedData 会收到真实的 initial / refresh:manual cause
 *   - fetcher 或缓存命中后同步写入 payload.data，与 Nuxt 4 运行时一致
 *   - 不串台：asyncDataStore 由 resetNuxtImportMocks 清空
 */
const asyncDataStore = new Map<string, ReturnType<typeof ref>>()

type AsyncDataRefreshCause = 'initial' | 'refresh:hook' | 'refresh:manual' | 'watch'

export interface AsyncDataOptions<T> {
  default?: () => T
  getCachedData?: (
    key: string,
    nuxtApp: ReturnType<typeof useNuxtApp>,
    context: { cause: AsyncDataRefreshCause }
  ) => T | undefined
  watch?: unknown[]
  lazy?: boolean
  immediate?: boolean
  dedupe?: 'cancel' | 'defer'
}

export interface AsyncDataExecuteOptions {
  cause?: AsyncDataRefreshCause
  dedupe?: 'cancel' | 'defer'
  signal?: AbortSignal
}

export function useAsyncData<T>(
  key: string | { value: string } | (() => string),
  fetcher: (nuxtApp: ReturnType<typeof useNuxtApp>, context: { signal: AbortSignal }) => Promise<T>,
  options: AsyncDataOptions<T> = {}
) {
  // Nuxt 4 的 key 可以是字符串、ref 或 getter；桩件只在调用时取一次，不跟随 key 变化
  const resolvedKey = typeof key === 'string' ? key : typeof key === 'function' ? key() : key.value
  let dataRef = asyncDataStore.get(resolvedKey) as ReturnType<typeof ref<T>> | undefined
  if (!dataRef) {
    const initial = options.default ? options.default() : (undefined as unknown as T)
    dataRef = ref<T>(initial) as ReturnType<typeof ref<T>>
    asyncDataStore.set(resolvedKey, dataRef)
  }

  const pending = ref(false)
  const error = ref<unknown>(undefined)
  let activePromise: Promise<void> | undefined
  let activeController: AbortController | undefined

  async function run(cause: AsyncDataRefreshCause, executeOptions: AsyncDataExecuteOptions = {}) {
    if (activePromise && (executeOptions.dedupe ?? options.dedupe) === 'defer') return activePromise
    if (activeController) activeController.abort()
    activeController = new AbortController()
    const signal = executeOptions.signal
      ? AbortSignal.any([activeController.signal, executeOptions.signal])
      : activeController.signal
    const cached = options.getCachedData?.(resolvedKey, useNuxtApp(), { cause })
    if (cached !== undefined) {
      ;(dataRef as ReturnType<typeof ref<T>>).value = cached
      nuxtAppPayload.data[resolvedKey] = cached
      return
    }
    pending.value = true
    error.value = undefined
    const promise = (async () => {
      try {
        const result = await fetcher(useNuxtApp(), { signal })
        if (signal.aborted) return
        ;(dataRef as ReturnType<typeof ref<T>>).value = result
        nuxtAppPayload.data[resolvedKey] = result
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) error.value = err
      } finally {
        if (activePromise === promise) {
          pending.value = false
          activePromise = undefined
          activeController = undefined
        }
      }
    })()
    activePromise = promise
    return promise
  }

  if (options.immediate !== false) void run('initial', { dedupe: options.dedupe })

  return {
    data: dataRef,
    pending,
    error,
    refresh: (executeOptions: AsyncDataExecuteOptions = {}) => run(executeOptions.cause ?? 'refresh:manual', executeOptions),
    execute: (executeOptions: AsyncDataExecuteOptions = {}) => run(executeOptions.cause ?? 'refresh:manual', executeOptions),
    clear: () => {
      activeController?.abort()
      activeController = undefined
      activePromise = undefined
      ;(dataRef as ReturnType<typeof ref<T>>).value = options.default ? options.default() : (undefined as unknown as T)
      pending.value = false
      error.value = undefined
      delete nuxtAppPayload.data[resolvedKey]
    }
  }
}

/**
 * Nuxt useHead 的测试桩：测试环境不需要真去操作 document.head，
 * 留个 noop 即可，避免 setup 阶段调用时报 undefined。
 */
export function useHead(_input?: unknown): void {
  // intentionally no-op
}

export const useSeoMeta = vi.fn((_input?: unknown): void => {
  // intentionally no-op
})

/**
 * Nuxt definePageMeta 测试桩：实际运行时是个 compile-time 宏被 Nuxt 编译期消除，
 * 测试里直接挂载 SFC 时该调用还在 setup 顶层执行，给个 noop 避免 ReferenceError。
 */
export function definePageMeta(_meta?: unknown): void {
  // intentionally no-op
}

/**
 * Nuxt defineNuxtRouteMiddleware 测试桩：运行时它只是个类型标记，原样返回处理函数。
 * 直接返回使用例可以把中间件当普通函数调，断言它把人送去了哪里。
 */
export function defineNuxtRouteMiddleware<T>(middleware: T): T {
  return middleware
}

/**
 * Nuxt defineNuxtPlugin 测试桩：原样返回插件定义对象或函数，便于单测检查 parallel 配置并调用 setup。
 */
export function defineNuxtPlugin<T>(plugin: T): T {
  return plugin
}

/**
 * @nuxt/ui useToast 桩：测试不渲染真实 toaster，记录每次 add 调用即可。
 * 用例可通过 `toastSpy` 校验"成功操作弹了什么 toast"。
 */
export interface ToastEntry {
  title?: string
  description?: string
  color?: string
  icon?: string
  [key: string]: unknown
}

export const toastEntries: ToastEntry[] = []
export const toastSpy = vi.fn((entry: ToastEntry) => {
  toastEntries.push(entry)
  return entry
})

export function useToast() {
  return {
    add: toastSpy,
    remove: vi.fn(),
    update: vi.fn(),
    clear: vi.fn(),
    toasts: []
  }
}

export function resetToastMocks() {
  toastEntries.length = 0
  toastSpy.mockClear()
}

/**
 * Nuxt useRequestURL 桩：返回一个稳定的 URL，让 useSeo 内部计算 canonical 不会炸。
 * 真实运行时该值由 SSR 请求 / 浏览器 location 提供；测试里需要覆盖时：
 *   ;(globalThis as { __mockRequestURL?: URL }).__mockRequestURL = new URL('https://test.local/x')
 */
export function useRequestURL(): URL {
  const override = (globalThis as { __mockRequestURL?: URL }).__mockRequestURL
  if (override) return override
  return new URL('http://localhost:3000/')
}

export function setMockRoute(next: Partial<{ params: Record<string, string | string[]>, path: string, query: Record<string, string | string[]> }>) {
  if (next.params) routeState.params = { ...next.params }
  if (next.path) routeState.path = next.path
  if (next.query) routeState.query = { ...next.query }
}

export function resetNuxtImportMocks() {
  locale.value = 'zh-CN'
  colorPreference.value = 'light'
  routeState.params = {}
  routeState.path = '/'
  routeState.query = {}
  routerState.push.mockReset()
  routerState.replace.mockReset()
  navigateTo.mockClear()
  clearError.mockClear()
  useSeoMeta.mockClear()
  preloadRouteComponents.mockClear()
  onBeforeRouteLeave.mockClear()
  onBeforeRouteUpdate.mockClear()
  routeLeaveGuards.length = 0
  routeUpdateGuards.length = 0
  resetToastMocks()
  // 清 useAsyncData 的快照表与 payload / static：每个测试从冷启动开始，
  // 不带上一个用例残留的 SWR 缓存。与 stateStore 不同——SWR 数据是按 key 独立的请求结果，
  // 每次 mount 的组件都是新的，重新调 useAsyncData 会拿到全新的 dataRef，无 dangling ref 风险。
  asyncDataStore.clear()
  nuxtAppPayload.data = {}
  nuxtAppStatic.data = {}
  const feedState = stateStore.get('content-feed-registry')
  if (feedState) feedState.value = { entries: {} }
  const lightboxState = stateStore.get('image-lightbox')
  if (lightboxState) lightboxState.value = { open: false, title: '', images: [], index: 0 }
  for (const key of Reflect.ownKeys(nuxtApp)) {
    if (typeof key === 'symbol') delete (nuxtApp as unknown as Record<PropertyKey, unknown>)[key]
  }
  // 保留已捕获的状态引用；需要全新应用状态的用例使用 resetNuxtAppMock。
}

/** 创建新的模拟应用身份与状态，隔离按 Nuxt 实例缓存的运行数据。 */
export function resetNuxtAppMock() {
  resetNuxtImportMocks()
  stateStore.clear()
  nuxtAppPayload.state = {}
  nuxtApp = { ...nuxtApp, isHydrating: false }
}
