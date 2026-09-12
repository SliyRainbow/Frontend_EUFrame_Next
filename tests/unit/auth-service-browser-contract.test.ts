import { describe, expect, it, vi } from 'vitest'
import { fetchCurrentSession, loginWithPassword, registerAccount } from '../../app/services/auth/auth-service'

const userData = { id: 7, username: 'demo', nickname: 'Demo', avatar: null }

describe('browser auth service contract', () => {
  it.each([401, 403])('treats an explicit %s response from /me as an absent session', async (code) => {
    const fetcher = vi.fn().mockResolvedValue({ code, data: null })
    await expect(fetchCurrentSession({ fetcher })).resolves.toBeNull()
  })

  it.each([0, 500, 503])('preserves infrastructure failure %s for the caller to distinguish from expiry', async (statusCode) => {
    const fetcher = vi.fn().mockRejectedValue({ statusCode, message: 'unavailable' })
    await expect(fetchCurrentSession({ fetcher })).rejects.toMatchObject({ code: statusCode })
  })
  it('accepts a login response without a token', async () => {
    const fetcher = vi.fn().mockResolvedValue({ code: 200, data: userData })
    const session = await loginWithPassword({ account: 'demo', password: 'password1' }, { fetcher })

    expect(session).toEqual({
      user: expect.objectContaining({ id: '7', username: 'demo', nickname: 'Demo' })
    })
    expect(session).not.toHaveProperty('token')
  })

  it('registers then logs in without reading a response token', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce({ code: 200, data: { ...userData, email: 'demo@example.com', role: 'USER' } })
      .mockResolvedValueOnce({ code: 200, data: userData })

    const session = await registerAccount({ nickname: 'demo', email: 'demo@example.com', password: 'password1' }, { fetcher })

    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(session.user.id).toBe('7')
    expect(session).not.toHaveProperty('token')
  })
})
