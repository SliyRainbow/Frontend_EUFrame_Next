/**
 * 首页「关注」频道（动态流）的数据访问层。
 *
 * 与 [useContentFeed](../content/useContentFeed.ts) 的分工：那个是按 (类型, 排序) 缓存的公共频道流，
 * 同一份数据所有人共享；这里是**按人**的时间线，不能进任何共享缓存，换个账号必须整份作废——
 * 所以快照里带上 sessionKey，只有它与当前会话一致时才认。
 *
 * 状态分两层，与内容频道同一取向：
 * - 可序列化的快照进 useState（SSR 直出时能随 payload 过来，客户端不必重取）；
 * - pending / 在途 promise 这类跑不动的东西按 Nuxt 应用实例存进 WeakMap。服务端每个请求一个实例，
 *   不会串到别的用户身上；Promise 也进不了 payload。
 *
 * 点赞 / 收藏就地乐观更新：先改快照里的状态与计数，请求失败再原样退回。
 *
 * 「看哪条时间线」由两项筛选决定：来源（全部/作品/帖子）与作者（只看 TA），两项可以叠加。
 * 来源是界面偏好，换账号也保留；作者属于上一个人的关注列表，换账号必须清掉。
 */
import { computed, ref, watch, type Ref } from 'vue'
import { useNuxtApp, useRequestFetch, useRuntimeConfig, useState } from '#imports'
import { setArticleLike } from '../../features/content/api/article-actions'
import { fetchFollowingTimeline, fetchSuggestedCreators } from '../../features/feed/api/following-timeline'
import {
  followingEntryAuthorId,
  followingEntryKey,
  type FollowingAuthor,
  type FollowingEntry,
  type FollowingFilter,
  type FollowingTimelinePage,
  type SuggestedCreator
} from '../../features/feed/model/following-timeline'
import { toggleForumTopicFavorite } from '../../features/forum/api/forum'
import type { Fetcher } from '../../services/http'
import { useAuthSession } from '../auth/useAuthSession'

const PAGE_SIZE = 20
const SUGGESTED_CREATORS_SIZE = 6

interface TimelineSnapshot {
  sessionKey: string
  filter: FollowingFilter
  /** 只看某一位关注的人；null 为全部 */
  author: FollowingAuthor | null
  items: FollowingEntry[]
  nextCursor: string | null
  hasMore: boolean
  /** 查看者有没有关注过人；决定空态是「去找人关注」还是「他们最近没更新」。 */
  followingAnyone: boolean
  loaded: boolean
}

interface CreatorsSnapshot {
  sessionKey: string
  items: SuggestedCreator[]
  loaded: boolean
}

interface TimelineRuntime {
  pending: Ref<boolean>
  loadingMore: Ref<boolean>
  creatorsPending: Ref<boolean>
  error: Ref<unknown>
  /** 正在提交点赞/收藏的条目；同一条连点只发一次请求 */
  reacting: Ref<string[]>
  request?: Promise<void>
  loadMoreRequest?: Promise<void>
  creatorsRequest?: Promise<void>
}

const runtimes = new WeakMap<object, TimelineRuntime>()

function emptyTimeline(filter: FollowingFilter = 'ALL', author: FollowingAuthor | null = null): TimelineSnapshot {
  return { sessionKey: '', filter, author, items: [], nextCursor: null, hasMore: false, followingAnyone: false, loaded: false }
}

function emptyCreators(): CreatorsSnapshot {
  return { sessionKey: '', items: [], loaded: false }
}

export interface UseFollowingTimelineOptions {
  /** 测试注入用；生产走默认 fetcher。 */
  loadPage?: (cursor: string | null, filter: FollowingFilter, authorId: string | null) => Promise<FollowingTimelinePage>
  loadCreators?: () => Promise<SuggestedCreator[]>
  /** 作品点赞：active=true 点赞、false 取消；返回服务端确认后的状态。 */
  setLike?: (articleId: string, active: boolean) => Promise<boolean>
  /** 帖子收藏是翻转语义，返回翻转后的状态与计数。 */
  toggleFavorite?: (topicId: string) => Promise<{ active: boolean, count: number }>
}

