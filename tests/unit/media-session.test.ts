import { describe, expect, it, vi } from 'vitest'
import { hasMediaSession, requestMediaSession } from '../../app/utils/media-session'

const SESSION = 'euframe_media=sZ0wJ8m2Qy3vX1tK7pL4nR9cF6hD5bG2aE8uW0iO3yT'

function sessionResponse(...cookies: string[]) {
  const headers = new Headers()
  for (const cookie of cookies) headers.append('set-cookie', cookie)
  return { headers }
}

describe('media session for the first page', () => {
  it('recognises a browser that already has a session', () => {
    expect(hasMediaSession(`euframe_token=a; ${SESSION}`)).toBe(true)
    expect(hasMediaSession(SESSION)).toBe(true)
    expect(hasMediaSession('xeuframe_media=1; euframe_token=a')).toBe(false)
    expect(hasMediaSession(undefined)).toBe(false)
  })

  it('asks the backend only when the browser has none, and passes on nothing but the session cookie', async () => {
    const fetchSession = vi.fn(async () => sessionResponse(
      `${SESSION}; Path=/; Max-Age=15552000; HttpOnly; SameSite=Lax`,
      'euframe_token=leaked; Path=/'
    ))

    await expect(requestMediaSession(`${SESSION}; euframe_token=a`, fetchSession)).resolves.toEqual([])
    expect(fetchSession).not.toHaveBeenCalled()

    await expect(requestMediaSession('euframe_token=a', fetchSession))
      .resolves.toEqual([`${SESSION}; Path=/; Max-Age=15552000; HttpOnly; SameSite=Lax`])
    expect(fetchSession).toHaveBeenCalledWith({ cookie: 'euframe_token=a' })

    await requestMediaSession(undefined, fetchSession)
    expect(fetchSession).toHaveBeenLastCalledWith({})
  })
})
