import { requestNoContent, requestResource } from '../../app/services/http'

describe('versioned API transport', () => {
  it('reads the data envelope and preserves cookie, CSRF and single-attempt request options', async () => {
    const fetcher = vi.fn().mockResolvedValue({ data: { id: '9007199254740993' } })
    const result = await requestResource<{ id: string }>('/api/v1/me/profile', { fetcher, method: 'PATCH', body: { nickname: 'Reader' } }, 'api.profile')
    expect(result.id).toBe('9007199254740993')
    expect(fetcher).toHaveBeenCalledWith('/api/v1/me/profile', expect.objectContaining({
      method: 'PATCH', credentials: 'include', retry: false, headers: { 'X-EUFrame-CSRF': '1' }
    }))
  })

  it('preserves refresh semantics and the stable problem code when decoding an HTTP failure', async () => {
    const failure = Object.assign(new Error('HTTP 401'), {
      statusCode: 401, data: { status: 401, code: 'auth.access_expired', detail: 'Session expired' }
    })
    const fetcher = vi.fn().mockRejectedValue(failure)
    await expect(requestResource('/api/v1/me/profile', { fetcher }, 'api.profile'))
      .rejects.toMatchObject({ status: 401, code: 'auth.access_expired', message: 'Session expired' })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('accepts a successful no-content response', async () => {
    await expect(requestNoContent('/api/v1/me/applications/one', { fetcher: vi.fn().mockResolvedValue(undefined), method: 'DELETE' },
      'developer.saveFailed')).resolves.toBeUndefined()
  })
})
