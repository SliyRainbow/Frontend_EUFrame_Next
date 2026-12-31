/**
 * 关注动态的状态层。
 *
 * 这份数据整份因人而异，所以最要紧的两条都在这里钉住：
 * 一是**换账号必须整份作废**（快照带 sessionKey，不匹配就当没有），
 * 二是在途请求返回得比切换晚时不能把上一个人的动态写进新会话。
 * 其余是翻页的常规约束：并发去重、追加去重、游标错位时丢弃。
 */
import { nextTick, type Ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useFollowingTimeline } from '../../app/composables/feed/useFollowingTimeline'
import type { FollowingAuthor, FollowingEntry, FollowingTimelinePage, SuggestedCreator } from '../../app/features/discovery/model/followingTimeline'

// 工厂里再 import vue：vi.mock 会被提升到 import 之前，模块作用域的 ref 那时还取不到
vi.mock('../../app/composables/auth/useAuthSession', async () => {
  const { ref } = await import('vue')
  const session = { isAuthenticated: ref(true), sessionKey: ref('1:7:USER') }
  return { useAuthSession: () => session }
})

type SessionStub = { isAuthenticated: Ref<boolean>, sessionKey: Ref<string> }
const session = useAuthSession() as unknown as SessionStub

function contentEntry(id: string, likeCount = 0): FollowingEntry {
  return {
    kind: 'CONTENT',
    publishedAt: '2026-09-20T08:00:00Z',
    content: {
      id,
      authorId: '7',
      title: `作品 ${id}`,
      coverUrl: null,
      summary: null,
      type: 'VIDEO',
      viewCount: 0,
      likeCount,
      commentCount: 0,
      favoriteCount: 0,
      createdAt: '2026-09-20T08:00:00Z',
      authorNickname: '小明',
      authorAvatar: null,
      tags: []
    },
    liked: false
  }
}

