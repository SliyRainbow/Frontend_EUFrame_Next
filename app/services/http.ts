/**
 * 服务层共享 HTTP 助手。
 *
 * 设计目标：把 fetcher 注入、credentials 透传、ApiResult 解包统一到一处。
 *
 * 鉴权方式：HttpOnly cookie。所有跨域请求都开启 credentials: 'include'，
 * 浏览器自动把 euframe_token cookie 带到后端；前端代码完全读不到 token，
 * 这是抵御 XSS 的核心防线（localStorage 存 token 在 XSS 下一击即破）。
 *
 * 头部 Authorization 兼容：buildOptions 仍接受 token 参数——目前留给 WebSocket
 * （STOMP 子协议无法发 cookie，必须用 header）和将来可能的非浏览器调用。
 * 普通 REST 调用不应再传 token。
 */

export interface ApiResult<T> {
  code: number
  message?: string
  data: T
}

export interface FetchOptions {
  baseURL?: string
  method?: string
  body?: unknown
  headers?: Record<string, string>
  query?: Record<string, string | number | boolean | undefined>
  signal?: AbortSignal
  /** ofetch / $fetch 的 credentials 选项；'include' 让浏览器跨域时自动发 cookie */
  credentials?: 'omit' | 'same-origin' | 'include'
}

export type Fetcher = <T>(url: string, options?: FetchOptions) => Promise<ApiResult<T>>

export function getDefaultFetcher(): Fetcher {
  const fetcher = (globalThis as { $fetch?: Fetcher }).$fetch
  if (!fetcher) {
    throw new Error('Nuxt $fetch is not available')
  }
  return fetcher
}

/**
 * 标准化业务错误。携带 HTTP/业务 code + 原始响应，方便上层做精细处理。
 *
 * silent 标记：调用方在 catch 里 form 内联展示了错误后，可设置 err.silent = true
 * 阻止全局 http-errors 插件再弹一个重复的 toast。默认 false 让全局 toast 兜底。
 */
export class ApiError extends Error {
  readonly code: number
  readonly response: ApiResult<unknown> | null
  silent: boolean

  constructor(code: number, message: string, response: ApiResult<unknown> | null = null) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.response = response
    this.silent = false
  }
}

/**
 * 全局错误钩子。每次 unwrap 失败都会调用，由上层应用注册（auth plugin 注册 401 → logout）。
 * 不直接 import useAuthSession 避免 service ↔ composable 循环依赖。
 */
type ErrorHook = (error: ApiError) => void
const errorHooks: Set<ErrorHook> = new Set()

export function registerHttpErrorHook(hook: ErrorHook): () => void {
  errorHooks.add(hook)
  return () => errorHooks.delete(hook)
}

function notifyErrorHooks(error: ApiError) {
  for (const hook of errorHooks) {
    try { hook(error) } catch { /* hook 自身故障不要打断主流程 */ }
  }
}

/**
 * 可注册的会话刷新执行器（B6）。由客户端插件注入：收到 40101（access 过期）时，
 * unwrap 先尝试刷新并重放原请求一次；未注册（SSR / 测试）时 40101 按普通错误处理。
 * 注册函数与 errorHooks 同构，避免 http 层反向依赖 auth 服务。
 */
export type RequestReplayer = <T>(request: () => Promise<T>) => Promise<T>
let requestReplayer: RequestReplayer | null = null

export function registerRequestReplayer(replayer: RequestReplayer): () => void {
  requestReplayer = replayer
  return () => { requestReplayer = null }
}

/** 供 unwrap 内部判断：错误是否值得交给刷新执行器（40101 = access 过期可刷新）。 */
function isAccessExpired(error: ApiError): boolean {
  return error.code === 40101
}

/**
 * 解包 Result 信封。
 *
 * 传入请求工厂（`() => fetcher(...)`）时启用 40101 自动恢复（B6）：access 过期
 * 先单飞刷新再重放一次；传 promise（旧用法）不重放，调用方自行处理 40101。
 * 新代码一律传工厂。
 */
export async function unwrap<T>(
  request: Promise<ApiResult<T>> | (() => Promise<ApiResult<T>>),
  fallbackMessage: string
): Promise<T> {
  if (typeof request === 'function') {
    return unwrapWithReplay(request, fallbackMessage)
  }
  return unwrapOnce(request, fallbackMessage)
}

