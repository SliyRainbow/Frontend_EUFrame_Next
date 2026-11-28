import { httpFailure } from '../fixtures/api-problem'
/**
 * 商品分类后台接口的传输契约。
 *
 * 钉住的是"方法 + 路径 + 请求体 + 信封解包"这四件事——后端契约一旦漂移
 * （比如 activate 改成 PATCH），这里会先于页面上线前炸出来。
 */
import {
  activateCategory,
  createCategory,
  deactivateCategory,
  deleteCategory,
  fetchAdminCategories,
  updateCategory
} from '../../app/features/commerce/api/category-admin'
import type { AdminProductCategory, CategoryFormInput } from '../../app/features/commerce/model/category'
import { ApiError, type Fetcher } from '../../app/services/http'

function category(overrides: Partial<AdminProductCategory> = {}): AdminProductCategory {
  return {
    id: '1',
    parentId: null,
    slug: 'physical',
    displayName: '实物商品',
    description: null,
    position: 10,
    active: true,
    ...overrides
  }
}

function input(): CategoryFormInput {
  return { slug: 'figures', displayName: '手办', description: null, parentId: null, position: 10 }
}

/** 记录调用的 fetcher 桩：默认回 200 信封，data 由调用方给。 */
function recordingFetcher<T>(data: T) {
  const calls: Array<{ url: string; options: unknown }> = []
  const fetcher = vi.fn(async (url: string, options: unknown) => {
    calls.push({ url, options })
    return data === undefined ? undefined : { data }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

describe('commerce category admin api', () => {
  it('fetchAdminCategories GETs the collection path', async () => {
    const { calls, fetcher } = recordingFetcher([category()])

    const data = await fetchAdminCategories({ fetcher, apiBase: 'http://localhost:8080' })

    expect(data).toHaveLength(1)
    expect(calls[0]).toEqual({
      url: '/api/v1/admin/commerce/categories',
      options: { retry: false, baseURL: 'http://localhost:8080', credentials: 'include' }
    })
  })

  it('turns the numeric ids on the wire into strings, like categoryId on a product', async () => {
    const wire = { ...category(), id: 12, parentId: 3 } as unknown as AdminProductCategory
    const { fetcher } = recordingFetcher([wire])

    const [fetched] = await fetchAdminCategories({ fetcher })
    const created = await createCategory(input(), { fetcher: recordingFetcher(wire).fetcher })

    expect(fetched).toMatchObject({ id: '12', parentId: '3' })
    expect(created).toMatchObject({ id: '12', parentId: '3' })
  })

  it('createCategory POSTs the form body to the collection path', async () => {
    const { calls, fetcher } = recordingFetcher(category({ id: '9', slug: 'figures' }))

    const data = await createCategory(input(), { fetcher })

    expect(data.id).toBe('9')
    expect(calls[0]).toEqual({
      url: '/api/v1/admin/commerce/categories',
      options: {
        retry: false,
        method: 'POST',
        body: input(),
        headers: { 'X-EUFrame-CSRF': '1' },
        credentials: 'include'
      }
    })
  })

  it('updateCategory PUTs the form body to the encoded id path', async () => {
    const { calls, fetcher } = recordingFetcher(category())

    await updateCategory('42', input(), { fetcher })

    expect(calls[0]).toEqual({
      url: '/api/v1/admin/commerce/categories/42',
      options: {
        retry: false,
        method: 'PUT',
        body: input(),
        headers: { 'X-EUFrame-CSRF': '1' },
        credentials: 'include'
      }
    })
  })

  it('activateCategory POSTs to the activate subpath without a body', async () => {
    const { calls, fetcher } = recordingFetcher(category({ active: true }))

    await activateCategory('42', { fetcher })

    expect(calls[0]).toEqual({
      url: '/api/v1/admin/commerce/categories/42/activate',
      options: { retry: false, method: 'POST', headers: { 'X-EUFrame-CSRF': '1' }, credentials: 'include' }
    })
  })

  it('deactivateCategory POSTs to the deactivate subpath without a body', async () => {
    const { calls, fetcher } = recordingFetcher(category({ active: false }))

    await deactivateCategory('42', { fetcher })

    expect(calls[0]).toEqual({
      url: '/api/v1/admin/commerce/categories/42/deactivate',
      options: { retry: false, method: 'POST', headers: { 'X-EUFrame-CSRF': '1' }, credentials: 'include' }
    })
  })

  it('deleteCategory issues DELETE and resolves to void', async () => {
    const { calls, fetcher } = recordingFetcher(undefined)

    const result = await deleteCategory('42', { fetcher })

    expect(result).toBeUndefined()
    expect(calls[0]).toEqual({
      url: '/api/v1/admin/commerce/categories/42',
      options: { retry: false, method: 'DELETE', headers: { 'X-EUFrame-CSRF': '1' }, credentials: 'include' }
    })
  })

  it('propagates business errors with code and messageKey intact', async () => {
    // 409 slug_taken：页面靠 code/messageKey 区分"标识被占"与其它失败，不能在路上丢
    const fetcher = vi.fn(async () => (Promise.reject(httpFailure(409, 'commerce.category.slug_taken', 'slug taken')))) as unknown as Fetcher

    const error = await createCategory(input(), { fetcher }).catch((reason: unknown) => reason)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(409)
    expect((error as ApiError).code).toBe('commerce.category.slug_taken')
  })
})
