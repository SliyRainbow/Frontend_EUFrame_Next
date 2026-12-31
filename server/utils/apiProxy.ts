/**
 * Nitro 运行时 API 反向代理白名单与目标地址解析工具。
 *
 * 仅转发明确登记的后端业务路径，避免将 `/api/_nuxt_icon` 等 Nuxt 内部接口或
 * 后端未暴露的管理端点转发至上游。目标地址在运行时从 `runtimeConfig.apiProxyTarget`
 * 读取，确保同一份构建产物在不同部署拓扑（宿主机、容器、集群）间免重构迁移。
 */

/** 允许按前缀匹配的后端 API 入口（含精确匹配自身及全部子路径）。 */
export const API_PROXY_PREFIXES = ['/api/v1', '/api/oauth'] as const

/** 允许精确匹配的后端协议回调入口（仅匹配路径本身，不含子路径）。 */
export const API_PROXY_EXACT_PATHS = [
  '/oauth/qq/callback',
  '/api/commerce/payments/epay/notify'
] as const

/**
 * 代理请求默认参数：禁用服务端自动跟随重定向。
 *
 * 媒体内容端点通过 307 将浏览器引导至独立媒体网关，必须原样透传给客户端，
 * 由浏览器自行携带凭证访问，防止服务端代跟重定向导致凭证丢失。
 */
export const API_PROXY_FETCH_OPTIONS = { redirect: 'manual' } as const

const MAX_DECODE_PASSES = 8
const PERCENT_ESCAPE_RE = /%([\da-f]{2})/gi
const HAS_PERCENT_ESCAPE_RE = /%[\da-f]{2}/i
const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/

/** 命中代理白名单入口但路径存在越界遍历或非法字符时抛出。 */
export class InvalidApiProxyPathError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidApiProxyPathError'
  }
}

type MatchedRule
  = | { kind: 'exact', path: string }
    | { kind: 'prefix', prefix: string }

let cachedTargetInput: string | undefined
let cachedTargetNormalized: string | undefined
let cachedTargetOrigin: string | undefined

function parseApiProxyTarget(raw: unknown): { normalized: string, origin: string } {
  if (typeof raw !== 'string') {
    throw new Error('[apiProxy] runtimeConfig.apiProxyTarget must be a non-empty http(s) URL')
  }
  const trimmed = raw.trim()
  if (!trimmed) {
    throw new Error('[apiProxy] runtimeConfig.apiProxyTarget must be a non-empty http(s) URL')
  }
  if (trimmed === cachedTargetInput && cachedTargetNormalized && cachedTargetOrigin) {
    return { normalized: cachedTargetNormalized, origin: cachedTargetOrigin }
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error('[apiProxy] runtimeConfig.apiProxyTarget must be an absolute http(s) URL')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('[apiProxy] runtimeConfig.apiProxyTarget must use http or https protocol')
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error('[apiProxy] runtimeConfig.apiProxyTarget must not include credentials, query or hash')
  }

  const normalized = trimmed.replace(/\/+$/, '')
  cachedTargetInput = trimmed
  cachedTargetNormalized = normalized
  cachedTargetOrigin = parsed.origin
  return { normalized, origin: parsed.origin }
}

/**
 * 校验并标准化上游后端基地址（`http:` / `https:` 纯 origin 或无尾部斜杠基址）。
 *
 * 禁止携带鉴权信息、查询串与片段，避免拼接目标 URL 时产生凭证泄露或开放代理风险。
 */
export function normalizeApiProxyTarget(raw: unknown): string {
  return parseApiProxyTarget(raw).normalized
}

/**
 * 对请求路径执行多轮百分号解码、反斜杠归一与 `.`/`..` 段折叠。
 *
 * 与 Nitro 路由规则路径规范化策略一致：超过最大解码轮次直接判为非法，
 * 防止多重编码（如 `%252e%252e`）绕过前缀校验。
 */
function canonicalizePath(pathname: string): string | null {
  let current = pathname
  for (let pass = 0; HAS_PERCENT_ESCAPE_RE.test(current); pass++) {
    if (pass >= MAX_DECODE_PASSES) return null
    current = current.replace(
      PERCENT_ESCAPE_RE,
      (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16))
    )
  }
  if (CONTROL_CHAR_RE.test(current) || current.includes(';')) return null

  const segments: string[] = []
  for (const segment of current.replace(/\\/g, '/').split('/')) {
    if (segment === '' || segment === '.') continue
    if (segment === '..') {
      segments.pop()
      continue
    }
    segments.push(segment)
  }
  return `/${segments.join('/')}`
}

function whatwgCanonicalPath(pathname: string): string | null {
  try {
    return canonicalizePath(new URL(pathname, 'http://_').pathname)
  } catch {
    return null
  }
}

function matchRawRule(pathname: string): MatchedRule | null {
  for (const exact of API_PROXY_EXACT_PATHS) {
    if (pathname === exact) return { kind: 'exact', path: exact }
  }
  for (const prefix of API_PROXY_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return { kind: 'prefix', prefix }
    }
  }
  return null
}

function satisfiesRule(canonical: string, rule: MatchedRule): boolean {
  if (rule.kind === 'exact') return canonical === rule.path
  return canonical === rule.prefix || canonical.startsWith(`${rule.prefix}/`)
}

/** 判断给定路径是否属于白名单代理范围且不存在路径穿越。 */
export function isWhitelistedApiPath(pathname: string): boolean {
  const rule = matchRawRule(pathname)
  if (!rule) return false
  if (CONTROL_CHAR_RE.test(pathname) || pathname.includes('\\') || pathname.includes(';') || pathname.startsWith('//')) {
    return false
  }
  const direct = canonicalizePath(pathname)
  const whatwg = whatwgCanonicalPath(pathname)
  return direct !== null && whatwg !== null
    && satisfiesRule(direct, rule)
    && satisfiesRule(whatwg, rule)
}

/**
 * 按白名单解析本次请求的上游代理完整地址。
 *
 * - 未命中白名单：返回 `null`，交由 Nuxt 路由或内置处理器继续处理；
 * - 命中白名单但存在路径穿越或非法字符：抛出 {@link InvalidApiProxyPathError}；
 * - 合法命中：原样保留原始查询字符串，拼接至运行时上游基地址返回。
 */
export function resolveApiProxyTarget(requestPath: string, rawTarget: unknown): string | null {
  const hashIndex = requestPath.indexOf('#')
  const withoutHash = hashIndex >= 0 ? requestPath.slice(0, hashIndex) : requestPath
  const queryIndex = withoutHash.indexOf('?')
  const rawPathname = queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash
  const rawQuery = queryIndex >= 0 ? withoutHash.slice(queryIndex) : ''

  const rule = matchRawRule(rawPathname)
  if (!rule) return null

  if (CONTROL_CHAR_RE.test(rawPathname) || rawPathname.includes('\\') || rawPathname.includes(';') || rawPathname.startsWith('//')) {
    throw new InvalidApiProxyPathError('Malformed API proxy path')
  }

  if (!isWhitelistedApiPath(rawPathname)) {
    throw new InvalidApiProxyPathError('API proxy path escapes allowed prefix')
  }

  const { normalized: base, origin: expectedOrigin } = parseApiProxyTarget(rawTarget)
  const targetUrl = `${base}${rawPathname}${rawQuery}`
  const resolved = new URL(targetUrl)
  if (resolved.origin !== expectedOrigin) {
    throw new InvalidApiProxyPathError('API proxy target origin mismatch')
  }

  return targetUrl
}
