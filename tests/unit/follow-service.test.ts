/**
 * 关注服务：按意图设置关注关系走 PUT / DELETE（幂等），写请求带 CSRF 头。
 */
import { setFollowing } from '../../app/features/user/api/follow'
import type { Fetcher } from '../../app/services/http'

function recordingFetcher(data: unknown) {
  const calls: Array<{ url: string; options: Record<string, unknown> }> = []
  const fetcher = vi.fn(async (url: string, options: Record<string, unknown>) => {
    calls.push({ url, options })
    return { code: 200, data }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

describe('setFollowing', () => {
  it('follows with an idempotent PUT', async () => {
    const { calls, fetcher } = recordingFetcher({ followed: true })

    await expect(setFollowing('7', true, { fetcher })).resolves.toEqual({ followed: true })

    expect(calls[0]).toMatchObject({
      url: '/api/users/7/follow',
      options: { method: 'PUT', headers: { 'X-EUFrame-CSRF': '1' }, credentials: 'include' }
    })
  })

  it('unfollows with an idempotent DELETE', async () => {
    const { calls, fetcher } = recordingFetcher({ followed: false })

    await expect(setFollowing('7', false, { fetcher })).resolves.toEqual({ followed: false })

    expect(calls[0]).toMatchObject({ url: '/api/users/7/follow', options: { method: 'DELETE' } })
  })

  it('keeps the id inside its path segment and rejects a blank one before any request goes out', async () => {
    const { calls, fetcher } = recordingFetcher({ followed: true })

    await setFollowing('../admin', true, { fetcher })
    expect(calls[0]!.url).toBe('/api/users/..%2Fadmin/follow')

    await expect(setFollowing('  ', true, { fetcher })).rejects.toThrow()
    expect(calls).toHaveLength(1)
  })
})
