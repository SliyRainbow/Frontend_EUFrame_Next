/**
 * 「换一换」：在热度前列里按名次加权随机抽一批（服务端按种子打乱，名次越前越可能靠前）。
 *
 * 以前是取热门第一页再在浏览器里打乱——换来换去还是那 20 条。现在每次换一个种子，
 * 抽样池是热度前 300 篇；同一个种子得到同一个顺序，所以分页的 feed 可以接着往下翻
 * （见 useContentFeed 的 reshuffle）。分级门禁照常由服务端按查看者处理。
 */
import { fetchContentFeed, type ContentFeedFetcher } from './content-feed'
import { randomFeedSeed, type ContentFeedItem, type ContentFeedType } from '../model/content-feed'

export interface ContentDiscoveryRequest {
  type?: ContentFeedType
  size?: number
  apiBase?: string
}

/** 抽一批放进货架（不翻页）；需要接着往下翻的场景用 feed 的 reshuffle()。 */
export async function fetchDiscoveryContent(
  request: ContentDiscoveryRequest,
  fetcher?: ContentFeedFetcher
): Promise<ContentFeedItem[]> {
  const size = Math.max(1, Math.min(request.size ?? 12, 50))
  const page = await fetchContentFeed({
    type: request.type,
    sort: 'trending',
    size,
    seed: randomFeedSeed(),
    apiBase: request.apiBase
  }, {}, fetcher)
  return page.items
}
