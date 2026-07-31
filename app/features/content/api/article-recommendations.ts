import type { RecommendableContentType, ContentRecommendationItem } from '../../../types/content'
import { fetchContentFeed, type ContentFeedFetcher } from './content-feed'
import { mapContentToRecommendation } from '../presentation/content-feed-mappers'
import type { ContentFeedItem } from '../model/content-feed'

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
 * Unified recommendations for content detail pages.
 *
 * Start with the site-wide popular feed, reserve half of the requested slots for
 * the current content type, then fetch VIDEO/MUSIC feeds only when their quota
 * cannot be satisfied. Errors intentionally propagate so each detail fetcher can
 * decide whether recommendations are optional and degrade to an empty list.
 */
export async function fetchArticleRecommendations(
  options: FetchArticleRecommendationsOptions
): Promise<ContentRecommendationItem[]> {
  const size = Math.max(0, Math.floor(options.size ?? DEFAULT_SIZE))
  if (!size) return []

  const currentId = String(options.currentId)
  const sameTypeQuota = Math.ceil(size / 2)
  const otherType: RecommendableContentType = options.currentType === 'VIDEO' ? 'MUSIC' : 'VIDEO'
  const requestSize = Math.max(size * 2, 12)
  const feed = (type?: RecommendableContentType) => {
    const params = { ...(type ? { type: type.toLowerCase() as 'video' | 'music' } : {}), sort: 'popular' as const, size: requestSize, apiBase: options.apiBase }
    return fetchContentFeed(params, {}, options.fetcher)
  }

  const popular = await feed()
  const popularItems = popular.items.filter(item => {
    const type = item.type?.toUpperCase()
    return type === 'VIDEO' || type === 'MUSIC'
  })

  const selected: ContentRecommendationItem[] = []
  const seen = new Set<string>()
  appendUnique(selected, seen, popularItems.filter(item => item.type?.toUpperCase() === options.currentType), sameTypeQuota, currentId)

  if (selected.length < sameTypeQuota) {
    const page = await feed(options.currentType)
    appendUnique(selected, seen, page.items, sameTypeQuota, currentId)
  }

  appendUnique(selected, seen, popularItems, size, currentId)

  if (selected.length < size) {
    const page = await feed(otherType)
    appendUnique(selected, seen, page.items, size, currentId)
  }

  if (selected.length < size) {
    const page = await feed(options.currentType)
    appendUnique(selected, seen, page.items, size, currentId)
  }

  return selected.slice(0, size)
}