export function useFollowingTimeline(options: UseFollowingTimelineOptions = {}) {
  const nuxtApp = useNuxtApp()
  const { isAuthenticated, sessionKey } = useAuthSession()
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  // 服务端的全局 $fetch 不带浏览器 cookie，取到的是游客视角——而这条接口对游客直接 401。
  // useRequestFetch 在服务端转发本次请求的 cookie，在浏览器里就是全局 $fetch。
  // 必须在 setup 同步阶段取：await 之后 Nuxt 上下文就没了。
  const sessionFetcher = useRequestFetch() as Fetcher

  const loadPage = options.loadPage
    ?? ((cursor: string | null, filter: FollowingFilter, authorId: string | null) => fetchFollowingTimeline(
      { cursor, size: PAGE_SIZE, filter, authorId }, { apiBase, fetcher: sessionFetcher }))
  const loadCreators = options.loadCreators
    ?? (() => fetchSuggestedCreators({ size: SUGGESTED_CREATORS_SIZE }, { apiBase, fetcher: sessionFetcher }))
  const setLike = options.setLike
    ?? ((articleId: string, active: boolean) => setArticleLike(articleId, { apiBase }, active))
  const toggleFavorite = options.toggleFavorite
    ?? ((topicId: string) => toggleForumTopicFavorite(topicId, { apiBase }))

  const timeline = useState<TimelineSnapshot>('following-timeline', () => emptyTimeline())
  const creators = useState<CreatorsSnapshot>('following-suggested-creators', emptyCreators)

  let runtime = runtimes.get(nuxtApp)
  if (!runtime) {
    runtime = {
      pending: ref(false),
      loadingMore: ref(false),
      creatorsPending: ref(false),
      error: ref<unknown>(null),
      reacting: ref<string[]>([])
    }
    runtimes.set(nuxtApp, runtime)
  }
  const current = runtime

  /** 快照属于签发它的那个会话；换账号、退出登录后一律作废。 */
  const valid = computed(() => isAuthenticated.value && timeline.value.sessionKey === sessionKey.value)
  const creatorsValid = computed(() => isAuthenticated.value && creators.value.sessionKey === sessionKey.value)

  function reset() {
    timeline.value = emptyTimeline(timeline.value.filter)
    creators.value = emptyCreators()
    current.error.value = null
    current.reacting.value = []
    current.request = undefined
    current.loadMoreRequest = undefined
    current.creatorsRequest = undefined
  }
  watch(sessionKey, reset, { flush: 'sync' })

  function load(): Promise<void> {
    if (!isAuthenticated.value) return Promise.resolve()
    if (current.request) return current.request
    const expected = sessionKey.value
    const { filter, author } = timeline.value
    current.pending.value = true
    current.error.value = null
    const request = loadPage(null, filter, author?.id ?? null)
      .then((page) => {
        // 等待期间换了账号或换了筛选：这份结果已经不属于当前视图，丢掉
        if (sessionKey.value !== expected || !showing(filter, author)) return
        timeline.value = {
          sessionKey: expected,
          filter,
          author,
          items: page.items,
          nextCursor: page.nextCursor,
          hasMore: page.hasMore,
          followingAnyone: page.followingAnyone,
          loaded: true
        }
      })
      .catch((error: unknown) => {
        // 失败不标记 loaded，重试仍然可用；错误由面板就地展示
        if (sessionKey.value === expected) current.error.value = error
      })
      .finally(() => {
        // 被换筛选顶掉的旧请求不能替新请求收尾：在途标记只归当前这一个
        if (current.request !== request) return
        current.request = undefined
        current.pending.value = false
      })
    current.request = request
    return request
  }

  function loadMore(): Promise<void> {
    if (current.loadMoreRequest) return current.loadMoreRequest
    const snapshot = timeline.value
    if (!valid.value || !snapshot.hasMore || !snapshot.nextCursor) return Promise.resolve()
    const expected = sessionKey.value
    const cursor = snapshot.nextCursor
    const { filter, author } = snapshot
    current.loadingMore.value = true
    current.error.value = null
    const request = loadPage(cursor, filter, author?.id ?? null)
      .then((page) => {
        if (sessionKey.value !== expected) return
        const existing = timeline.value
        // 翻页期间整份快照被换过（刷新/换筛选/换账号）：这一页已经接不上了
        if (existing.sessionKey !== expected || existing.nextCursor !== cursor || !showing(filter, author)) return
        const seen = new Set(existing.items.map(followingEntryKey))
        timeline.value = {
          ...existing,
          items: [...existing.items, ...page.items.filter(entry => !seen.has(followingEntryKey(entry)))],
          nextCursor: page.nextCursor,
          hasMore: page.hasMore,
          followingAnyone: page.followingAnyone
        }
      })
      .catch((error: unknown) => {
        if (sessionKey.value === expected) current.error.value = error
      })
      .finally(() => {
        if (current.loadMoreRequest !== request) return
        current.loadMoreRequest = undefined
        current.loadingMore.value = false
      })
    current.loadMoreRequest = request
    return request
  }

  /** 当前快照是不是这两项筛选对应的那条时间线 */
  function showing(filter: FollowingFilter, author: FollowingAuthor | null): boolean {
    return timeline.value.filter === filter && (timeline.value.author?.id ?? null) === (author?.id ?? null)
  }

  /**
   * 换筛选就是换一条时间线：清掉当前快照，从头取。
   * 「关注了没有人」说的是查看者、不是某条时间线，换筛选不该把它忘掉（面板靠它决定侧栏在不在）。
   */
  function switchTo(filter: FollowingFilter, author: FollowingAuthor | null): Promise<void> {
    if (showing(filter, author) && valid.value && timeline.value.loaded) return Promise.resolve()
    current.request = undefined
    current.loadMoreRequest = undefined
    current.pending.value = false
    current.loadingMore.value = false
    timeline.value = valid.value
      ? { ...emptyTimeline(filter, author), sessionKey: timeline.value.sessionKey, followingAnyone: timeline.value.followingAnyone }
      : emptyTimeline(filter, author)
    return load()
  }

  const selectedAuthor = () => (valid.value ? timeline.value.author : null)

  function replaceEntry(key: string, update: (entry: FollowingEntry) => FollowingEntry) {
    const snapshot = timeline.value
    timeline.value = {
      ...snapshot,
      items: snapshot.items.map(entry => followingEntryKey(entry) === key ? update(entry) : entry)
    }
  }

  /** 点作品的赞 / 收藏帖子。先改界面，失败再退回——网络慢时按钮不该卡着不动。 */
  async function toggleReaction(entry: FollowingEntry): Promise<void> {
    if (!valid.value) return
    const key = followingEntryKey(entry)
    if (current.reacting.value.includes(key)) return
    const expected = sessionKey.value
    current.reacting.value = [...current.reacting.value, key]
    const previous = entry
    try {
      if (entry.kind === 'CONTENT') {
        const next = !entry.liked
        replaceEntry(key, target => target.kind === 'CONTENT'
          ? { ...target, liked: next, content: { ...target.content, likeCount: Math.max(0, target.content.likeCount + (next ? 1 : -1)) } }
          : target)
        await setLike(String(entry.content.id), next)
      } else {
        replaceEntry(key, target => target.kind === 'FORUM_TOPIC'
          ? { ...target, favorited: !target.favorited, topic: { ...target.topic, favoriteCount: Math.max(0, target.topic.favoriteCount + (target.favorited ? -1 : 1)) } }
          : target)
        const status = await toggleFavorite(entry.topic.id)
        // 收藏是翻转语义，以服务端给的最终状态与计数为准
        if (sessionKey.value === expected) {
          replaceEntry(key, target => target.kind === 'FORUM_TOPIC'
            ? { ...target, favorited: status.active, topic: { ...target.topic, favoriteCount: status.count } }
            : target)
        }
      }
    } catch {
      // 失败提示由全局 http 钩子负责；这里只把界面退回原状
      if (sessionKey.value === expected) replaceEntry(key, () => previous)
    } finally {
      current.reacting.value = current.reacting.value.filter(item => item !== key)
    }
  }

  /**
   * 取消关注之后，这个人的动态立刻从眼前消失，而不是等下一次刷新。
   * 正在「只看 TA」的话，这条时间线整个不成立了，回到全部。
   */
  function removeAuthor(authorId: string): Promise<void> {
    if (!valid.value) return Promise.resolve()
    if (timeline.value.author?.id === authorId) return switchTo(timeline.value.filter, null)
    const snapshot = timeline.value
    timeline.value = { ...snapshot, items: snapshot.items.filter(entry => followingEntryAuthorId(entry) !== authorId) }
    return Promise.resolve()
  }

  function loadSuggestedCreators(): Promise<void> {
    if (!isAuthenticated.value) return Promise.resolve()
    if (current.creatorsRequest) return current.creatorsRequest
    const expected = sessionKey.value
    current.creatorsPending.value = true
    const request = loadCreators()
      .then((list) => {
        if (sessionKey.value !== expected) return
        creators.value = { sessionKey: expected, items: list, loaded: true }
      })
      .catch(() => {
        // 推荐关注是辅助信息，拉不到就不显示，不打扰主流程
      })
      .finally(() => {
        if (current.creatorsRequest === request) current.creatorsRequest = undefined
        current.creatorsPending.value = false
      })
    current.creatorsRequest = request
    return request
  }

  /** 刚关注过的人立刻从推荐里消失——留在原地还带着「关注」按钮会让人以为没点上。 */
  function dismissCreator(id: string) {
    if (!creatorsValid.value) return
    creators.value = { ...creators.value, items: creators.value.items.filter(creator => creator.id !== id) }
  }

  return {
    filter: computed(() => timeline.value.filter),
    author: computed(selectedAuthor),
    items: computed(() => valid.value ? timeline.value.items : []),
    hasMore: computed(() => valid.value && timeline.value.hasMore),
    followingAnyone: computed(() => valid.value && timeline.value.followingAnyone),
    loaded: computed(() => valid.value && timeline.value.loaded),
    pending: computed(() => current.pending.value),
    loadingMore: computed(() => current.loadingMore.value),
    error: computed(() => current.error.value),
    reacting: computed(() => current.reacting.value),
    suggestedCreators: computed(() => creatorsValid.value ? creators.value.items : []),
    suggestedCreatorsLoaded: computed(() => creatorsValid.value && creators.value.loaded),
    suggestedCreatorsPending: computed(() => current.creatorsPending.value),
    ensureLoaded: () => (valid.value && timeline.value.loaded ? Promise.resolve() : load()),
    refresh: load,
    loadMore,
    setFilter: (filter: FollowingFilter) => switchTo(filter, selectedAuthor()),
    setAuthor: (author: FollowingAuthor | null) => switchTo(timeline.value.filter, author),
    toggleReaction,
    removeAuthor,
    ensureSuggestedCreators: () => (creatorsValid.value && creators.value.loaded
      ? Promise.resolve()
      : loadSuggestedCreators()),
    dismissCreator,
    reset
  }
}
