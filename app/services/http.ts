/**
 * 服务层共享 HTTP 助手。
 *
 * 处理请求上下文、Cookie、资源表示及 RFC 9457 问题详情。
 *
 * 浏览器默认使用 credentials: 'include' 携带 HttpOnly Cookie，脚本不读取长期令牌。
 * HttpOnly 限制令牌被脚本读取；XSS 仍能发起同源请求，必须同时保持内容净化与 CSP。
 *
 * buildOptions 的 token 参数供显式的 Bearer 客户端使用，普通浏览器 REST 调用不传 token。
 * WebSocket 的短期 STOMP ticket 由独立认证协议签发和传递。
 */

export interface ApiProblem {
  type: string
  title: string
  status: number
  code: string
  detail: string
  requestId?: string
}

export interface ApiData<T> { data: T }

export interface FetchOptions {
  baseURL?: string
  method?: string
  body?: unknown
  headers?: Record<string, string>
  query?: Record<string, string | number | boolean | undefined>
  signal?: AbortSignal
  /** ofetch / $fetch 的 credentials 选项；'include' 让浏览器跨域时自动发 cookie */
  credentials?: 'omit' | 'same-origin' | 'include'
  /** Session recovery owns replays; the transport must not repeat failed requests independently. */
  retry?: false
}

export type Fetcher = <T>(url: string, options?: FetchOptions) => Promise<ApiData<T>>

/** Injectable transport context shared by public and administrative API clients. */
export interface ApiRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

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
 * silent 标记：为 true 时全局 http-errors 插件不弹提示、不跳登录页，但会话失效时照样清掉本地登录态。
 * 默认 false，让全局提示兜底。两种设法：
 * - 用户没有主动发起、失败也是正常结果的请求（探测会话、浏览记录、点击上报、预取），
 *   在发请求的地方声明：`unwrap(request, key, { silent: true })`，错误生来就带着它；
 * - 用户操作的请求、调用方把错误显示在表单或页面里的，在 catch 里同步设置 err.silent = true
 *   （设置之前不要 await）：钩子在下一个宏任务读它，见 notifyErrorHooksLater。
 */
export class ApiError extends Error {
  silent = false
  constructor(readonly status: number, message: string, readonly code: string = 'api.request_failed', readonly problem: ApiProblem | null = null) {
    super(message)
    this.name = 'ApiError'
  }
}

