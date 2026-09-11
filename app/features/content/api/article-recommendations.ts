import type { RecommendableContentType, ContentRecommendationItem } from '../../../types/content'
import type { ContentFeedItem, ContentFeedType } from '../model/content-feed'
import { fetchContentFeed, type ContentFeedFetcher } from './content-feed'
import { mapContentToRecommendation } from '../presentation/content-feed-mappers'

export interface FetchArticleRecommendationsOptions {
  currentId: string | number
  currentType: RecommendableContentType
  size?: number
  apiBase?: string
  fetcher?: ContentFeedFetcher
}

const DEFAULT_SIZE = 8

function appendUnique(
  target: ContentRecommendationItem[],
  seen: Set<string>,
  contents: ContentFeedItem[],
  limit: number,
  currentId: string
) {
  for (const content of contents) {
    if (target.length >= limit) break
    if (String(content.id) === currentId) continue
    const item = mapContentToRecommendation(content)
    if (!item) continue
    const key = `${item.type}:${item.id}`
    if (seen.has(key)) continue
    seen.add(key)
    target.push(item)
  }
}

/**
 * Unified recommendations for content detail pages (Video, Music, Gallery, etc.).
 */
export async function fetchArticleRecommendations(
  options: FetchArticleRecommendationsOptions
): Promise<ContentRecommendationItem[]> {
  const size = Math.max(0, Math.floor(options.size ?? DEFAULT_SIZE))
  if (!size) return []

  const currentId = String(options.currentId)
  const sameTypeQuota = Math.ceil(size / 2)
  const requestSize = Math.max(size * 2, 12)
  const feed = (type?: ContentFeedType) => {
    const params = { ...(type ? { type } : {}), sort: 'popular' as const, size: requestSize, apiBase: options.apiBase }
    return fetchContentFeed(params, {}, options.fetcher)
  }

  const popular = await feed()
  const selected: ContentRecommendationItem[] = []
  const seen = new Set<string>()
  const currentFeedType = options.currentType.toLowerCase() as ContentFeedType

  // 1. 优先推荐当前同类型的热门作品
  appendUnique(selected, seen, popular.items.filter(item => item.type?.toUpperCase() === options.currentType), sameTypeQuota, currentId)

  if (selected.length < sameTypeQuota) {
    const page = await feed(currentFeedType)
    appendUnique(selected, seen, page.items, sameTypeQuota, currentId)
  }

  // 2. 补充全局热门推荐
  appendUnique(selected, seen, popular.items, size, currentId)

  // 全局热门流可能没有覆盖足够的其它类型（例如某个类型刚上线，或当前页已过滤掉
  // 大量重复项）。按固定顺序补齐其它可推荐类型，仍然受同一个总数量上限约束。
  if (selected.length < size) {
    const otherTypes = (['VIDEO', 'MUSIC', 'GALLERY'] as const)
      .filter(type => type !== options.currentType)
    for (const type of otherTypes) {
      if (selected.length >= size) break
      const page = await feed(type.toLowerCase() as ContentFeedType)
      appendUnique(selected, seen, page.items, size, currentId)
    }
  }

  return selected.slice(0, size)
}
