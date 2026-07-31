import { fetchContentFeed, type ContentFeedFetcher } from './content-feed'
import type { ContentFeedItem, ContentFeedType } from '../model/content-feed'

export interface ContentDiscoveryRequest {
  type?: ContentFeedType
  size?: number
  apiBase?: string
}

export async function fetchDiscoveryContent(
  request: ContentDiscoveryRequest,
  fetcher?: ContentFeedFetcher
): Promise<ContentFeedItem[]> {
  const size = Math.max(1, Math.min(request.size ?? 12, 50))
  const page = await fetchContentFeed({
    type: request.type,
    sort: 'popular',
    size,
    apiBase: request.apiBase
  }, {}, fetcher)
  return shuffled(page.items).slice(0, size)
}

function shuffled<T>(items: T[]): T[] {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1))
    ;[result[index], result[target]] = [result[target]!, result[index]!]
  }
  return result
}
