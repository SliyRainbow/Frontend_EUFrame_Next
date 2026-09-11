/**
 * 用户主页 5 个 tab 的数据访问层：作品 / 帖子 / 收藏 / 评论 / 粉丝。
 *
 * 设计要点：
 * - 每个 tab 独立的 state 槽（items / page / pending / loaded），切 tab 不丢数据，
 *   切回已加载的 tab 不重发请求（**懒加载 + 缓存**）。
 * - 用户切 user/[id] 路径（看了 A 又看 B）时调用方应主动 reset()——不在 composable 里
 *   监听 userId 自动重置，让 composable 保持纯逻辑、不绑路由。
 * - 分页用 1-indexed page（跟后端 SpringPage 配合）。
 *
 * 与 [useContentFeed](../content/useContentFeed.ts) 的分工：
 * - useContentFeed = 频道页的正式 cursor Feed
 * - useUserContent  = 用户主页的作者文章/收藏物理分页
 *   两边走的后端端点不同（cursor vs offset），分开实现避免交叉污染。
 */
import { ref, type Ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import {
  fetchUserComments,
  fetchUserFavorites,
  fetchUserArticles,
  type UserCommentVO,
  type UserContentItem
} from '../../features/content/api/user-content'
import { fetchUserForumTopics, type ForumTopicSummary } from '../../services/forum/forum'
import { fetchFollowers } from '../../services/user/follow'
import type { UserProfileVO } from '../../services/user/profile'
import type { SpringPage } from '../../services/http'

export type UserContentTabKey = 'works' | 'posts' | 'favorites' | 'comments' | 'followers'

/** 各 tab 一槽状态。items 类型不同所以用泛型槽 */
interface TabSlot<T> {
  items: Ref<T[]>
  page: Ref<number>
  totalPages: Ref<number>
  pending: Ref<boolean>
  loaded: Ref<boolean>
  error: Ref<unknown>
}

function createSlot<T>(): TabSlot<T> {
  return {
    items: ref<T[]>([]) as Ref<T[]>,
    page: ref(0),
    totalPages: ref(0),
    pending: ref(false),
    loaded: ref(false),
    error: ref<unknown>(null)
  }
}

const PAGE_SIZE = 20

export function useUserContent() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const works     = createSlot<UserContentItem>()
  /** 帖子 tab 接论坛域（cursor 分页），page/totalPages 字段闲置，游标另存 */
  const posts     = createSlot<ForumTopicSummary>()
  const favorites = createSlot<UserContentItem>()
  const comments  = createSlot<UserCommentVO>()
  const followers = createSlot<UserProfileVO>()

  const postsCursor = ref<string | null>(null)
  const postsHasMore = ref(false)

  async function loadPostsPage(userId: number | string, cursor: string | null): Promise<void> {
    if (posts.pending.value) return
    posts.pending.value = true
    posts.error.value = null
    try {
      const page = await fetchUserForumTopics(userId, { cursor: cursor ?? undefined }, { apiBase })
      posts.items.value = cursor ? [...posts.items.value, ...page.items] : page.items
      postsCursor.value = page.nextCursor
      postsHasMore.value = page.hasMore
      posts.loaded.value = true
    } catch (err) {
      posts.error.value = err
    } finally {
      posts.pending.value = false
    }
  }

  /**
   * 通用追加加载逻辑：从 fetcher 拿一页，追加到 slot，更新分页元数据。
   * 既负责 loadInitial（page=1 时清空再装）也负责 loadMore（page>1 时追加）。
   */
  async function loadSlot<T>(
    slot: TabSlot<T>,
    fetcher: (page: number, size: number) => Promise<SpringPage<T>>,
    page: number
  ): Promise<void> {
    if (slot.pending.value) return
    slot.pending.value = true
    slot.error.value = null
    try {
      const result = await fetcher(page, PAGE_SIZE)
      slot.items.value = page === 1 ? result.content : [...slot.items.value, ...result.content]
      slot.page.value = page
      slot.totalPages.value = result.totalPages
      slot.loaded.value = true
    } catch (err) {
      slot.error.value = err
    } finally {
      slot.pending.value = false
    }
  }

  function hasMore<T>(slot: TabSlot<T>): boolean {
    return slot.loaded.value && slot.page.value < slot.totalPages.value
  }

  return {
    works, posts, favorites, comments, followers,

    /** 作品 tab 首次加载：正式内容模型当前只包含五类文章。 */
    async loadWorks(userId: number | string) {
      if (works.loaded.value) return
      await loadSlot(
        works,
        (page, size) => fetchUserArticles(userId, { page, size }, { apiBase }),
        1
      )
    },
    async loadMoreWorks(userId: number | string) {
      if (!hasMore(works)) return
      await loadSlot(
        works,
        (page, size) => fetchUserArticles(userId, { page, size }, { apiBase }),
        works.page.value + 1
      )
    },

    /** 帖子 tab：论坛域的公开发布帖（/api/forum/users/{id}/topics，cursor 分页） */
    async loadPosts(userId: number | string) {
      if (posts.loaded.value) return
      await loadPostsPage(userId, null)
    },
    async loadMorePosts(userId: number | string) {
      if (!postsHasMore.value || !postsCursor.value) return
      await loadPostsPage(userId, postsCursor.value)
    },

    async loadFavorites(userId: number | string) {
      if (favorites.loaded.value) return
      await loadSlot(favorites, (page, size) => fetchUserFavorites(userId, { page, size }, { apiBase }), 1)
    },
    async loadMoreFavorites(userId: number | string) {
      if (!hasMore(favorites)) return
      await loadSlot(favorites, (page, size) => fetchUserFavorites(userId, { page, size }, { apiBase }), favorites.page.value + 1)
    },

    async loadComments(userId: number | string) {
      if (comments.loaded.value) return
      await loadSlot(comments, (page, size) => fetchUserComments(userId, { page, size }, { apiBase }), 1)
    },
    async loadMoreComments(userId: number | string) {
      if (!hasMore(comments)) return
      await loadSlot(comments, (page, size) => fetchUserComments(userId, { page, size }, { apiBase }), comments.page.value + 1)
    },

    async loadFollowers(userId: number | string) {
      if (followers.loaded.value) return
      await loadSlot(followers, (page, size) => fetchFollowers(userId, { page, size }, { apiBase }), 1)
    },
    async loadMoreFollowers(userId: number | string) {
      if (!hasMore(followers)) return
      await loadSlot(followers, (page, size) => fetchFollowers(userId, { page, size }, { apiBase }), followers.page.value + 1)
    },

    hasMoreWorks:     () => hasMore(works),
    hasMorePosts:     () => postsHasMore.value,
    hasMoreFavorites: () => hasMore(favorites),
    hasMoreComments:  () => hasMore(comments),
    hasMoreFollowers: () => hasMore(followers),

    /** 切换 user/[id] 路径时手动调，把所有槽清空避免串数据 */
    reset() {
      for (const slot of [works, posts, favorites, comments, followers] as TabSlot<unknown>[]) {
        slot.items.value = []
        slot.page.value = 0
        slot.totalPages.value = 0
        slot.pending.value = false
        slot.loaded.value = false
        slot.error.value = null
      }
      postsCursor.value = null
      postsHasMore.value = false
    }
  }
}
