/**
 * 分区顶部 Hero 板块编辑精选与推荐语编排 API。
 *
 * 按内容分区整组读取与保存，携带分区级乐观锁版本号防止并发覆盖；
 * 64 位作品 ID 全程以字符串传输，避免 JavaScript Number 精度截断。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import type { ArticleStatus, ArticleVisibility, ContentArticleDetail } from '../model/content-article'
import type { ContentType } from './content-taxonomy'

export const HERO_PICK_CHANNELS: readonly ContentType[] = [
  'VIDEO',
  'MUSIC',
  'GALLERY',
  'LITERATURE',
  'GAME'
] as const

export const MAX_CHANNEL_HERO_PICKS = 12
export const MAX_HERO_RECOMMENDATION_LENGTH = 300

export interface ChannelHeroPickItem {
  position: number
  articleId: string
  title: string
  summary: string
  coverUrl: string | null
  authorId: string
  authorUsername: string
  authorNickname: string | null
  status: ArticleStatus
  visibility: ArticleVisibility
  rating: ContentArticleDetail['rating']
  available: boolean
  recommendation: string
}

export interface ChannelHeroPicksData {
  type: ContentType
  heroSlotCount: number
  version: number
  items: ChannelHeroPickItem[]
}

export interface ChannelHeroPickWriteItem {
  articleId: string
  recommendation: string
}

export interface ChannelHeroPicksWritePayload {
  version: number
  items: ChannelHeroPickWriteItem[]
}

export interface ChannelHeroPicksApiOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

interface WirePickItem extends Omit<ChannelHeroPickItem, 'articleId' | 'authorId'> {
  articleId: ApiId
  authorId: ApiId
}

interface WireChannelPicks extends Omit<ChannelHeroPicksData, 'items'> {
  items: WirePickItem[]
}

const ENDPOINT = '/api/v1/admin/content/highlights'

function mapChannelPicks(raw: WireChannelPicks): ChannelHeroPicksData {
  return {
    type: raw.type,
    heroSlotCount: raw.heroSlotCount,
    version: raw.version,
    items: (raw.items ?? []).map((item, index) => ({
      ...item,
      position: item.position ?? index + 1,
      articleId: normalizeId(item.articleId, 'article id'),
      authorId: normalizeId(item.authorId, 'author id'),
      summary: item.summary ?? '',
      coverUrl: item.coverUrl ?? null,
      authorNickname: item.authorNickname ?? null,
      recommendation: item.recommendation ?? ''
    }))
  }
}

export async function fetchChannelHeroPicks(
  type: ContentType,
  options: ChannelHeroPicksApiOptions = {}
): Promise<ChannelHeroPicksData> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const data = await unwrap(
    () => fetcher<WireChannelPicks>(ENDPOINT, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { type }
    })),
    'api.admin.fetchChannelHeroPicks'
  )
  return mapChannelPicks(data)
}

export async function saveChannelHeroPicks(
  type: ContentType,
  payload: ChannelHeroPicksWritePayload,
  options: ChannelHeroPicksApiOptions = {}
): Promise<ChannelHeroPicksData> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const body = {
    version: payload.version,
    items: payload.items.map(item => ({
      articleId: normalizeId(item.articleId, 'article id'),
      recommendation: item.recommendation
    }))
  }
  const data = await unwrap(
    () => fetcher<WireChannelPicks>(ENDPOINT, {
      ...buildOptions({
        apiBase: options.apiBase,
        signal: options.signal,
        query: { type }
      }),
      method: 'PUT',
      body
    }),
    'api.admin.saveChannelHeroPicks'
  )
  return mapChannelPicks(data)
}