/** The HTTP status is authoritative. The problem code identifies a domain-specific recovery action. */
export function toApiError(error: unknown, fallback: string): ApiError {
  if (error instanceof ApiError) return error
  const failure = error as { data?: Partial<ApiProblem>; status?: number; statusCode?: number; response?: { status?: number } } | null
  const value = failure?.data
  const status = failure?.response?.status ?? failure?.statusCode ?? failure?.status ?? value?.status ?? 0
  const problem = typeof value?.code === 'string' && typeof value.detail === 'string' && typeof value.status === 'number'
    ? { type: value.type ?? 'about:blank', title: value.title ?? '', status: value.status, detail: value.detail,
        code: value.code, requestId: value.requestId }
    : null
  return new ApiError(status, problem?.detail || (error instanceof Error && error.message) || fallback, problem?.code ?? fallback, problem)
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
 * 推迟到下一个宏任务再通知，好让调用方先在 catch 里设置 silent。
 *
 * 不能用微任务：拒绝要穿过调用链上每一层 async 函数才到得了调用方的 catch，每穿一层都要排几个微任务，
 * 先排上的通知总是先跑——silent 就形同虚设（登录表单内联报「密码错误」，全局还弹一个「请先登录」）。
 * 宏任务要等这一轮微任务全部跑完，隔几层都赶得上。没注册钩子（SSR）时不排定时器。
 *
 * 一次失败只通知一次：等同一次刷新的几个请求拿到的是同一个错误（刷新本身失败时），不该提示几遍。
 */
const notifiedErrors = new WeakSet<ApiError>()

function notifyErrorHooksLater(error: ApiError) {
  if (errorHooks.size === 0 || notifiedErrors.has(error)) return
  notifiedErrors.add(error)
  setTimeout(() => notifyErrorHooks(error), 0)
}

/**
 * 可注册的会话刷新执行器（B6）。由客户端插件注入：收到 auth.access_expired（access 过期）时，
 * unwrap 先尝试刷新并重放原请求一次；未注册（SSR / 测试）时 auth.access_expired 按普通错误处理。
 * 注册函数与 errorHooks 同构，避免 http 层反向依赖 auth 服务。
 */
export type RequestReplayer = <T>(request: () => Promise<T>) => Promise<T>
let requestReplayer: RequestReplayer | null = null

export function registerRequestReplayer(replayer: RequestReplayer): () => void {
  requestReplayer = replayer
  return () => { requestReplayer = null }
}

export interface UnwrapOptions {
  /**
   * 失败不弹全局提示（见 ApiError.silent）：用户没有主动发起、失败也是正常结果的请求在这里声明，
   * 不必等到 catch 里补标。全局钩子照样收到错误，会话失效时仍会清掉本地登录态。
   */
  silent?: boolean
}

/**
 * 解包 资源响应。
 *
 * 传入请求工厂（`() => fetcher(...)`）时启用 auth.access_expired 自动恢复（B6）：access 过期
 * 先单飞刷新再重放一次；传 promise（旧用法）不重放，调用方自行处理 auth.access_expired。
 * 新代码一律传工厂。
 *
 * @param fallbackKey 后端未给出文案时使用的 i18n key（`api.<domain>.<fn>`）。
 *   传 key 而不是文案：传输层不得持有用户可见字面量，展示语言由 UI 层决定。
 */
export function unwrap<T>(
  request: Promise<ApiData<T>> | (() => Promise<ApiData<T>>),
  fallbackKey: string,
  options: UnwrapOptions = {}
): Promise<T> {
  const execute = async () => {
    const result = await (typeof request === 'function' ? request() : request)
    if (!result || typeof result !== 'object' || !('data' in result) || 'code' in result) {
      throw new ApiError(0, 'Invalid API resource representation', fallbackKey)
    }
    return result.data
  }
  return executeRequest(execute, fallbackKey, options, typeof request === 'function')
}

/** Raw file/empty responses and JSON resources use the same cancellation, error and session lifecycle. */
export async function executeRequest<T>(request: () => Promise<T>, fallbackKey: string, options: UnwrapOptions = {}, replay = true): Promise<T> {
  const execute = async () => {
    try {
      return await request()
    } catch (cause) {
      const error = toApiError(cause, fallbackKey)
      if (isAbortError(cause)) error.silent = true
      throw error
    }
  }
  try {
    return await (replay && requestReplayer ? requestReplayer(execute) : execute())
  } catch (cause) {
    const error = toApiError(cause, fallbackKey)
    const reported = options.silent && !error.silent ? silentCopy(error) : error
    notifyErrorHooksLater(reported)
    throw reported
  }
}

function silentCopy(error: ApiError): ApiError {
  const copy = new ApiError(error.status, error.message, error.code, error.problem)
  copy.silent = true
  return copy
}

function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const candidate = err as { name?: unknown; cause?: { name?: unknown } | null }
  return candidate.name === 'AbortError' || candidate.cause?.name === 'AbortError'
}

export interface BuildOptionsArgs {
  apiBase?: string
  /**
   * 仅给显式的非 Cookie REST 调用方使用。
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
  if (args.token) headers.Authorization = args.token.startsWith('Bearer ') ? args.token : `Bearer ${args.token}`

  const method = args.method?.toUpperCase()
  if (method && !['GET', 'HEAD', 'OPTIONS', 'TRACE'].includes(method)) {
    headers['X-EUFrame-CSRF'] ??= '1'
  }

  const out: FetchOptions = {
    credentials: args.token ? 'omit' : args.credentials ?? 'include',
    retry: false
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


export type RepresentationFetcher = <T>(url: string, options: FetchOptions) => Promise<T>
export interface ResourceRequest extends BuildOptionsArgs { fetcher?: RepresentationFetcher }

/** A successful command has no representation. Errors and session recovery follow the shared request lifecycle. */
export function requestNoContent(
  path: string,
  options: BuildOptionsArgs & { fetcher?: (url: string, options: FetchOptions) => Promise<unknown> },
  fallbackKey: string,
  policy: UnwrapOptions & { replay?: boolean } = {}
): Promise<void> {
  const fetcher = options.fetcher ?? (globalThis as { $fetch?: RepresentationFetcher }).$fetch
  if (!fetcher) throw new Error('Nuxt $fetch is not available')
  return executeRequest(async () => {
    const body = await fetcher(path, buildOptions(options))
    if (body !== undefined) throw new ApiError(0, 'Expected an empty API response', fallbackKey)
  }, fallbackKey, policy, policy.replay ?? true)
}

export function requestResource<T>(path: string, options: ResourceRequest, fallbackKey: string): Promise<T> {
  const fetcher = options.fetcher ?? (globalThis as { $fetch?: RepresentationFetcher }).$fetch
  if (!fetcher) throw new Error('Nuxt $fetch is not available')
  return unwrap(() => fetcher<ApiData<T>>(path, buildOptions(options)), fallbackKey)
}
