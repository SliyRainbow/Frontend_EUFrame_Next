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
      apiBase: 'http://localhost:8080'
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
 * Nuxt useNuxtApp 桩件：仅提供 $i18n / runWithContext 这两个被业务代码消费的字段。
 * 真实运行时还有 hook / vueApp 等，但测试不依赖它们；按需补即可。
 *
 * payload / static：useAsyncData 的 getCachedData 会从这两处取已缓存数据。
 * 测试里默认空对象——没有跨用例缓存命中；用例需要时可通过 nuxtAppPayload.data[key] = xxx 注入。
 */
export const nuxtAppPayload = {
  data: {} as Record<string, unknown>
}
export const nuxtAppStatic = {
  data: {} as Record<string, unknown>
}

export function useNuxtApp() {
  return {
    $i18n: useI18n(),
    payload: nuxtAppPayload,
    static: nuxtAppStatic,
    runWithContext<T>(fn: () => T): T {
      return fn()
    }
  }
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
  const created = ref<T>(init ? init() : (undefined as unknown as T))
  stateStore.set(key, created)
  return created
}

export function useRequestHeaders<K extends string>(_keys?: K[]): Record<K, string> {
  // 测试默认无入站 cookie；用例里需要时可以临时 mock
  return {} as Record<K, string>
}

/**
 * Nuxt useAsyncData 桩件：跨用例共享同 key 的 data ref，模拟 Nuxt 4 的 SWR 行为。
 *
 * 简化点：
 *   - 不模拟真实的 Suspense/SSR 同构；测试里同步就触发一次 fetcher
 *   - getCachedData 命中时跳过 fetcher，与生产语义一致
 *   - refresh() 会重新跑 fetcher 并替换 data；用于覆盖"主动刷新 / 切 tab"路径
 *   - 不串台：useCacheStore 由 resetNuxtImportMocks 清空
 */
const asyncDataStore = new Map<string, ReturnType<typeof ref>>()

export interface AsyncDataOptions<T> {
  default?: () => T
  getCachedData?: (key: string, nuxtApp: ReturnType<typeof useNuxtApp>) => T | undefined
  watch?: unknown[]
}

export function useAsyncData<T>(
  key: string,
  fetcher: () => Promise<T>,
  options: AsyncDataOptions<T> = {}
) {
  let dataRef = asyncDataStore.get(key) as ReturnType<typeof ref<T>> | undefined
  if (!dataRef) {
    const initial = options.default ? options.default() : (undefined as unknown as T)
    dataRef = ref<T>(initial) as ReturnType<typeof ref<T>>
    asyncDataStore.set(key, dataRef)
  }

  const pending = ref(false)
  const error = ref<unknown>(null)

  async function run() {
    const cached = options.getCachedData?.(key, useNuxtApp())
    if (cached !== undefined) {
      ;(dataRef as ReturnType<typeof ref<T>>).value = cached
      return
    }
    pending.value = true
    error.value = null
    try {
      const result = await fetcher()
      ;(dataRef as ReturnType<typeof ref<T>>).value = result
    } catch (err) {
      error.value = err
    } finally {
      pending.value = false
    }
  }

  // 初次同步触发；调用方 await 时拿到的是已 settle 的 ref。
  void run()

  return {
    data: dataRef,
    pending,
    error,
    refresh: run,
    execute: run
  }
}

/**
 * Nuxt useHead 的测试桩：测试环境不需要真去操作 document.head，
 * 留个 noop 即可，避免 setup 阶段调用时报 undefined。
 */
export function useHead(_input?: unknown): void {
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
  resetToastMocks()
  // 清 useAsyncData 的快照表与 payload / static：每个测试从冷启动开始，
  // 不带上一个用例残留的 SWR 缓存。与 stateStore 不同——SWR 数据是按 key 独立的请求结果，
  // 每次 mount 的组件都是新的，重新调 useAsyncData 会拿到全新的 dataRef，无 dangling ref 风险。
  asyncDataStore.clear()
  nuxtAppPayload.data = {}
  nuxtAppStatic.data = {}
  // 不清 stateStore：useState 在生产中跨路由切换共享，测试也保持一致；
  // 用例间需要重置具体值时由测试自己做（比如 setSession(null)）。
  // 清 stateStore 会让 ref 引用断掉，导致 setSession 设的是旧 ref / setup 拿到新 ref。
}
