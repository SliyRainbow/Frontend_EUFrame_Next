/**
 * 发到邮箱的验证码接口：注册、找回密码、更换邮箱各走各的端点，邮箱与码去掉首尾空白，密码原样提交。
 */
import { describe, expect, it, vi } from 'vitest'
import {
  registerAccount,
  requestPasswordResetCode,
  requestRegistrationCode,
  resetPasswordWithCode
} from '../../app/services/auth/auth-service'
import { changeAccountEmail, requestEmailChangeCode } from '../../app/features/account/api/account-email'
import type { Fetcher } from '../../app/services/http'

function fetcherReturning(...data: unknown[]) {
  const fetcher = vi.fn()
  for (const value of data) fetcher.mockResolvedValueOnce(value === undefined ? undefined : { data: value })
  return fetcher as unknown as Fetcher & ReturnType<typeof vi.fn>
}

function call(fetcher: ReturnType<typeof vi.fn>, index = 0) {
  const [url, options] = fetcher.mock.calls[index] as [string, { method?: string, body?: unknown }]
  return { url, method: options.method, body: options.body }
}

describe('verification code api', () => {
  it('requests codes for registration and password recovery', async () => {
    const fetcher = fetcherReturning(undefined, undefined)

    await requestRegistrationCode(' pony@example.test ', { fetcher })
    await requestPasswordResetCode('pony@example.test ', { fetcher })

    expect(call(fetcher, 0)).toEqual({ url: '/api/v1/auth/register/code', method: 'POST', body: { email: 'pony@example.test' } })
    expect(call(fetcher, 1)).toEqual({ url: '/api/v1/auth/password/reset/code', method: 'POST', body: { email: 'pony@example.test' } })
  })

  it('resets the password with the code', async () => {
    const fetcher = fetcherReturning(undefined)

    await resetPasswordWithCode({ email: 'pony@example.test', code: ' 123456 ', password: ' spaced Password1 ' }, { fetcher })

    expect(call(fetcher)).toEqual({
      url: '/api/v1/auth/password/reset',
      method: 'POST',
      body: { email: 'pony@example.test', code: '123456', password: ' spaced Password1 ' }
    })
  })

  it('sends the registration code along with the account only when there is one', async () => {
    const withCode = fetcherReturning({ id: 7, username: 'pony' }, { id: 7, username: 'pony' })
    await registerAccount({ username: 'pony', email: 'pony@example.test', password: 'Password1', code: '654321' }, { fetcher: withCode })
    expect(call(withCode).body).toEqual({ username: 'pony', email: 'pony@example.test', password: 'Password1', code: '654321' })

    const withoutCode = fetcherReturning({ id: 7, username: 'pony' }, { id: 7, username: 'pony' })
    await registerAccount({ username: 'pony', email: 'pony@example.test', password: 'Password1' }, { fetcher: withoutCode })
    expect(call(withoutCode).body).toEqual({ username: 'pony', email: 'pony@example.test', password: 'Password1' })
  })

  it('changes the account email with the code and the current password', async () => {
    const fetcher = fetcherReturning(undefined, { email: 'new@example.test' })

    await requestEmailChangeCode('New@example.test', { fetcher })
    await expect(changeAccountEmail({ email: 'New@example.test', code: '123456', password: 'Password1' }, { fetcher }))
      .resolves.toBe('new@example.test')

    expect(call(fetcher, 0)).toEqual({ url: '/api/v1/me/email/code', method: 'POST', body: { email: 'New@example.test' } })
    expect(call(fetcher, 1)).toEqual({
      url: '/api/v1/me/email', method: 'POST', body: { email: 'New@example.test', code: '123456', password: 'Password1' }
    })
  })
})
