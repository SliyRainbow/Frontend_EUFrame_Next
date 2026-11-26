/**
 * 服务层共享 HTTP 助手。
 *
 * 设计目标：把 fetcher 注入、credentials 透传、ApiResult 解包统一到一处。
 *
 * 浏览器默认使用 credentials: 'include' 携带 HttpOnly Cookie，脚本不读取长期令牌。
 * HttpOnly 限制令牌被脚本读取；XSS 仍能发起同源请求，必须同时保持内容净化与 CSP。
 *
 * buildOptions 的 token 参数供显式的 Bearer 客户端使用，普通浏览器 REST 调用不传 token。
 * WebSocket 的短期 STOMP ticket 由独立认证协议签发和传递。
 */

export interface ApiResult<T> {
  code: number
  message?: string
  messageKey?: string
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
  /** Session recovery owns replays; the transport must not repeat failed requests independently. */
  retry?: false
}

export type Fetcher = <T>(url: string, options?: FetchOptions) => Promise<ApiResult<T>>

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
  readonly code: number
  readonly response: ApiResult<unknown> | null
  /**
   * 展示用的 i18n key：优先用后端下发的，其次是调用方传入的兜底 key。
   * 传输层不持有用户可见文案，`message` 只在后端给了具体文案时才有展示价值。
   */
  readonly messageKey?: string
  silent: boolean

  constructor(
    code: number,
    message: string,
    response: ApiResult<unknown> | null = null,
    fallbackKey?: string
  ) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.response = response
    this.messageKey = response?.messageKey ?? fallbackKey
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

export interface UnwrapOptions {
  /**
   * 失败不弹全局提示（见 ApiError.silent）：用户没有主动发起、失败也是正常结果的请求在这里声明，
   * 不必等到 catch 里补标。全局钩子照样收到错误，会话失效时仍会清掉本地登录态。
   */
  silent?: boolean
}

/**
 * 解包 Result 信封。
 *
 * 传入请求工厂（`() => fetcher(...)`）时启用 40101 自动恢复（B6）：access 过期
 * 先单飞刷新再重放一次；传 promise（旧用法）不重放，调用方自行处理 40101。
 * 新代码一律传工厂。
 *
 * @param fallbackKey 后端未给出文案时使用的 i18n key（`api.<domain>.<fn>`）。
 *   传 key 而不是文案：传输层不得持有用户可见字面量，展示语言由 UI 层决定。
 */
export async function unwrap<T>(
  request: Promise<ApiResult<T>> | (() => Promise<ApiResult<T>>),
  fallbackKey: string,
  options: UnwrapOptions = {}
): Promise<T> {
  if (typeof request === 'function') {
    return unwrapWithReplay(request, fallbackKey, options)
  }
  return unwrapOnce(request, fallbackKey, options)
}

async function unwrapWithReplay<T>(
  request: () => Promise<ApiResult<T>>,
  fallbackKey: string,
  options: UnwrapOptions
): Promise<T> {
  // 待重放的 40101 不该提前触发全局登出：每次尝试都不通知，由最后结束请求的那个错误通知一次。
  const execute = () => unwrapOnce(request(), fallbackKey, { ...options, notify: false })
  try {
    // The coordinator owns the first attempt, refresh and single retry. Wrapping
    // an already failed attempt here would execute the business request three times.
    return await (requestReplayer ? requestReplayer(execute) : execute())
  } catch (reason) {
    if (!(reason instanceof ApiError)) throw reason
    // 结束请求的也可能是刷新本身的错误（比如刷新时后端不可用）。它由等这次刷新的几个请求共用：
    // 声明了 silent 的请求另拿一份，不去改别人的——同时在等的用户操作照样要提示。
    const error = options.silent && !reason.silent ? silentCopy(reason) : reason
    notifyErrorHooksLater(error)
    throw error
  }
}

function silentCopy(error: ApiError): ApiError {
  const copy = new ApiError(error.code, error.message, error.response, error.messageKey)
  copy.silent = true
  return copy
}

function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const candidate = err as { name?: unknown; cause?: { name?: unknown } | null }
  return candidate.name === 'AbortError' || candidate.cause?.name === 'AbortError'
}

async function unwrapOnce<T>(
  promise: Promise<ApiResult<T>>,
  fallbackKey: string,
  options: UnwrapOptions & { notify?: boolean } = {}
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
      || (err instanceof Error ? err.message : fallbackKey)
    const code = bodyCode
      ?? (err as { statusCode?: number; status?: number })?.statusCode
      ?? (err as { statusCode?: number; status?: number })?.status
      ?? 0
    const apiError = new ApiError(code, message, body ?? null, fallbackKey)
    // 页面卸载、路由切换或筛选重拉经 AbortSignal 主动取消的请求不属于网络故障，不弹全局“网络异常”提示。
    if (isAbortError(err)) apiError.silent = true
    throw failed(apiError, options)
  }
  if (result.code !== 200) {
    throw failed(new ApiError(result.code, result.message || fallbackKey, result, fallbackKey), options)
  }
  return result.data
}

function failed(error: ApiError, options: UnwrapOptions & { notify?: boolean }): ApiError {
  if (options.silent) error.silent = true
  if (options.notify !== false) notifyErrorHooksLater(error)
  return error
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
    credentials: args.credentials ?? 'include',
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