async function unwrapWithReplay<T>(
  request: () => Promise<ApiResult<T>>,
  fallbackMessage: string
): Promise<T> {
  let firstError: unknown
  try {
    // 第一次尝试对 40101 静默：若刷新后重放成功，这个错误不该触发全局 401 登出钩子。
    return await unwrapOnce(request(), fallbackMessage, { silent: true })
  } catch (reason) {
    firstError = reason
    if (!(reason instanceof ApiError) || !isAccessExpired(reason) || !requestReplayer) {
      // 非 40101 或无刷新能力（SSR/未注册）：第一次是静默的，这里补一次常规通知。
      if (reason instanceof ApiError) queueMicrotask(() => notifyErrorHooks(reason))
      throw reason
    }
  }
  try {
    // 单飞刷新 + 重放一次；重放结果就是本次调用的最终结果。
    return await requestReplayer(async () => unwrapOnce(request(), fallbackMessage))
  } catch (replayError) {
    // 重放仍失败（刷新被拒 / 再 40101 / 其他错误）：此刻才向全局钩子公开 40101。
    queueMicrotask(() => notifyErrorHooks(firstError as ApiError))
    throw replayError
  }
}

async function unwrapOnce<T>(
  promise: Promise<ApiResult<T>>,
  fallbackMessage: string,
  options: { silent?: boolean } = {}
): Promise<T> {
  let result: ApiResult<T>
  try {
    result = await promise
  } catch (err) {
    // $fetch 在非 2xx（4xx/5xx）与网络层失败（CORS / 离线）时会抛 FetchError；这里转成 ApiError 让上层统一处理。
    // 4xx/403 这类响应的 body 仍是标准 Result 信封（ofetch 把解析后的 body 挂在 err.data），
    // 业务码（如分级受限的 40331）在信封里而不在 HTTP 状态码上——必须优先取信封，
    // 否则上层只能看到笼统的 403，无法区分"无权限"与"分级受限"。
    const body = (err as { data?: ApiResult<unknown> | null })?.data
    const bodyCode = body && typeof body.code === 'number' ? body.code : undefined
    const message = (body && typeof body.message === 'string' && body.message)
      || (err instanceof Error ? err.message : fallbackMessage)
    const code = bodyCode
      ?? (err as { statusCode?: number; status?: number })?.statusCode
      ?? (err as { statusCode?: number; status?: number })?.status
      ?? 0
    const apiErr = new ApiError(code, message, body ?? null)
    // 微任务里通知钩子，让 throw 先把控制权交给调用方的 catch；
    // 调用方 (例如登录表单) 在 catch 里设置 err.silent = true 后，
    // 钩子再读 silent 时已经能看到——避免内联文案 + 全局 toast 双重提示。
    // silent 选项供 unwrapWithReplay 使用：待重放的 40101 不该提前触发全局登出。
    if (!options.silent) queueMicrotask(() => notifyErrorHooks(apiErr))
    throw apiErr
  }
  if (result.code !== 200) {
    const apiErr = new ApiError(result.code, result.message || fallbackMessage, result)
    if (!options.silent) queueMicrotask(() => notifyErrorHooks(apiErr))
    throw apiErr
  }
  return result.data
}

export interface BuildOptionsArgs {
  apiBase?: string
  /**
   * 仅给非浏览器调用方（WebSocket STOMP 子协议、Node 脚本）用。
   * 浏览器走 cookie，不要再手写 Authorization 头。
   */
  token?: string
  method?: string
  body?: unknown
  query?: Record<string, string | number | boolean | undefined>
  headers?: Record<string, string>
  signal?: AbortSignal
  /** 默认 'include' —— 让浏览器把 euframe_token cookie 自动带到后端 */
  credentials?: 'omit' | 'same-origin' | 'include'
}

export function buildOptions(args: BuildOptionsArgs): FetchOptions {
  const headers: Record<string, string> = { ...args.headers }
  if (args.token) headers.Authorization = `Bearer ${args.token}`

  const method = args.method?.toUpperCase()
  if (method && !['GET', 'HEAD', 'OPTIONS', 'TRACE'].includes(method)) {
    headers['X-EUFrame-CSRF'] ??= '1'
  }

  const out: FetchOptions = {
    credentials: args.credentials ?? 'include'
  }
  if (Object.keys(headers).length) out.headers = headers
  if (args.apiBase) out.baseURL = args.apiBase
  if (args.method) out.method = args.method
  if (args.body !== undefined) out.body = args.body
  if (args.signal) out.signal = args.signal
  if (args.query) {
    out.query = Object.fromEntries(
      Object.entries(args.query).filter(([, v]) => v !== undefined && v !== '')
    )
  }
  return out
}

/**
 * Spring Data Page 响应。后端的 number 字段是 0-indexed，
 * 但请求查询参数 page 使用 1-indexed（前端友好）。
 * UI 展示时直接用 number/totalPages，避免双向换算。
 */
export interface SpringPage<T> {
  content: T[]
  totalElements: number
  totalPages: number
  size: number
  /** 0-indexed 当前页号 */
  number: number
  first: boolean
  last: boolean
  empty: boolean
  numberOfElements?: number
}
