import { afterEach, describe, expect, it, vi } from 'vitest'
import { blockUser, unblockUser } from '../../app/features/user/api/userBlocks'
import {
  ApiError,
  registerHttpErrorHook,
  registerRequestReplayer,
  type Fetcher,
  type FetchOptions
} from '../../app/services/http'
import { apiProblem } from '../fixtures/api-problem'

const cleanups: Array<() => void> = []

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.()
  }
})

describe('userBlocks API mutations', () => {
  it('blockUser calls requestNoContent with PUT, CSRF header, and replays via requestReplayer', async () => {
    const calls: Array<{ url: string; options?: FetchOptions }> = []
    let attempt = 0
    const fetcher = vi.fn(async (url: string, options?: FetchOptions) => {
      calls.push({ url, options })
      attempt += 1
      if (attempt === 1) {
        throw {
          statusCode: 401,
          data: apiProblem(401, 'auth.access_expired', 'access expired')
        }
      }
      return undefined as never
    }) as unknown as Fetcher

    let replayed = 0
    cleanups.push(registerRequestReplayer(async (request) => {
      try {
        return await request()
      } catch (err) {
        if (err instanceof ApiError && err.code === 'auth.access_expired') {
          replayed += 1
          return await request()
        }
        throw err
      }
    }))

    await blockUser('42/foo', { apiBase: 'https://api.example.test', fetcher })

    expect(replayed).toBe(1)
    expect(calls).toHaveLength(2)
    expect(calls[0]?.url).toBe('/api/v1/me/blocks/42%2Ffoo')
    expect(calls[0]?.options).toMatchObject({
      baseURL: 'https://api.example.test',
      method: 'PUT',
      credentials: 'include',
      retry: false,
      headers: { 'X-EUFrame-CSRF': '1' }
    })
  })

  it('unblockUser calls requestNoContent with DELETE and rejects unexpected non-empty response body', async () => {
    const fetcher = vi.fn(async () => ({ data: { ok: true } }) as never) as unknown as Fetcher

    await expect(unblockUser('99', { fetcher })).rejects.toMatchObject({
      name: 'ApiError',
      code: 'api.account.unblockUser'
    })
    expect(fetcher).toHaveBeenCalledWith(
      '/api/v1/me/blocks/99',
      expect.objectContaining({
        method: 'DELETE',
        headers: { 'X-EUFrame-CSRF': '1' }
      })
    )
  })

  it('propagates blockUser and unblockUser failures to the global HTTP error hook with fallback keys', async () => {
    const observed: ApiError[] = []
    cleanups.push(registerHttpErrorHook((error) => {
      observed.push(error)
    }))

    const failingBlockFetcher = vi.fn(async () => {
      throw { statusCode: 500 }
    }) as unknown as Fetcher
    const failingUnblockFetcher = vi.fn(async () => {
      throw { statusCode: 503 }
    }) as unknown as Fetcher

    await expect(blockUser('12', { fetcher: failingBlockFetcher })).rejects.toMatchObject({
      name: 'ApiError',
      status: 500,
      code: 'api.account.blockUser',
      silent: false
    })

    await expect(unblockUser('12', { fetcher: failingUnblockFetcher })).rejects.toMatchObject({
      name: 'ApiError',
      status: 503,
      code: 'api.account.unblockUser',
      silent: false
    })

    await new Promise(resolve => setTimeout(resolve, 10))

    expect(observed.map(err => ({ status: err.status, code: err.code, silent: err.silent }))).toEqual([
      { status: 500, code: 'api.account.blockUser', silent: false },
      { status: 503, code: 'api.account.unblockUser', silent: false }
    ])
  })
})
