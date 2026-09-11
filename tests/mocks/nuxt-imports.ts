import { reactive, ref } from 'vue'
import { vi } from 'vitest'
import enUS from '../../app/i18n/locales/en-US'
import zhCN from '../../app/i18n/locales/zh-CN'
import type { LocaleCode, ThemeMode } from '../../app/types/layout'

const locale = ref<LocaleCode>('zh-CN')
const colorPreference = ref<ThemeMode>('light')
const routeState = reactive<{ params: Record<string, string | string[]>; path: string; query: Record<string, string | string[]> }>({
  params: {},
  path: '/',
  query: {}
})
const routerState = {
  push: vi.fn(async (_target: unknown) => undefined as unknown),
  replace: vi.fn(async (_target: unknown) => undefined as unknown)
}

const messages = {
  'zh-CN': zhCN,
  'en-US': enUS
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
    setLocale(value: LocaleCode) {
      locale.value = value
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

/** Nuxt navigateTo 桩：只记录调用，用例通过 navigateTo.mock.calls 断言跳转目标。 */
export const navigateTo = vi.fn(async (_to: unknown, _options?: { replace?: boolean }) => undefined as unknown)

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

const nuxtApp = {
  $i18n: useI18n(),
  payload: nuxtAppPayload,
  static: nuxtAppStatic,
  isHydrating: false,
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
    set: value => { created.value = value as T }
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

export function createError(input: { statusCode: number; statusMessage?: string; message?: string }) {
  return Object.assign(new Error(input.message ?? input.statusMessage ?? `Error ${input.statusCode}`), input)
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
  key: string | { value: string },
  fetcher: (nuxtApp: ReturnType<typeof useNuxtApp>, context: { signal: AbortSignal }) => Promise<T>,
  options: AsyncDataOptions<T> = {}
) {
  const resolvedKey = typeof key === 'string' ? key : key.value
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

export function useSeoMeta(_input?: unknown): void {
  // intentionally no-op
}

/**
 * Nuxt definePageMeta 测试桩：实际运行时是个 compile-time 宏被 Nuxt 编译期消除，
 * 测试里直接挂载 SFC 时该调用还在 setup 顶层执行，给个 noop 避免 ReferenceError。
 */
export function definePageMeta(_meta?: unknown): void {
  // intentionally no-op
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

export function setMockRoute(next: Partial<{ params: Record<string, string | string[]>; path: string; query: Record<string, string | string[]> }>) {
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
  resetToastMocks()
  // 清 useAsyncData 的快照表与 payload / static：每个测试从冷启动开始，
  // 不带上一个用例残留的 SWR 缓存。与 stateStore 不同——SWR 数据是按 key 独立的请求结果，
  // 每次 mount 的组件都是新的，重新调 useAsyncData 会拿到全新的 dataRef，无 dangling ref 风险。
  asyncDataStore.clear()
  nuxtAppPayload.data = {}
  nuxtAppStatic.data = {}
  const feedState = stateStore.get('content-feed-registry')
  if (feedState) feedState.value = { entries: {} }
  for (const key of Reflect.ownKeys(nuxtApp)) {
    if (typeof key === 'symbol') delete (nuxtApp as unknown as Record<PropertyKey, unknown>)[key]
  }
  // 不清 stateStore：多数全局 composable 测试依赖 ref 引用持续有效；Feed 测试通过
  // __resetContentFeedStore 清自己的 registry。payload.state 保持 getter 与这些 ref 同步。
}
