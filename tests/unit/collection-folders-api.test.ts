import { describe, expect, it, vi } from 'vitest'
import {
  addArticleToCollection,
  createCollectionFolder,
  deleteCollectionFolder,
  fetchArticleCollectionMembership,
  fetchMyCollectionFolders,
  fetchUserCollectionFolders,
  removeArticleFromCollection,
  updateCollectionFolder
} from '../../app/features/content/api/collectionFolders'
import { fetchUserFavorites } from '../../app/features/content/api/userContent'

describe('collection folders API', () => {
  it('lists current user folders and normalizes 64-bit IDs as strings', async () => {
    const fetcher = vi.fn(async () => ({
      data: [
        {
          id: '9007199254740998',
          name: '默认收藏夹',
          description: null,
          visibility: 'PUBLIC',
          isDefault: true,
          itemCount: 3,
          createdAt: '2026-09-01T00:00:00Z',
          updatedAt: '2026-09-01T00:00:00Z'
        },
        {
          id: 42,
          name: '私密参考',
          description: '画师设定参考',
          visibility: 'PRIVATE',
          isDefault: false,
          itemCount: 5,
          createdAt: '2026-09-02T00:00:00Z',
          updatedAt: '2026-09-03T00:00:00Z'
        }
      ]
    }))

    const folders = await fetchMyCollectionFolders({ fetcher: fetcher as never })
    expect(fetcher).toHaveBeenCalledWith('/api/v1/collections', expect.any(Object))
    expect(folders).toEqual([
      {
        id: '9007199254740998',
        name: '默认收藏夹',
        description: null,
        visibility: 'PUBLIC',
        isDefault: true,
        itemCount: 3,
        createdAt: '2026-09-01T00:00:00Z',
        updatedAt: '2026-09-01T00:00:00Z'
      },
      {
        id: '42',
        name: '私密参考',
        description: '画师设定参考',
        visibility: 'PRIVATE',
        isDefault: false,
        itemCount: 5,
        createdAt: '2026-09-02T00:00:00Z',
        updatedAt: '2026-09-03T00:00:00Z'
      }
    ])
  })

  it('lists visible folders for a target user', async () => {
    const fetcher = vi.fn(async () => ({
      data: [
        {
          id: '101',
          name: '精选音乐',
          description: '公开歌单',
          visibility: 'PUBLIC',
          isDefault: false,
          itemCount: 2,
          createdAt: '2026-09-01T00:00:00Z',
          updatedAt: '2026-09-01T00:00:00Z'
        }
      ]
    }))

    const folders = await fetchUserCollectionFolders('7', { fetcher: fetcher as never })
    expect(fetcher).toHaveBeenCalledWith('/api/v1/users/7/collections', expect.any(Object))
    expect(folders).toHaveLength(1)
    expect(folders[0]?.name).toBe('精选音乐')
  })

  it('creates, updates, and deletes folders using the documented HTTP methods and payloads', async () => {
    const fetcher = vi.fn(async (url: string, options?: { method?: string; body?: unknown }) => {
      if (options?.method === 'POST') {
        return {
          data: {
            id: '200',
            name: '新收藏夹',
            description: '说明',
            visibility: 'PRIVATE',
            isDefault: false,
            itemCount: 0,
            createdAt: '2026-09-05T00:00:00Z',
            updatedAt: '2026-09-05T00:00:00Z'
          }
        }
      }
      if (options?.method === 'PATCH') {
        return {
          data: {
            id: '200',
            name: '重命名收藏夹',
            description: '更新说明',
            visibility: 'PUBLIC',
            isDefault: false,
            itemCount: 0,
            createdAt: '2026-09-05T00:00:00Z',
            updatedAt: '2026-09-06T00:00:00Z'
          }
        }
      }
      if (options?.method === 'DELETE') return { data: true }
      throw new Error(`unexpected ${url}`)
    })

    const created = await createCollectionFolder(
      { name: '  新收藏夹  ', description: '说明', visibility: 'PRIVATE' },
      { fetcher: fetcher as never }
    )
    expect(created.id).toBe('200')
    expect(fetcher.mock.calls[0]?.[0]).toBe('/api/v1/collections')
    expect(fetcher.mock.calls[0]?.[1]).toMatchObject({
      method: 'POST',
      body: { name: '新收藏夹', description: '说明', visibility: 'PRIVATE' }
    })

    const updated = await updateCollectionFolder(
      '200',
      { name: ' 重命名收藏夹 ', description: '更新说明', visibility: 'PUBLIC' },
      { fetcher: fetcher as never }
    )
    expect(updated.visibility).toBe('PUBLIC')
    expect(fetcher.mock.calls[1]?.[0]).toBe('/api/v1/collections/200')
    expect(fetcher.mock.calls[1]?.[1]).toMatchObject({
      method: 'PATCH',
      body: { name: '重命名收藏夹', description: '更新说明', visibility: 'PUBLIC' }
    })

    await expect(deleteCollectionFolder('200', { fetcher: fetcher as never })).resolves.toBe(true)
    expect(fetcher.mock.calls[2]?.[0]).toBe('/api/v1/collections/200')
    expect(fetcher.mock.calls[2]?.[1]).toMatchObject({ method: 'DELETE' })
  })

  it('adds/removes articles in specific folders and reads article membership', async () => {
    const fetcher = vi.fn(async (url: string, options?: { method?: string }) => {
      if (url === '/api/v1/collections/articles/55') {
        return { data: { collected: true, collectionIds: [10, '9007199254740999'] } }
      }
      return { data: options?.method === 'PUT' }
    })

    await expect(addArticleToCollection('10', '55', { fetcher: fetcher as never })).resolves.toBe(true)
    await expect(removeArticleFromCollection('10', '55', { fetcher: fetcher as never })).resolves.toBe(false)
    await expect(fetchArticleCollectionMembership('55', { fetcher: fetcher as never })).resolves.toEqual({
      collected: true,
      collectionIds: ['10', '9007199254740999']
    })

    expect(fetcher.mock.calls[0]?.[0]).toBe('/api/v1/collections/10/articles/55')
    expect(fetcher.mock.calls[0]?.[1]).toMatchObject({ method: 'PUT' })
    expect(fetcher.mock.calls[1]?.[0]).toBe('/api/v1/collections/10/articles/55')
    expect(fetcher.mock.calls[1]?.[1]).toMatchObject({ method: 'DELETE' })
  })

  it('forwards optional collectionId query parameter in fetchUserFavorites', async () => {
    const fetcher = vi.fn(async () => ({
      data: { content: [], totalElements: 0, totalPages: 0, number: 0, size: 20 }
    }))

    await fetchUserFavorites('7', { page: 1, size: 20, collectionId: '42' }, { fetcher: fetcher as never })
    expect(fetcher).toHaveBeenCalledWith(
      '/api/v1/collections/users/7/articles',
      expect.objectContaining({
        query: { page: 1, size: 20, collectionId: '42' }
      })
    )

    await fetchUserFavorites('7', { page: 1, size: 20 }, { fetcher: fetcher as never })
    expect(fetcher).toHaveBeenLastCalledWith(
      '/api/v1/collections/users/7/articles',
      expect.objectContaining({
        query: { page: 1, size: 20 }
      })
    )
  })

  it('forwards optional type and trimmed/clamped keyword query parameters in fetchUserFavorites', async () => {
    const fetcher = vi.fn(async () => ({
      data: { content: [], totalElements: 0, totalPages: 0, number: 0, size: 20 }
    }))

    await fetchUserFavorites(
      '7',
      { page: 1, size: 20, collectionId: '42', type: 'MUSIC', keyword: '  同人音乐  ' },
      { fetcher: fetcher as never }
    )
    expect(fetcher).toHaveBeenCalledWith(
      '/api/v1/collections/users/7/articles',
      expect.objectContaining({
        query: { page: 1, size: 20, collectionId: '42', type: 'MUSIC', keyword: '同人音乐' }
      })
    )

    // 'ALL' type and blank keyword are omitted
    await fetchUserFavorites(
      '7',
      { page: 1, size: 20, type: 'ALL', keyword: '   ' },
      { fetcher: fetcher as never }
    )
    expect(fetcher).toHaveBeenLastCalledWith(
      '/api/v1/collections/users/7/articles',
      expect.objectContaining({
        query: { page: 1, size: 20 }
      })
    )

    // Keyword longer than 100 characters is clamped
    const longKeyword = 'a'.repeat(120)
    await fetchUserFavorites(
      '7',
      { page: 1, size: 20, keyword: longKeyword },
      { fetcher: fetcher as never }
    )
    expect(fetcher).toHaveBeenLastCalledWith(
      '/api/v1/collections/users/7/articles',
      expect.objectContaining({
        query: { page: 1, size: 20, keyword: 'a'.repeat(100) }
      })
    )
  })
})
