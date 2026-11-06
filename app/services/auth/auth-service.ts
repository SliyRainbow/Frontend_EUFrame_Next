/**
 * 真实后端鉴权服务：对接 euframe-user 模块的 /api/auth/login 与 /api/auth/register。
 *
 * 后端契约：
 *   POST /api/auth/login    body: { account, password }                   -> Result<LoginResponse>
 *   POST /api/auth/register body: { username, email, password }           -> Result<LoginResponse>
 *   LoginResponse: { id, username, nickname, avatar }
 *
 * 长期 JWT 只由后端写入 HttpOnly cookie，不进入浏览器可见 JSON。
 * 注册接口返回安全的用户摘要；注册成功后再调用登录，以维持“注册即登录”的 UX。
 *
 * 数据传输与错误处理统一走 [services/http](../http.ts)：fetcher 注入、buildOptions、unwrap。
 * 这样 401 / 5xx 等失败会经过全局错误钩子（plugins/http-errors.client.ts）。
 */
import { ApiError, buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../http'
import { isUnauthenticated } from '../api-business-code'
import type { ApiId } from '../../utils/id'
import { withSessionMutationLock } from './session-mutation-lock'

/**
 * 后端角色枚举，与 euframe-user 模块的 User.role 字段对齐。
 * ADMIN / EDITOR 可进入管理后台；MERCHANT 使用独立商户中心。
 */
export type AuthRole = 'ADMIN' | 'EDITOR' | 'MERCHANT' | 'VIP' | 'USER' | string

export interface AuthUserDTO {
  id: string
  nickname: string
  email: string
  avatarGradient: string
  /** 头像 URL（后端真实返回的字段；未配置时为空字符串） */
  avatarUrl: string
  /** 登录用户名，用于在用户中心展示 */
  username: string
  /**
   * 后端角色（USER / EDITOR / MERCHANT / VIP / ADMIN）。登录接口当前不下发，
   * 由 fetchCurrentSession()（/api/users/me）补全；未知则空串。
   * 仅用于前端导航/守卫判断，权威决策仍以后端鉴权为准。
   */
  role: AuthRole
}

export interface LoginRequestDTO {
  account: string
  password: string
}

export interface RegisterRequestDTO {
  username: string
  nickname?: string
  email: string
  password: string
  /** 后台要求注册验证邮箱时必填：发到这个邮箱的 6 位验证码 */
  code?: string
}

export interface PasswordResetDTO {
  email: string
  code: string
  password: string
}

export interface AuthSessionDTO {
  user: AuthUserDTO
}

interface LoginResponseDTO {
  id: ApiId | null
  username: string | null
  nickname: string | null
  avatar: string | null
}

interface BackendUserDTO {
  id: ApiId | null
  username: string | null
  nickname: string | null
  email: string | null
  avatar: string | null
  /** /api/users/me 返回 UserProfileResponse.role；登录/注册接口不带此字段。 */
  role: string | null
}

export interface AuthServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
}

const DEFAULT_AVATAR_GRADIENT = 'from-blue-200 to-amber-100'

function mapLoginResponse(res: LoginResponseDTO, fallbackEmail = ''): AuthSessionDTO {
  const nickname = (res.nickname && res.nickname.trim()) || (res.username && res.username.trim()) || '用户'
  return {
    user: {
      id: res.id != null ? String(res.id) : '',
      username: res.username ?? '',
      nickname,
      email: fallbackEmail,
      avatarGradient: DEFAULT_AVATAR_GRADIENT,
      avatarUrl: res.avatar ?? '',
      // 登录响应不带 role，先空着；上层登录后会再调 fetchCurrentSession() 补全
      role: ''
    }
  }
}

export async function loginWithPassword(payload: LoginRequestDTO, options: AuthServiceOptions = {}): Promise<AuthSessionDTO> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const data = await withSessionMutationLock(() => unwrap(
    fetcher<LoginResponseDTO>('/api/auth/login', buildOptions({ apiBase: options.apiBase, method: 'POST', body: payload })),
    'api.auth.loginWithPassword'
  ))
  return mapLoginResponse(data, payload.account.includes('@') ? payload.account : '')
}

