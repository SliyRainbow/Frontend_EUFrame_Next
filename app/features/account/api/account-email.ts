/**
 * 更换账号邮箱（需已登录）。
 *
 * 后端契约（euframe-user AccountEmailController）：
 *   POST /api/v1/me/email/code  { email }                   验证码发到新邮箱
 *   POST /api/v1/me/email       { email, code, password }   换上新邮箱，返回 { email }
 *
 * 换的时候要当前密码：邮箱能用来找回密码，只凭已登录的会话就能换掉它等于把账号送了出去。
 */
import { requestNoContent, buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'

export interface AccountEmailServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
}

export interface AccountEmailChange {
  email: string
  code: string
  password: string
}

export async function requestEmailChangeCode(email: string, options: AccountEmailServiceOptions = {}): Promise<void> {
  await requestNoContent(
    '/api/v1/me/email/code',
    { ...options, method: 'POST', body: { email: email.trim() } },
    'api.user.requestEmailChangeCode'
  )
}

/** @returns 换上的邮箱（后端已规范成小写） */
export async function changeAccountEmail(change: AccountEmailChange, options: AccountEmailServiceOptions = {}): Promise<string> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<{ email: string }>('/api/v1/me/email', buildOptions({
      apiBase: options.apiBase,
      method: 'POST',
      body: { email: change.email.trim(), code: change.code.trim(), password: change.password }
    })),
    'api.user.changeAccountEmail'
  )
  return result.email
}
