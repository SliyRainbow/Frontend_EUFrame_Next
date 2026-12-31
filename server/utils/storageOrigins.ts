/**
 * 动态维护页面 CSP（`connect-src` 与 `form-action`）的运行时白名单来源解析与规则补丁工具。
 *
 * 播放器直连对象存储/媒体网关拉取字幕与歌词，创作者浏览器分片直传对象存储，实时通道连接可由运行时环境变量覆盖。
 * 存储来源与支付表单目标通过后端系统配置接口按周期拉取更新，无需修改前端构建产物。
 */

/** 存储与支付来源正常刷新周期（毫秒）。 */
export const STORAGE_ORIGINS_REFRESH_MS = 60_000
/** 上游拉取失败后的退避重试间隔（毫秒），失败期间保持上一次有效快照。 */
export const STORAGE_ORIGINS_RETRY_MS = 10_000
const MAX_ORIGINS = 32

/** 严格匹配无路径、无凭据、无分号与空白的小写主机名或 IPv6 字面量 Origin。 */
const EXACT_ORIGIN = /^https?:\/\/(?:[a-z0-9-]+(?:\.[a-z0-9-]+)*|\[[0-9a-f:.]+\])(?::\d{1,5})?$/
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/** 过滤并去重合法 Origin：仅允许 `https:` 或本地回环地址上的 `http:`。 */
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

/**
 * 从运行时 `public.wsBase`（未显式配置时回退至 `public.siteUrl`）推导 SockJS/WebSocket 的 `http(s)` 与 `ws(s)` 来源，
 * 确保预构建产物在容器启动期通过 `NUXT_PUBLIC_WS_BASE` 或 `NUXT_PUBLIC_SITE_URL` 切换域名时同步放行 CSP `connect-src`。
 */
export function runtimeRealtimeOrigins(wsBase: unknown, siteUrl: unknown): string[] {
  const configuredWs = typeof wsBase === 'string' ? wsBase.trim() : ''
  const configuredSite = typeof siteUrl === 'string' ? siteUrl.trim() : ''
  const candidate = configuredWs || configuredSite
  if (!candidate) return []

  let parsed: URL
  try {
    parsed = new URL(candidate)
  } catch {
    return []
  }
  if (parsed.username || parsed.password) return []
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return []
  if (parsed.protocol === 'http:' && !LOOPBACK_HOSTS.has(parsed.hostname)) return []
  // 未显式配置 wsBase 且 siteUrl 为本地前端回环端口时，实时通道实际指向本地后端默认端口，无需重复追加站点自身回环地址
  if (!configuredWs && LOOPBACK_HOSTS.has(parsed.hostname)) return []

  const httpOrigin = parsed.origin
  if (!EXACT_ORIGIN.test(httpOrigin)) return []
  const wsOrigin = httpOrigin.replace(/^http/, 'ws')
  return [httpOrigin, wsOrigin]
}

export interface StorageOriginsOptions {
  /** 拉取上游来源数组（对应接口响应 `data.origins` 或 `data.payments.formOrigins`）。 */
  load: () => Promise<unknown>
  /** 来源集合发生变化时的回调。 */
  onUpdate: (origins: readonly string[]) => void
  /** 连续失败周期内仅在首次进入失败态时触发的告警回调。 */
  onError?: (error: unknown) => void
  now?: () => number
}

/** 创建带过期后台刷新与故障快照保持能力的来源缓存器。 */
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
 * 将运行时来源安全合并至路由规则的 `connect-src` 与 `form-action`，并在来源撤除时自动回退至初始基线。
 *
 * Nitro 运行时配置处于冻结状态，每次更新均构造不可变新规则对象并以 `WeakMap` 记录初始基线，避免重复累加。
 */
export function createBrowserPolicyPatcher() {
  const configured = new WeakMap<object, { connect?: readonly string[], form?: readonly string[] }>()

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