export async function registerAccount(payload: RegisterRequestDTO, options: AuthServiceOptions = {}): Promise<AuthSessionDTO> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  // Login identity and display name have separate validation and persistence rules.
  const registerBody = {
    username: payload.username.trim(),
    ...(payload.nickname?.trim() ? { nickname: payload.nickname.trim() } : {}),
    email: payload.email,
    password: payload.password,
    ...(payload.code ? { code: payload.code.trim() } : {})
  }
  await unwrap(
    fetcher<LoginResponseDTO>('/api/auth/register', buildOptions({ apiBase: options.apiBase, method: 'POST', body: registerBody })),
    'api.auth.registerAccount'
  )
  // 注册成功后立刻登录；长期凭据由后端写入 HttpOnly cookie。
  return loginWithPassword({ account: payload.email || payload.username, password: payload.password }, options)
}

/** 注册前往邮箱发验证码；只有后台要求注册验证邮箱时可用 */
export async function requestRegistrationCode(email: string, options: AuthServiceOptions = {}): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<null>('/api/auth/register/email-code', buildOptions({ apiBase: options.apiBase, method: 'POST', body: { email: email.trim() } })),
    'api.auth.requestRegistrationCode'
  )
}

/** 找回密码第一步：往绑定的邮箱发验证码。不论这个邮箱有没有注册，成功的回应都一样 */
export async function requestPasswordResetCode(email: string, options: AuthServiceOptions = {}): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<null>('/api/auth/password-reset/email-code', buildOptions({ apiBase: options.apiBase, method: 'POST', body: { email: email.trim() } })),
    'api.auth.requestPasswordResetCode'
  )
}

/** 找回密码第二步：凭验证码设新密码。成功后所有旧会话失效，要用新密码重新登录 */
export async function resetPasswordWithCode(payload: PasswordResetDTO, options: AuthServiceOptions = {}): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<null>('/api/auth/password-reset', buildOptions({
      apiBase: options.apiBase,
      method: 'POST',
      body: { email: payload.email.trim(), code: payload.code.trim(), password: payload.password }
    })),
    'api.auth.resetPasswordWithCode'
  )
}

/**
 * 调 /api/users/me 拉当前会话用户。cookie 由浏览器自动带（credentials: 'include'）。
 * 没登录（见 isUnauthenticated）转成 null；网络和 5xx 故障向上传递，不能视为会话过期。
 * 这是探测，不是用户的操作：失败一律不弹全局提示（silent），会话失效时全局钩子照样清掉本地登录态。
 */
export async function fetchCurrentSession(options: AuthServiceOptions = {}): Promise<AuthUserDTO | null> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  try {
    // 走 unwrap：工厂形态让 40101 有机会先经刷新恢复再判会话。
    const data = await unwrap(
      () => fetcher<BackendUserDTO>('/api/users/me', buildOptions({ apiBase: options.apiBase })),
      'api.auth.fetchCurrentSession',
      { silent: true }
    )
    if (!data || data.id == null) return null
    const nickname = (data.nickname && data.nickname.trim()) || (data.username && data.username.trim()) || '用户'
    return {
      id: String(data.id),
      username: data.username ?? '',
      nickname,
      email: data.email ?? '',
      avatarGradient: DEFAULT_AVATAR_GRADIENT,
      avatarUrl: data.avatar ?? '',
      role: data.role ?? ''
    }
  } catch (reason) {
    if (reason instanceof ApiError && isUnauthenticated(reason.code)) return null
    throw reason
  }
}

/**
 * 调 POST /api/auth/logout 让后端清 HttpOnly cookie。
 * 失败抛出供全局反馈与调用方识别；本地会话清理由 composable 独立完成。
 */