function page(items: FollowingEntry[], overrides: Partial<FollowingTimelinePage> = {}): FollowingTimelinePage {
  return { items, nextCursor: null, hasMore: false, followingAnyone: true, ...overrides }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

describe('useFollowingTimeline', () => {
  // 每个用例一个新会话：useState 桩件会从 payload 恢复上一个用例的快照，
  // 换个 sessionKey 正好让它按生产语义作废——顺带也证明了作废确实生效
  let account = 0

  beforeEach(() => {
    resetNuxtImportMocks()
    session.isAuthenticated.value = true
    session.sessionKey.value = `${++account}:7:USER`
  })

  it('loads once and serves the cached snapshot to later callers', async () => {
    const loadPage = vi.fn(async () => page([contentEntry('1')], { nextCursor: 'c1', hasMore: true }))
    const timeline = useFollowingTimeline({ loadPage })

    await Promise.all([timeline.ensureLoaded(), timeline.ensureLoaded()])
    await timeline.ensureLoaded()

    expect(loadPage).toHaveBeenCalledTimes(1)
    expect(loadPage).toHaveBeenCalledWith(null, 'ALL', null)
    expect(timeline.items.value).toHaveLength(1)
    expect(timeline.hasMore.value).toBe(true)
    expect(timeline.followingAnyone.value).toBe(true)
    expect(timeline.loaded.value).toBe(true)
  })

  it('does not reach for the network when nobody is signed in', async () => {
    session.isAuthenticated.value = false
    const loadPage = vi.fn(async () => page([]))
    const timeline = useFollowingTimeline({ loadPage })

    await timeline.ensureLoaded()

    expect(loadPage).not.toHaveBeenCalled()
    expect(timeline.items.value).toEqual([])
  })

  it('discards a snapshot that belongs to the previous account', async () => {
    const timeline = useFollowingTimeline({ loadPage: async () => page([contentEntry('1')]) })
    await timeline.ensureLoaded()
    expect(timeline.items.value).toHaveLength(1)

    session.sessionKey.value = 'switched:8:USER'
    await nextTick()

    expect(timeline.items.value).toEqual([])
    expect(timeline.loaded.value).toBe(false)
  })

  it('drops a response that arrives after the account changed', async () => {
    const pending = deferred<FollowingTimelinePage>()
    const timeline = useFollowingTimeline({ loadPage: () => pending.promise })

    const request = timeline.ensureLoaded()
    session.sessionKey.value = 'switched:8:USER'
    await nextTick()
    pending.resolve(page([contentEntry('1')]))
    await request

    expect(timeline.items.value).toEqual([])
    expect(timeline.loaded.value).toBe(false)
  })

  it('appends the next page, skips duplicates and stops at the end', async () => {
    const loadPage = vi.fn(async (cursor: string | null) => (cursor === null
      ? page([contentEntry('1'), contentEntry('2')], { nextCursor: 'c1', hasMore: true })
      : page([contentEntry('2'), contentEntry('3')])))
    const timeline = useFollowingTimeline({ loadPage })

    await timeline.ensureLoaded()
    await Promise.all([timeline.loadMore(), timeline.loadMore()])

    expect(loadPage).toHaveBeenCalledTimes(2)
    expect(loadPage).toHaveBeenLastCalledWith('c1', 'ALL', null)
    expect(timeline.items.value.map(entry => entry.kind === 'CONTENT' ? entry.content.id : ''))
      .toEqual(['1', '2', '3'])
    expect(timeline.hasMore.value).toBe(false)

    await timeline.loadMore()
    expect(loadPage).toHaveBeenCalledTimes(2)
  })

  it('throws away a page whose cursor no longer matches the snapshot', async () => {
    const second = deferred<FollowingTimelinePage>()
    let firstPages = 0
    const timeline = useFollowingTimeline({
      loadPage: (cursor) => {
        if (cursor !== null) return second.promise
        firstPages += 1
        // 第二次取首页时时间线已经变了，游标也就换了一个
        return Promise.resolve(page([contentEntry('1')], { nextCursor: `c${firstPages}`, hasMore: true }))
      }
    })
    await timeline.ensureLoaded()

    const stale = timeline.loadMore()
    // 翻页在途时整份刷新：回来的那一页接的是旧游标，接不上了就得丢掉，
    // 否则中间会凭空塞进一段与新首页不连续的内容
    await timeline.refresh()
    second.resolve(page([contentEntry('2')]))
    await stale

    expect(timeline.items.value.map(entry => entry.kind === 'CONTENT' ? entry.content.id : ''))
      .toEqual(['1'])
  })

  it('keeps the latest selection when returning to an earlier filter before it loads', async () => {
    const abandoned = deferred<FollowingTimelinePage>()
    const abandonedFilter = deferred<FollowingTimelinePage>()
    const loadPage = vi.fn().mockReturnValueOnce(abandoned.promise).mockReturnValueOnce(abandonedFilter.promise)
      .mockResolvedValueOnce(page([contentEntry('3')]))
    const timeline = useFollowingTimeline({ loadPage })
    const first = timeline.ensureLoaded()
    const middle = timeline.setFilter('CONTENT')
    await timeline.setFilter('ALL')
    abandoned.resolve(page([contentEntry('1')]))
    abandonedFilter.reject(new Error('previous filter'))
    await Promise.all([first, middle])
    expect(timeline.items.value).toEqual([contentEntry('3')])
    expect(timeline.error.value).toBeNull()
  })

  it('clears pending flags on logout and ignores an older creator request after login', async () => {
    const stale = deferred<SuggestedCreator[]>()
    const fresh = deferred<SuggestedCreator[]>()
    const firstPage = deferred<FollowingTimelinePage>()
    const timeline = useFollowingTimeline({
      loadCreators: vi.fn().mockReturnValueOnce(stale.promise).mockReturnValueOnce(fresh.promise),
      loadPage: () => firstPage.promise
    })
    const oldPage = timeline.ensureLoaded()
    const oldCreators = timeline.ensureSuggestedCreators()
    session.isAuthenticated.value = false
    session.sessionKey.value = 'guest'
    expect(timeline.pending.value).toBe(false)
    expect(timeline.suggestedCreatorsPending.value).toBe(false)
    session.isAuthenticated.value = true
    session.sessionKey.value = 'new-account'
    const newCreators = timeline.ensureSuggestedCreators()
    stale.resolve([])
    firstPage.resolve(page([]))
    await Promise.all([oldPage, oldCreators])
    expect(timeline.suggestedCreatorsPending.value).toBe(true)
    fresh.resolve([])
    await newCreators
    expect(timeline.suggestedCreatorsPending.value).toBe(false)
  })

  it('keeps a failed load retryable and surfaces the error', async () => {
    const failure = new Error('boom')
    let attempt = 0
    const timeline = useFollowingTimeline({
      loadPage: async () => {
        attempt += 1
        if (attempt === 1) throw failure
        return page([contentEntry('1')])
      }
    })

    await timeline.ensureLoaded()
    expect(timeline.error.value).toBe(failure)
    expect(timeline.loaded.value).toBe(false)

    await timeline.ensureLoaded()
    expect(timeline.error.value).toBeNull()
    expect(timeline.items.value).toHaveLength(1)
  })

  it('loads suggested creators once and forgets the one just followed', async () => {
    const creators: SuggestedCreator[] = [
      { id: '10', displayName: 'A', avatarUrl: '', bio: '', level: 1, works: 2, likes: 3 },
      { id: '11', displayName: 'B', avatarUrl: '', bio: '', level: 1, works: 1, likes: 0 }
    ]
    const loadCreators = vi.fn(async () => creators)
    const timeline = useFollowingTimeline({ loadPage: async () => page([]), loadCreators })

    await timeline.ensureSuggestedCreators()
    await timeline.ensureSuggestedCreators()

    expect(loadCreators).toHaveBeenCalledTimes(1)
    timeline.dismissCreator('10')
    expect(timeline.suggestedCreators.value.map(creator => creator.id)).toEqual(['11'])
  })

  it('switching the filter starts that timeline over from the top', async () => {
    const loadPage = vi.fn(async (_cursor: string | null, filter: string) => page(
      filter === 'FORUM_TOPIC' ? [topicEntry('9')] : [contentEntry('1')]))
    const timeline = useFollowingTimeline({ loadPage })
    await timeline.ensureLoaded()

    await timeline.setFilter('FORUM_TOPIC')

    expect(loadPage).toHaveBeenLastCalledWith(null, 'FORUM_TOPIC', null)
    expect(timeline.filter.value).toBe('FORUM_TOPIC')
    expect(ids(timeline.items.value)).toEqual(['topic:9'])
    // 选中的就是当前筛选：不重复取
    await timeline.setFilter('FORUM_TOPIC')
    expect(loadPage).toHaveBeenCalledTimes(2)
  })

  it('keeps knowing that the viewer follows someone while another filter loads', async () => {
    let release!: (value: FollowingTimelinePage) => void
    const loadPage = vi.fn((_cursor: string | null, filter: string) => filter === 'FORUM_TOPIC'
      ? new Promise<FollowingTimelinePage>((resolve) => { release = resolve })
      : Promise.resolve(page([contentEntry('1')])))
    const timeline = useFollowingTimeline({ loadPage })
    // 筛选是跨会话保留的界面偏好，先明确站到「作品」上，不依赖上一个用例留下的筛选
    await timeline.setFilter('CONTENT')

    const switching = timeline.setFilter('FORUM_TOPIC')
    // 新筛选还在取：列表清空，但「关注了人」这件事不变——面板靠它决定侧栏在不在，不能跟着闪
    expect(timeline.items.value).toEqual([])
    expect(timeline.loaded.value).toBe(false)
    expect(timeline.followingAnyone.value).toBe(true)
    release(page([topicEntry('9')]))
    await switching

    expect(ids(timeline.items.value)).toEqual(['topic:9'])
  })

  it('narrows to one followed author, keeps the source filter, and goes back to everyone', async () => {
    const loadPage = vi.fn(async (_cursor: string | null, _filter: string, authorId: string | null) =>
      page(authorId === '8' ? [topicEntry('9', '8')] : [contentEntry('1'), topicEntry('9', '8')]))
    const timeline = useFollowingTimeline({ loadPage })
    await timeline.setFilter('ALL')

    await timeline.setAuthor(BOB)
    expect(loadPage).toHaveBeenLastCalledWith(null, 'ALL', '8')
    expect(timeline.author.value).toEqual(BOB)
    expect(ids(timeline.items.value)).toEqual(['topic:9'])

    // 两项筛选叠加：换来源时仍然只看 TA
    await timeline.setFilter('FORUM_TOPIC')
    expect(loadPage).toHaveBeenLastCalledWith(null, 'FORUM_TOPIC', '8')

    await timeline.setAuthor(null)
    expect(loadPage).toHaveBeenLastCalledWith(null, 'FORUM_TOPIC', null)
    expect(timeline.author.value).toBeNull()
  })

  it('pages through one author with that author still applied', async () => {
    const loadPage = vi.fn(async (cursor: string | null) => (cursor === null
      ? page([topicEntry('9', '8')], { nextCursor: 'c1', hasMore: true })
      : page([topicEntry('10', '8')])))
    const timeline = useFollowingTimeline({ loadPage })
    await timeline.setAuthor(BOB)

    await timeline.loadMore()

    expect(loadPage).toHaveBeenLastCalledWith('c1', expect.any(String), '8')
    expect(ids(timeline.items.value)).toEqual(['topic:9', 'topic:10'])
  })

  it('forgets the chosen author when the account changes, but keeps the source filter', async () => {
    const timeline = useFollowingTimeline({ loadPage: async () => page([topicEntry('9', '8')]) })
    await timeline.setFilter('FORUM_TOPIC')
    await timeline.setAuthor(BOB)

    session.sessionKey.value = 'switched:9:USER'
    await nextTick()

    expect(timeline.author.value).toBeNull()
    expect(timeline.filter.value).toBe('FORUM_TOPIC')
  })

  it('unfollowing the author being shown falls back to everyone instead of an empty timeline', async () => {
    const loadPage = vi.fn(async (_cursor: string | null, _filter: string, authorId: string | null) =>
      page(authorId ? [topicEntry('9', authorId)] : [contentEntry('1')]))
    const timeline = useFollowingTimeline({ loadPage })
    await timeline.setAuthor(BOB)

    await timeline.removeAuthor('8')

    expect(timeline.author.value).toBeNull()
    expect(loadPage).toHaveBeenLastCalledWith(null, expect.any(String), null)
    expect(ids(timeline.items.value)).toEqual(['content:1'])
  })

  it('a request abandoned by a filter switch does not end the new request early', async () => {
    const first = deferred<FollowingTimelinePage>()
    const second = deferred<FollowingTimelinePage>()
    const loadPage = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const timeline = useFollowingTimeline({ loadPage })

    const abandoned = timeline.setFilter('CONTENT')
    const current = timeline.setFilter('FORUM_TOPIC')
    first.resolve(page([contentEntry('1')]))
    await abandoned
    // 旧请求收尾时不能把新请求的在途标记清掉
    expect(timeline.pending.value).toBe(true)

    second.resolve(page([topicEntry('9')]))
    await current
    expect(timeline.pending.value).toBe(false)
    expect(ids(timeline.items.value)).toEqual(['topic:9'])
  })

  it('likes a work at once and takes it back when the request fails', async () => {
    const setLike = vi.fn(async () => { throw new Error('offline') })
    const timeline = useFollowingTimeline({ loadPage: async () => page([contentEntry('1', 4)]), setLike })
    await timeline.ensureLoaded()

    const pending = timeline.toggleReaction(timeline.items.value[0]!)
    // 乐观：请求还没回来，界面已经是「已赞、计数 +1」
    expect(timeline.items.value[0]).toMatchObject({ liked: true, content: { likeCount: 5 } })
    expect(timeline.reacting.value).toEqual(['content:1'])
    await pending

    expect(setLike).toHaveBeenCalledWith('1', true)
    expect(timeline.items.value[0]).toMatchObject({ liked: false, content: { likeCount: 4 } })
    expect(timeline.reacting.value).toEqual([])
  })

  it('favorites a topic and settles on the count the server reports', async () => {
    const toggleFavorite = vi.fn(async () => ({ active: true, count: 12 }))
    const timeline = useFollowingTimeline({ loadPage: async () => page([topicEntry('9')]), toggleFavorite })
    await timeline.ensureLoaded()

    await timeline.toggleReaction(timeline.items.value[0]!)

    expect(toggleFavorite).toHaveBeenCalledWith('9', true)
    expect(timeline.items.value[0]).toMatchObject({ favorited: true, topic: { favoriteCount: 12 } })
  })

  it('ignores a second tap on the same entry while the first is in flight', async () => {
    let release!: () => void
    const setLike = vi.fn(() => new Promise<boolean>((resolve) => { release = () => resolve(true) }))
    const timeline = useFollowingTimeline({ loadPage: async () => page([contentEntry('1')]), setLike })
    await timeline.ensureLoaded()

    const first = timeline.toggleReaction(timeline.items.value[0]!)
    await timeline.toggleReaction(timeline.items.value[0]!)
    release()
    await first

    expect(setLike).toHaveBeenCalledTimes(1)
    expect(timeline.items.value[0]).toMatchObject({ liked: true })
  })

  it('drops everything by an author the viewer just unfollowed', async () => {
    const timeline = useFollowingTimeline({
      loadPage: async () => page([contentEntry('1'), topicEntry('9', '8'), contentEntry('2')])
    })
    await timeline.ensureLoaded()

    timeline.removeAuthor('7')

    expect(ids(timeline.items.value)).toEqual(['topic:9'])
  })
})

function topicEntry(id: string, authorId = '7'): FollowingEntry {
  return {
    kind: 'FORUM_TOPIC',
    publishedAt: '2026-09-20T07:00:00Z',
    topic: {
      id, boardSlug: 'water', boardName: '灌水区', type: 'DISCUSSION', solved: false,
      title: `帖子 ${id}`, excerpt: '', images: [], previewWithheld: false, coverImage: '', viewAccess: 'PUBLIC',
      author: { id: authorId, displayName: '作者', avatarUrl: '' }, labels: [],
      viewCount: 0, replyCount: 0, favoriteCount: 3, publishedAt: '2026-09-20T07:00:00Z'
    },
    favorited: false
  }
}

const BOB: FollowingAuthor = { id: '8', name: '小红', avatar: null }

function ids(entries: FollowingEntry[]): string[] {
  return entries.map(entry => entry.kind === 'CONTENT' ? `content:${entry.content.id}` : `topic:${entry.topic.id}`)
}
