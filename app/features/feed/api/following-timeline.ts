import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { safeImageUrl } from '../../../utils/safe-url'
import { mapContentFeedItem, type ApiFeedItem } from '../../content/api/content-feed'
import type {
  FollowingEntry,
  FollowingFilter,
  FollowingTimelinePage,
  FollowingTopicItem,
  SuggestedCreator
} from '../model/following-timeline'

/**
 * 首页「关注」频道接口。整段要求登录：动态与推荐都按查看者的关注关系计算，
 * 游客没有可看的东西，后端也会拒绝。
 */
const BASE_PATH = '/api/feed/following'

interface ApiFollowingEntry {
  kind: 'CONTENT' | 'FORUM_TOPIC'
  publishedAt: string
  content: ApiFeedItem | null
  topic: FollowingTopicItem | null
  liked?: boolean
  favorited?: boolean
}

interface ApiFollowingPage {
  items: ApiFollowingEntry[] | null
  nextCursor: string | null
  hasMore: boolean
  followingAnyone: boolean
}

export interface FollowingTimelineRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

/** 图片地址在进模型之前就过一遍白名单，组件拿到的就是能直接绑 :src 的东西。 */
function mapTopic(topic: FollowingTopicItem): FollowingTopicItem {
  return {
    ...topic,
    images: (topic.images ?? []).map(image => safeImageUrl(image)).filter((image): image is string => Boolean(image)),
    previewWithheld: Boolean(topic.previewWithheld),
    coverImage: safeImageUrl(topic.coverImage) ?? '',
    author: { ...topic.author, avatarUrl: safeImageUrl(topic.author?.avatarUrl) ?? '' },
    labels: topic.labels ?? []
  }
}

/** kind 与载荷对不上的条目直接丢掉：宁可少一张卡，也不要渲染出半张空卡。 */
function mapEntry(entry: ApiFollowingEntry): FollowingEntry | null {
  if (entry.kind === 'CONTENT') {
    return entry.content
      ? { kind: 'CONTENT', publishedAt: entry.publishedAt, content: mapContentFeedItem(entry.content), liked: Boolean(entry.liked) }
      : null
  }
  if (entry.kind === 'FORUM_TOPIC') {
    return entry.topic
      ? { kind: 'FORUM_TOPIC', publishedAt: entry.publishedAt, topic: mapTopic(entry.topic), favorited: Boolean(entry.favorited) }
      : null
  }
  return null
}

export async function fetchFollowingTimeline(
  request: { cursor?: string | null, size?: number, filter?: FollowingFilter, authorId?: string | null } = {},
  options: FollowingTimelineRequestOptions = {}
): Promise<FollowingTimelinePage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<ApiFollowingPage>(BASE_PATH, buildOptions({
      apiBase: options.apiBase,
      query: {
        cursor: request.cursor ?? undefined,
        size: request.size,
        source: request.filter && request.filter !== 'ALL' ? request.filter : undefined,
        author: request.authorId ?? undefined
      },
      signal: options.signal
    })),
    'api.feed.fetchFollowingTimeline'
  )
  return {
    items: (page?.items ?? []).map(mapEntry).filter((entry): entry is FollowingEntry => entry !== null),
    nextCursor: page?.nextCursor ?? null,
    hasMore: Boolean(page?.hasMore),
    followingAnyone: Boolean(page?.followingAnyone)
  }
}

export async function fetchSuggestedCreators(
  request: { size?: number } = {},
  options: FollowingTimelineRequestOptions = {}
): Promise<SuggestedCreator[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const creators = await unwrap(
    () => fetcher<SuggestedCreator[] | null>(`${BASE_PATH}/suggested-creators`, buildOptions({
      apiBase: options.apiBase,
      query: { size: request.size },
      signal: options.signal
    })),
    'api.feed.fetchSuggestedCreators'
  )
  return creators ?? []
}
