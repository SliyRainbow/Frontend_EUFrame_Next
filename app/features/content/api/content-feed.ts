import { safeImageUrl } from '../../../utils/safe-url'
import type {
  ApiResult,
  ContentFeedPreview,
  CursorPageDTO,
  ContentFeedFetchOptions,
  ContentFeedRequest,
  ContentFeedRequestContext,
  ContentFeedItem
} from '../model/content-feed'

export interface ApiFeedItem {
  id: string | number
  authorId: string | number
  type: 'VIDEO' | 'MUSIC' | 'LITERATURE' | 'GALLERY' | 'GAME'
  title: string
  summary: string
  cover: { id: string | number; url: string; width: number | null; height: number | null } | null
  author: { id: string | number; displayName: string; avatarUrl: string | null } | null
  stats: { views: number; likes: number; comments: number; favorites: number }
  publishedAt: string
  tags: string[]
  preview: ContentFeedPreview
}

export interface ApiFeedPage {
  items: ApiFeedItem[]
  nextCursor: string | null
  hasMore: boolean
  size: number
}

export type ContentFeedFetcher = (url: string, options: ContentFeedFetchOptions) => Promise<ApiResult<ApiFeedPage>>

function defaultFetcher(): ContentFeedFetcher {
  const fetcher = (globalThis as { $fetch?: ContentFeedFetcher }).$fetch
  if (!fetcher) throw new Error('Nuxt $fetch is not available')
  return fetcher
}

function imageDimension(value: number | null | undefined): number | null {
  const dimension = Number(value)
  return Number.isInteger(dimension) && dimension > 0 ? dimension : null
}

/** 卡片投影的唯一入口：频道 feed 与关注动态共用同一份后端契约，映射也只该有一份。 */
export function mapContentFeedItem(item: ApiFeedItem): ContentFeedItem {
  return {
    id: String(item.id),
    authorId: item.author?.id == null ? String(item.authorId) : String(item.author.id),
    title: item.title,
    coverUrl: safeImageUrl(item.cover?.url),
    coverWidth: imageDimension(item.cover?.width),
    coverHeight: imageDimension(item.cover?.height),
    summary: item.summary || null,
    type: item.type,
    viewCount: Math.max(0, Number(item.stats?.views) || 0),
    likeCount: Math.max(0, Number(item.stats?.likes) || 0),
    commentCount: Math.max(0, Number(item.stats?.comments) || 0),
    favoriteCount: Math.max(0, Number(item.stats?.favorites) || 0),
    createdAt: item.publishedAt,
    authorNickname: item.author?.displayName ?? null,
    authorAvatar: safeImageUrl(item.author?.avatarUrl),
    tags: [...(item.tags ?? [])],
    preview: item.preview
  }
}

export async function fetchContentFeed(
  params: ContentFeedRequest,
  context: ContentFeedRequestContext = {},
  fetcher: ContentFeedFetcher = defaultFetcher()
): Promise<CursorPageDTO<ContentFeedItem>> {
  const query = Object.fromEntries(Object.entries({
    type: params.type,
    sort: params.sort,
    cursor: params.cursor,
    size: params.size,
    category: params.category,
    seed: params.seed
  }).filter(([, value]) => value !== undefined))
  const options: ContentFeedFetchOptions = params.apiBase
    ? { baseURL: params.apiBase, query }
    : { query }
  if (context.signal) options.signal = context.signal
  const result = await fetcher('/api/content/feed', options)
  if (result.code !== 200) throw new Error(result.message || '内容列表加载失败')
  return {
    items: (result.data?.items ?? []).map(mapContentFeedItem),
    nextCursor: result.data?.nextCursor ?? null,
    hasMore: Boolean(result.data?.hasMore),
    size: result.data?.size ?? params.size ?? 20
  }
}