export async function logoutSession(options: AuthServiceOptions = {}): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await withSessionMutationLock(() => unwrap(
      fetcher<void>('/api/auth/logout', buildOptions({ apiBase: options.apiBase, method: 'POST' })),
      'api.auth.logoutSession'
  ))
}

/** access 过期但可刷新的信号码（B6）。后端 RefreshSessionService.ACCESS_EXPIRED_CODE 对齐。 */
export const ACCESS_EXPIRED_CODE = 40101
/** 刷新令牌被拒绝：无效/已撤销/盗用后 family 撤销，必须丢弃会话重新登录。 */
export const REFRESH_REJECTED_CODE = 40102

export type RefreshResult = 'refreshed' | 'rejected'

/**
 * 调 POST /api/auth/refresh：用 HttpOnly 刷新 cookie 换新 access（B6）。
 * 两个刷新 cookie（euframe_refresh）与新 access cookie 都由后端在本响应写回。
 *
 * - refreshed：新令牌已就位，调用方应重放原请求一次。
 * - rejected：刷新令牌无效或盗用被撤销，调用方必须走登出/重新登录。
 * 网络失败向上抛 ApiError——基础设施故障不能误判为会话失效。
 */
export async function refreshSession(options: AuthServiceOptions = {}): Promise<RefreshResult> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  // No unwrap/replayer here: the outer business request owns the final error
  // notification, and refresh must never recursively try to refresh itself.
  try {
    const result = await fetcher<{ refreshed: boolean }>('/api/auth/refresh',
      buildOptions({ apiBase: options.apiBase, method: 'POST' }))
    if (result.code !== 200) throw new ApiError(result.code, result.message || '会话刷新失败', result)
    return result.data?.refreshed === true ? 'refreshed' : 'rejected'
  } catch (error) {
    if (error instanceof ApiError) throw error
    const failure = error as { data?: { code?: number, message?: string }, statusCode?: number }
    throw new ApiError(failure?.data?.code ?? failure?.statusCode ?? 0,
      failure?.data?.message || '会话刷新失败')
  }
}

/** Called under the browser lock; a transport failure must not rotate cookies. */
export async function hasCurrentAccessSession(options: AuthServiceOptions = {}, expectedUserId?: string): Promise<boolean> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  try {
    const result = await fetcher<BackendUserDTO>('/api/users/me', buildOptions({ apiBase: options.apiBase }))
    if (result.code === 200) {
      if (expectedUserId && String(result.data?.id) !== expectedUserId) {
        throw new DOMException('Authentication session changed', 'AbortError')
      }
      return result.data?.id != null
    }
    if (isUnauthenticated(result.code)) return false
    throw new ApiError(result.code, result.message || '会话检查失败')
  } catch (error) {
    const failure = error as { data?: { code?: number }, statusCode?: number }
    const code = error instanceof ApiError ? error.code : failure?.data?.code ?? failure?.statusCode
    if (code !== undefined && isUnauthenticated(code)) return false
    throw error
  }
}

/**
 * 拿一张 5 分钟有效的 WebSocket 鉴权 ticket。
 *
 * 用途：STOMP 子协议无法读 HttpOnly cookie，必须把 token 放在 Authorization 头。
 * 我们没法把正式 token 暴露给 JS（那就是 XSS 攻击面），所以走这条短期 ticket。
 *
 * 鉴权来源：cookie。失败（401 / 网络异常）返回 null，调用方据此处理"游客模式 / 重连"。
 * 连实时通道是后台行为：失败不弹全局提示（silent），会话失效时全局钩子照样清掉本地登录态。
 */
export async function fetchWebSocketTicket(options: AuthServiceOptions = {}): Promise<string | null> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  try {
    const data = await unwrap(
      () => fetcher<{ ticket?: string | null }>('/api/auth/ws-ticket', buildOptions({ apiBase: options.apiBase, method: 'POST' })),
      'api.auth.fetchWebSocketTicket',
      { silent: true }
    )
    return data?.ticket ?? null
  } catch {
    return null
  }
}
