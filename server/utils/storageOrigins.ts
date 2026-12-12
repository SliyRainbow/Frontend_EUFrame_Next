/**
 * 页面内容安全策略 connect-src 里的存储来源，运行时从后端读，不靠构建期环境变量。
 *
 * 播放器用 fetch 读字幕、歌词，跟着站内内容地址的跳转去媒体网关或对象存储；作品分片由浏览器直传对象存储。
 * 这些来源由后台的存储位置决定（GET /api/v1/system/storage/origins），站长在后台换了网关或存储，
 * 前台不用改环境变量、不用重新构建。
 */

/** 后台改了存储位置，最迟这么久之后的新页面就带上 */
export const STORAGE_ORIGINS_REFRESH_MS = 60_000
/** 后端没答上来时隔这么久再问；期间沿用上次读到的来源 */
export const STORAGE_ORIGINS_RETRY_MS = 10_000
const MAX_ORIGINS = 32

/** 小写主机名或 IPv6 字面量，可带端口；来源要写进响应头，分号、空白、通配都进不来 */
const EXACT_ORIGIN = /^https?:\/\/(?:[a-z0-9-]+(?:\.[a-z0-9-]+)*|\[[0-9a-f:.]+\])(?::\d{1,5})?$/
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/** 只收确切来源：https，或本机回环地址上的 http（开发机上的 MinIO 之类）；带路径、通配的一律丢掉 */
export function exactStorageOrigins(candidates: readonly unknown[]): string[] {
  const origins = new Set<string>()
  for (const candidate of candidates) {
    if (typeof candidate !== 'string' || !EXACT_ORIGIN.test(candidate)) continue
    let url: URL
    try {
      url = new URL(candidate)
    } catch {
      continue
    }
    if (url.origin !== candidate) continue
    if (url.protocol !== 'https:' && !LOOPBACK_HOSTS.has(url.hostname)) continue
    origins.add(candidate)
    if (origins.size >= MAX_ORIGINS) break
  }
  return [...origins]
}

export interface StorageOriginsOptions {
  /** 向后端要来源列表（响应里的 data.origins） */
  load: () => Promise<unknown>
  /** 列表变了 */
  onUpdate: (origins: readonly string[]) => void
  /** 连续失败只报第一次 */
  onError?: (error: unknown) => void
  now?: () => number
}

/** 过期了在后台刷新，不挡请求；后端答不上来或答得不对就沿用上次的列表 */
export function createStorageOrigins(options: StorageOriginsOptions) {
  const now = options.now ?? Date.now
  let origins: readonly string[] = []
  let refreshDueAt = 0
  let pending: Promise<void> | null = null
  let failing = false

  async function load() {
    try {
      const answer = await options.load()
      if (!Array.isArray(answer)) throw new Error('后端返回的存储来源不是列表')
      const next = exactStorageOrigins(answer)
      failing = false
      refreshDueAt = now() + STORAGE_ORIGINS_REFRESH_MS
      if (next.length !== origins.length || next.some((origin, index) => origin !== origins[index])) {
        origins = next
        options.onUpdate(origins)
      }
    } catch (error) {
      refreshDueAt = now() + STORAGE_ORIGINS_RETRY_MS
      if (!failing) options.onError?.(error)
      failing = true
    } finally {
      pending = null
    }
  }

  function refresh(): Promise<void> {
    pending ??= load()
    return pending
  }

  return {
    current: () => origins,
    refresh,
    refreshIfDue() {
      if (now() >= refreshDueAt) void refresh()
    }
  }
}

type SecurityRule = {
  headers?: false | ({ contentSecurityPolicy?: unknown } & Record<string, unknown>)
} & Record<string, unknown>

/**
 * 将存储与支付来源分别并入 connect-src、form-action；更新时撤销已移除的来源。
 *
 * 规则表里的对象来自冻结的运行时配置，所以整条规则换成新对象，不在原处改；配置里原有的来源记在换上去的规则旁，
 * 反复刷新不会越堆越多，后台撤掉的来源也跟着撤掉。没写 connect-src 的规则不动（它回落到 default-src）。
 */
export function createBrowserPolicyPatcher() {
  const configured = new WeakMap<object, { connect?: readonly string[]; form?: readonly string[] }>()

  return function patch(routeRules: Record<string, unknown>, origins: readonly string[], paymentOrigins: readonly string[] = []) {
    for (const [route, value] of Object.entries(routeRules)) {
      if (!value || typeof value !== 'object') continue
      const rule = value as SecurityRule
      const headers = rule.headers
      if (!headers || typeof headers.contentSecurityPolicy !== 'object' || !headers.contentSecurityPolicy) continue
      const policy = headers.contentSecurityPolicy as Record<string, unknown>
      const base = configured.get(rule) ?? { connect: sourceList(policy['connect-src']), form: sourceList(policy['form-action']) }
      const nextPolicy = { ...policy }
      if (base.connect) nextPolicy['connect-src'] = [...new Set([...base.connect, ...origins])]
      if (base.form) nextPolicy['form-action'] = [...new Set([...base.form, ...paymentOrigins])]
      const next: SecurityRule = {
        ...rule,
        headers: { ...headers, contentSecurityPolicy: nextPolicy }
      }
      configured.set(next, base)
      routeRules[route] = next
    }
  }
}

function sourceList(value: unknown): readonly string[] | undefined {
  if (Array.isArray(value)) return value.filter((source): source is string => typeof source === 'string')
  if (typeof value === 'string') return value.split(/\s+/).filter(Boolean)
  return undefined
}
