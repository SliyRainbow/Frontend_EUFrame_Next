import { apiProblem } from '../fixtures/api-problem'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchCurrentSession, loginWithPassword, registerAccount } from '../../app/services/auth/auth-service'
import { registerHttpErrorHook } from '../../app/services/http'
import { dispatchHttpError } from '../../app/composables/ui/httpErrorDispatch'

const userData = { id: 7, username: 'demo', nickname: 'Demo', avatar: null }

/** 全局错误钩子在下一个宏任务才收到通知 */
const flushErrorHooks = () => new Promise<void>(resolve => setTimeout(resolve, 0))
const disposers: Array<() => void> = []
afterEach(() => { disposers.splice(0).forEach(dispose => dispose()) })

/** 接上真正的全局分发规则，提示组件换成假的：看游客会不会被弹提示 */
function guestNotices() {
  const feedback = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }
  disposers.push(registerHttpErrorHook(error => dispatchHttpError(error, {
    feedback, isAuthenticated: { value: false }, logout: vi.fn(), goToAuthPage: vi.fn(), t: key => key
  })))
  return feedback
}

describe('browser auth service contract', () => {
  it.each(['api.authentication_required', 'auth.access_expired', 'auth.refresh_rejected'])('treats an explicit %s response from /me as an absent session', async (code) => {
    const fetcher = vi.fn().mockRejectedValue({ statusCode: 401, data: apiProblem(401, code) })
    await expect(fetchCurrentSession({ fetcher })).resolves.toBeNull()
  })

  it('does not tell a guest "please log in" when /me answers 401', async () => {
    // 后端对没登录的请求回 401 + 标准信封（ApiAuthenticationEntryPoint）
    const feedback = guestNotices()
    const fetcher = vi.fn().mockRejectedValue({
      statusCode: 401, data: apiProblem(401, 'api.authentication_required', '请先登录')
    })

    await expect(fetchCurrentSession({ fetcher })).resolves.toBeNull()
    await flushErrorHooks()
    expect(feedback.error).not.toHaveBeenCalled()
    expect(feedback.warning).not.toHaveBeenCalled()
  })

  it('does not mistake a 403 for a missing session', async () => {
    // 403 是「登录了但无权」，不是没登录：不能悄悄当成游客
    const fetcher = vi.fn().mockRejectedValue({ statusCode: 403, data: apiProblem(403, "api.forbidden") })
    await expect(fetchCurrentSession({ fetcher })).rejects.toMatchObject({ status: 403 })
  })

  it('checks the session without ever interrupting with a notice', async () => {
    // 核对会话是后台行为：后端不可用时保留现有身份（见 useAuthSession.fetchSession），也不为它弹提示
    const feedback = guestNotices()
    const fetcher = vi.fn().mockRejectedValue({ statusCode: 503, message: 'unavailable' })

    await expect(fetchCurrentSession({ fetcher })).rejects.toMatchObject({ status: 503 })
    await flushErrorHooks()
    expect(feedback.error).not.toHaveBeenCalled()
    expect(feedback.warning).not.toHaveBeenCalled()
  })

  it.each([0, 500, 503])('preserves infrastructure failure %s for the caller to distinguish from expiry', async (statusCode) => {
    const fetcher = vi.fn().mockRejectedValue({ statusCode, message: 'unavailable' })
    await expect(fetchCurrentSession({ fetcher })).rejects.toMatchObject({ status: statusCode })
  })
  it('accepts a login response without a token', async () => {
    const fetcher = vi.fn().mockResolvedValue({ data: userData })
    const session = await loginWithPassword({ account: 'demo', password: 'password1' }, { fetcher })

    expect(session).toEqual({
      user: expect.objectContaining({ id: '7', username: 'demo', nickname: 'Demo' })
    })
    expect(session).not.toHaveProperty('token')
  })

  it('registers then logs in without reading a response token', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce({ data: { ...userData, email: 'demo@example.com', role: 'USER' } })
      .mockResolvedValueOnce({ data: userData })

    const session = await registerAccount({ username: 'demo', email: 'demo@example.com', password: 'password1' }, { fetcher })

    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(session.user.id).toBe('7')
    expect(session).not.toHaveProperty('token')
  })
})
