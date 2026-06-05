export type ResourceType = 'video' | 'music' | 'literature' | 'gallery' | 'game'
export type ResourceSort = 'latest' | 'popular'

import type { ApiResult } from '../http'
export type { ApiResult }

export interface ResourceListDTO {
  id: number
  authorId: number | null
  title: string
  coverUrl: string | null
  summary: string | null
  type: string
  viewCount: number | null
  likeCount: number | null
  price: number | string | null
  createdAt: string | null
  authorNickname: string | null
  authorAvatar: string | null
  extraAttrs: Record<string, unknown> | null
  tags: string[] | null
}

export interface CursorPageDTO<T> {
  items: T[]
  nextCursor: string | null
  hasMore: boolean
  size: number
}

export interface ResourceFeedParams {
  type?: ResourceType
  sort?: ResourceSort
  cursor?: string
  size?: number
}

export interface ResourceFeedRequest extends ResourceFeedParams {
  apiBase?: string
}

export interface ResourceFeedFetchOptions {
  query: ResourceFeedParams
  baseURL?: string
}

export type ResourceFeedFetcher = (url: string, options: ResourceFeedFetchOptions) => Promise<ApiResult<CursorPageDTO<ResourceListDTO>>>

function getDefaultFetcher(): ResourceFeedFetcher {
  const fetcher = (globalThis as { $fetch?: ResourceFeedFetcher }).$fetch
  if (!fetcher) {
    throw new Error('Nuxt $fetch is not available')
  }
  return fetcher
}

function createQuery(params: ResourceFeedRequest): ResourceFeedParams {
  return Object.fromEntries(
    Object.entries({
      type: params.type,
      sort: params.sort,
      cursor: params.cursor,
      size: params.size
    }).filter(([, value]) => value !== undefined)
  ) as ResourceFeedParams
}

export async function fetchResourceFeed(params: ResourceFeedRequest, fetcher = getDefaultFetcher(), apiBase = params.apiBase): Promise<CursorPageDTO<ResourceListDTO>> {
  const query = createQuery(params)
  const options: ResourceFeedFetchOptions = apiBase ? { baseURL: apiBase, query } : { query }
  // ⚠️ 临时调试：人为加 1500ms 延迟，让首屏 / loadMore 的骨架屏可见。
  // 验证完毕后必须删除这一行——线上不能带这个。
  await new Promise(r => setTimeout(r, 1500))
  const result = await fetcher('/api/content/resources', options)
  if (result.code !== 200) {
    throw new Error(result.message || '资源列表加载失败')
  }
  return result.data
}
