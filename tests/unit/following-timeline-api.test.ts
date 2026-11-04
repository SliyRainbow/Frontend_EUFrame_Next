/**
 * 关注动态的传输契约。
 *
 * 钉住：作品走的是和内容频道同一个映射（换成第二份映射就会在这里红）；
 * 查看者的点赞/收藏状态原样带进模型；帖子的配图、封面、头像在进模型前过白名单；
 * kind 与载荷对不上的条目被丢掉而不是渲染成半张空卡；筛选、游标与页大小原样进 query。
 */
import { fetchFollowingTimeline, fetchSuggestedCreators } from '../../app/features/feed/api/following-timeline'
import type { Fetcher } from '../../app/services/http'

function recordingFetcher<T>(data: T) {
  const calls: Array<{ url: string; options: { query?: Record<string, unknown> } }> = []
  const fetcher = vi.fn(async (url: string, options: unknown) => {
    calls.push({ url, options: options as { query?: Record<string, unknown> } })
    return { code: 200, data }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

const apiContent = {
  id: 42,
  authorId: 7,
  type: 'VIDEO' as const,
  title: '新片',
  summary: '简介',
  cover: { id: 9, url: 'https://cdn.example/cover.jpg', width: 1920, height: 1080 },
  author: { id: 7, displayName: '小明', avatarUrl: 'https://cdn.example/a.png' },
  stats: { views: 12, likes: 3, comments: 1, favorites: 2 },
  publishedAt: '2026-09-20T08:00:00Z',
  tags: ['测试'],
  preview: { kind: 'VIDEO' as const, durationMs: 1000 }
}

const apiTopic = {
  id: '77',
  boardSlug: 'water',
  boardName: '灌水区',
  type: 'QUESTION' as const,
  solved: false,
  title: '求助',
  excerpt: '正文摘要',
  images: ['https://cdn.example/1.png', 'javascript:alert(1)', '/api/uploads/2.png'],
  previewWithheld: false,
  coverImage: 'javascript:alert(2)',
  viewAccess: 'PUBLIC' as const,
  author: { id: '7', displayName: '小明', avatarUrl: 'javascript:alert(3)' },
  labels: [{ id: '3', kind: 'TOPIC' as const, name: '新人' }],
  viewCount: 5,
  replyCount: 2,
  favoriteCount: 0,
  publishedAt: '2026-09-20T07:00:00Z'
}

describe('following timeline api', () => {
  it('maps works through the shared content-card mapper and carries the viewer state', async () => {
    const { calls, fetcher } = recordingFetcher({
      items: [
        { kind: 'CONTENT', publishedAt: apiContent.publishedAt, content: apiContent, topic: null, liked: true, favorited: false },
        { kind: 'FORUM_TOPIC', publishedAt: apiTopic.publishedAt, content: null, topic: apiTopic, liked: false, favorited: true }
      ],
      nextCursor: 'next',
      hasMore: true,
      followingAnyone: true
    })

    const page = await fetchFollowingTimeline({ cursor: 'here', size: 20, filter: 'ALL' }, { fetcher })

    expect(calls[0]?.url).toBe('/api/feed/following')
    // 「全部」不带 source，后端按不筛选处理
    expect(calls[0]?.options.query).toEqual({ cursor: 'here', size: 20, source: undefined, author: undefined })
    expect(page).toMatchObject({ nextCursor: 'next', hasMore: true, followingAnyone: true })
    expect(page.items[0]).toMatchObject({ kind: 'CONTENT', liked: true })
    // 数字 id 归一成字符串、封面走 safeImageUrl——都是内容卡片映射里的既有行为
    expect(page.items[0]).toHaveProperty('content.id', '42')
    expect(page.items[0]).toHaveProperty('content.coverUrl', 'https://cdn.example/cover.jpg')
    expect(page.items[1]).toMatchObject({ kind: 'FORUM_TOPIC', favorited: true })
  })

  it('filters unsafe topic image, cover and avatar addresses before they reach the model', async () => {
    const { fetcher } = recordingFetcher({
      items: [{ kind: 'FORUM_TOPIC', publishedAt: apiTopic.publishedAt, content: null, topic: apiTopic }],
      nextCursor: null,
      hasMore: false,
      followingAnyone: true
    })

    const [entry] = (await fetchFollowingTimeline({}, { fetcher })).items

    expect(entry).toHaveProperty('topic.images', ['https://cdn.example/1.png', '/api/uploads/2.png'])
    expect(entry).toHaveProperty('topic.coverImage', '')
    expect(entry).toHaveProperty('topic.author.avatarUrl', '')
    // 状态字段缺失按「没赞、没收藏」处理，不让 undefined 流进按钮的 aria-pressed
    expect(entry).toMatchObject({ favorited: false })
  })

  it('asks for a single source when a filter is chosen', async () => {
    const { calls, fetcher } = recordingFetcher({ items: [], nextCursor: null, hasMore: false, followingAnyone: true })

    await fetchFollowingTimeline({ filter: 'FORUM_TOPIC' }, { fetcher })

    expect(calls[0]?.options.query).toMatchObject({ source: 'FORUM_TOPIC' })
  })

  it('asks for one followed author when a person is chosen, alongside the source', async () => {
    const { fetcher, calls } = recordingFetcher({ items: [], nextCursor: null, hasMore: false, followingAnyone: true })

    await fetchFollowingTimeline({ filter: 'CONTENT', authorId: '8' }, { fetcher })

    expect(calls[0]?.options.query).toMatchObject({ source: 'CONTENT', author: '8' })
  })

  it('drops entries whose payload does not match their kind', async () => {
    const { fetcher } = recordingFetcher({
      items: [
        { kind: 'CONTENT', publishedAt: '2026-09-20T08:00:00Z', content: null, topic: null },
        { kind: 'FORUM_TOPIC', publishedAt: '2026-09-20T07:00:00Z', content: null, topic: null },
        { kind: 'SOMETHING_NEW', publishedAt: '2026-09-20T06:00:00Z', content: null, topic: null },
        { kind: 'FORUM_TOPIC', publishedAt: apiTopic.publishedAt, content: null, topic: apiTopic }
      ],
      nextCursor: null,
      hasMore: false,
      followingAnyone: true
    })

    const page = await fetchFollowingTimeline({}, { fetcher })

    expect(page.items).toHaveLength(1)
    expect(page.items[0]).toHaveProperty('topic.id', '77')
  })

  it('survives an empty envelope without inventing pagination', async () => {
    const { fetcher } = recordingFetcher(null)

    expect(await fetchFollowingTimeline({}, { fetcher }))
      .toEqual({ items: [], nextCursor: null, hasMore: false, followingAnyone: false })
  })

  it('returns an empty creator list rather than null', async () => {
    const { calls, fetcher } = recordingFetcher(null)

    expect(await fetchSuggestedCreators({ size: 6 }, { fetcher })).toEqual([])
    expect(calls[0]?.url).toBe('/api/feed/following/suggested-creators')
    expect(calls[0]?.options.query).toEqual({ size: 6 })
  })
})
