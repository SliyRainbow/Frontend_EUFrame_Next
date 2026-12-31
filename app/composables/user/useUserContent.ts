/**
 * 维护个人主页作品、帖子、收藏、评论及关注关系的独立加载状态。
 *
 * 页码和游标按各业务 API 分别处理；切换查看对象或身份时由调用方 reset，使旧请求失效。
 */
import { ref, type Ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import {
  AUTHOR_WORKS_MAX_KEYWORD_LENGTH,
  COLLECTION_MAX_KEYWORD_LENGTH,
  fetchUserComments,
  fetchUserFavorites,
  fetchUserArticles,
  type AuthorWorksSort,
  type CollectionArticleType,
  type UserCommentVO,
  type UserContentItem
} from '../../features/content/api/userContent'
import {
  fetchMyFavoriteForumTopics,
  fetchUserForumTopics,
  type ForumTopicSummary
} from '../../features/forum/api/forum'
import { fetchMyFavoriteProducts } from '../../features/commerce/api/productFavorite'
import type { StorefrontProduct } from '../../features/commerce/model/storefront'
import { fetchFollowers, fetchFollowing } from '../../features/user/api/follow'
import type { UserProfileVO } from '../../features/user/api/profile'
import type { SpringPage } from '../../services/http'

export type UserContentTabKey = 'works' | 'posts' | 'favorites' | 'comments' | 'following' | 'followers'

export type WorksTypeFilter = 'ALL' | CollectionArticleType
export type WorksSortOption = AuthorWorksSort

/**
 * 收藏 tab 的分组。
 *
 * <p>只有看自己主页时才有帖子/商品两组：这两种收藏的后端接口都从登录态取 userId，
 * 是私有数据。作品收藏只有收藏夹主人和公开收藏夹的访客可以读取。</p>
 */
export type FavoriteKind = 'articles' | 'topics' | 'products'

export interface FavoritesFilterOptions {
  collectionId?: string | null
  type?: CollectionArticleType | null
  keyword?: string | null
}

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
  const following = createSlot<UserProfileVO>()
  /** 收藏 tab 的另外两组，仅自己可见 */
  const favoriteTopics   = createSlot<ForumTopicSummary>()
  const favoriteProducts = createSlot<StorefrontProduct>()
  const worksType = ref<WorksTypeFilter>('ALL')
  const worksSort = ref<WorksSortOption>('LATEST')
  const worksKeyword = ref('')
  const favoritesCollectionId = ref<string | null>(null)
  const favoritesType = ref<CollectionArticleType | null>(null)
  const favoritesKeyword = ref('')
  let generation = 0
  let worksGeneration = 0
  let favoritesGeneration = 0

  const postsCursor = ref<string | null>(null)
  const postsHasMore = ref(false)
  const favoriteTopicsCursor = ref<string | null>(null)
  const favoriteTopicsHasMore = ref(false)

  /**
   * 论坛域是 cursor 分页，跟 loadSlot 的页码模型对不上，所以单独走一条。
   * 两处用它：发布的帖子（按作者查）和收藏的帖子（按登录态查）。
   */
  async function loadTopicsPage(
    slot: TabSlot<ForumTopicSummary>,
    cursorRef: Ref<string | null>,
    hasMoreRef: Ref<boolean>,
    fetchPage: (cursor: string | undefined) => Promise<{ items: ForumTopicSummary[], nextCursor: string | null, hasMore: boolean }>,
    cursor: string | null
  ): Promise<void> {
    if (slot.pending.value) return
    const current = generation
    slot.pending.value = true
    slot.error.value = null
    try {
      const page = await fetchPage(cursor ?? undefined)
      if (current !== generation) return
      slot.items.value = cursor ? [...slot.items.value, ...page.items] : page.items
      cursorRef.value = page.nextCursor
      hasMoreRef.value = page.hasMore
      slot.loaded.value = true
    } catch (err) {
      if (current === generation) slot.error.value = err
    } finally {
      if (current === generation) slot.pending.value = false
    }
  }

  function loadPostsPage(userId: number | string, cursor: string | null): Promise<void> {
    return loadTopicsPage(posts, postsCursor, postsHasMore,
      c => fetchUserForumTopics(userId, { cursor: c }, { apiBase }), cursor)
  }

  /**
   * 通用追加加载逻辑：从 fetcher 拿一页，追加到 slot，更新分页元数据。
   * 既负责 loadInitial（page=1 时清空再装）也负责 loadMore（page>1 时追加）。
   *
   * 只要求 content + totalPages，而不是整个 SpringPage：这里也只用这两个字段，
   * 商城那边的 PageResult 就是少声明了 first/last/empty，没必要为此再包一层。
   */
  async function loadSlot<T>(
    slot: TabSlot<T>,
    fetcher: (page: number, size: number) => Promise<Pick<SpringPage<T>, 'content' | 'totalPages'>>,
    page: number
  ): Promise<void> {
    if (slot.pending.value) return
    const current = generation
    slot.pending.value = true
    slot.error.value = null
    try {
      const result = await fetcher(page, PAGE_SIZE)
      if (current !== generation) return
      slot.items.value = page === 1 ? result.content : [...slot.items.value, ...result.content]
      slot.page.value = page
      slot.totalPages.value = result.totalPages
      slot.loaded.value = true
    } catch (err) {
      if (current === generation) slot.error.value = err
    } finally {
      if (current === generation) slot.pending.value = false
    }
  }

  function hasMore<T>(slot: TabSlot<T>): boolean {
    return slot.loaded.value && slot.page.value < slot.totalPages.value
  }

  function normalizeWorksKeyword(raw?: string | null): string {
    return raw ? raw.trim().slice(0, AUTHOR_WORKS_MAX_KEYWORD_LENGTH) : ''
  }

  function currentWorksFilter(): { type: WorksTypeFilter; sort: WorksSortOption; keyword: string } {
    return {
      type: worksType.value,
      sort: worksSort.value,
      keyword: worksKeyword.value
    }
  }

  async function loadWorksPage(
    userId: number | string,
    filter: { type: WorksTypeFilter; sort: WorksSortOption; keyword: string },
    page: number,
    replaceScope: boolean
  ): Promise<void> {
    if (!replaceScope && works.pending.value) return
    const currentGen = generation
    const currentWorksGen = replaceScope ? ++worksGeneration : worksGeneration
    if (replaceScope) {
      worksType.value = filter.type
      worksSort.value = filter.sort
      worksKeyword.value = filter.keyword
      works.items.value = []
      works.page.value = 0
      works.totalPages.value = 0
      works.loaded.value = false
    }
    works.pending.value = true
    works.error.value = null
    try {
      const result = await fetchUserArticles(
        userId,
        {
          page,
          size: PAGE_SIZE,
          ...(filter.type !== 'ALL' ? { type: filter.type } : {}),
          ...(filter.sort !== 'LATEST' ? { sort: filter.sort } : {}),
          ...(filter.keyword ? { keyword: filter.keyword } : {})
        },
        { apiBase }
      )
      if (currentGen !== generation || currentWorksGen !== worksGeneration) return
      works.items.value = page === 1 ? result.content : [...works.items.value, ...result.content]
      works.page.value = page
      works.totalPages.value = result.totalPages
      works.loaded.value = true
    } catch (err) {
      if (currentGen === generation && currentWorksGen === worksGeneration) works.error.value = err
    } finally {
      if (currentGen === generation && currentWorksGen === worksGeneration) works.pending.value = false
    }
  }

  function normalizeFavoritesFilter(
    input?: string | null | FavoritesFilterOptions,
    fallbackCurrent = false
  ): { collectionId: string | null; type: CollectionArticleType | null; keyword: string } {
    if (input === undefined) {
      return fallbackCurrent
        ? {
            collectionId: favoritesCollectionId.value,
            type: favoritesType.value,
            keyword: favoritesKeyword.value
          }
        : { collectionId: null, type: null, keyword: '' }
    }
    if (input === null || typeof input === 'string') {
      const normalizedCollectionId = input != null && String(input).trim() ? String(input).trim() : null
      return {
        collectionId: normalizedCollectionId,
        type: fallbackCurrent ? favoritesType.value : null,
        keyword: fallbackCurrent ? favoritesKeyword.value : ''
      }
    }
    const collectionId = input.collectionId !== undefined
      ? (input.collectionId != null && String(input.collectionId).trim() ? String(input.collectionId).trim() : null)
      : (fallbackCurrent ? favoritesCollectionId.value : null)
    const type = input.type !== undefined
      ? (input.type ?? null)
      : (fallbackCurrent ? favoritesType.value : null)
    const keyword = input.keyword !== undefined
      ? (input.keyword ? input.keyword.trim().slice(0, COLLECTION_MAX_KEYWORD_LENGTH) : '')
      : (fallbackCurrent ? favoritesKeyword.value : '')
    return { collectionId, type, keyword }
  }

  async function loadFavoritesPage(
    userId: number | string,
    filter: { collectionId: string | null; type: CollectionArticleType | null; keyword: string },
    page: number,
    replaceScope: boolean
  ): Promise<void> {
    if (!replaceScope && favorites.pending.value) return
    const currentGen = generation
    const currentFavGen = replaceScope ? ++favoritesGeneration : favoritesGeneration
    if (replaceScope) {
      favoritesCollectionId.value = filter.collectionId
      favoritesType.value = filter.type
      favoritesKeyword.value = filter.keyword
      favorites.items.value = []
      favorites.page.value = 0
      favorites.totalPages.value = 0
      favorites.loaded.value = false
    }
    favorites.pending.value = true
    favorites.error.value = null
    try {
      const result = await fetchUserFavorites(
        userId,
        {
          page,
          size: PAGE_SIZE,
          collectionId: filter.collectionId ?? undefined,
          type: filter.type ?? undefined,
          keyword: filter.keyword || undefined
        },
        { apiBase }
      )
      if (currentGen !== generation || currentFavGen !== favoritesGeneration) return
      favorites.items.value = page === 1 ? result.content : [...favorites.items.value, ...result.content]
      favorites.page.value = page
      favorites.totalPages.value = result.totalPages
      favorites.loaded.value = true
    } catch (err) {
      if (currentGen === generation && currentFavGen === favoritesGeneration) favorites.error.value = err
    } finally {
      if (currentGen === generation && currentFavGen === favoritesGeneration) favorites.pending.value = false
    }
  }

  return {
    works, worksType, worksSort, worksKeyword, posts, favorites, comments, followers, following,
    favoriteTopics, favoriteProducts, favoritesCollectionId, favoritesType, favoritesKeyword,

    /** 作品 tab 首次加载：正式内容模型当前只包含五类文章。 */
    async loadWorks(userId: number | string) {
      if (works.loaded.value) return
      await loadWorksPage(userId, currentWorksFilter(), 1, false)
    },
    async selectWorksType(userId: number | string, type: WorksTypeFilter) {
      if (type === worksType.value && (works.loaded.value || works.pending.value)) return
      await loadWorksPage(userId, { ...currentWorksFilter(), type }, 1, true)
    },
    async selectWorksSort(userId: number | string, sort: WorksSortOption) {
      if (sort === worksSort.value && (works.loaded.value || works.pending.value)) return
      await loadWorksPage(userId, { ...currentWorksFilter(), sort }, 1, true)
    },
    async searchWorks(userId: number | string, keyword: string | null) {
      const normalized = normalizeWorksKeyword(keyword)
      if (normalized === worksKeyword.value && (works.loaded.value || works.pending.value)) return
      await loadWorksPage(userId, { ...currentWorksFilter(), keyword: normalized }, 1, true)
    },
    async resetWorksFilters(userId: number | string) {
      if (worksType.value === 'ALL' && worksSort.value === 'LATEST' && worksKeyword.value === '' && (works.loaded.value || works.pending.value)) {
        return
      }
      await loadWorksPage(userId, { type: 'ALL', sort: 'LATEST', keyword: '' }, 1, true)
    },
    async reloadWorks(userId: number | string) {
      await loadWorksPage(userId, currentWorksFilter(), 1, true)
    },
    async loadMoreWorks(userId: number | string) {
      if (!hasMore(works)) return
      await loadWorksPage(userId, currentWorksFilter(), works.page.value + 1, false)
    },

    /** 帖子 tab：论坛域的公开发布帖（/api/v1/forum/users/{id}/topics，cursor 分页） */
    async loadPosts(userId: number | string) {
      if (posts.loaded.value) return
      await loadPostsPage(userId, null)
    },
    async loadMorePosts(userId: number | string) {
      if (!postsHasMore.value || !postsCursor.value) return
      await loadPostsPage(userId, postsCursor.value)
    },

    async loadFavorites(userId: number | string, filterOrCollectionId?: string | null | FavoritesFilterOptions) {
      const next = normalizeFavoritesFilter(filterOrCollectionId, false)
      const scopeChanged = (
        favoritesCollectionId.value !== next.collectionId
        || favoritesType.value !== next.type
        || favoritesKeyword.value !== next.keyword
      )
      if (favorites.loaded.value && !scopeChanged) return
      await loadFavoritesPage(userId, next, 1, scopeChanged || !favorites.loaded.value)
    },
    async reloadFavorites(userId: number | string, filterOrCollectionId?: string | null | FavoritesFilterOptions) {
      const next = normalizeFavoritesFilter(filterOrCollectionId, true)
      await loadFavoritesPage(userId, next, 1, true)
    },
    async loadMoreFavorites(userId: number | string) {
      if (!hasMore(favorites)) return
      await loadFavoritesPage(
        userId,
        {
          collectionId: favoritesCollectionId.value,
          type: favoritesType.value,
          keyword: favoritesKeyword.value
        },
        favorites.page.value + 1,
        false
      )
    },
    removeFavoriteItem(articleId: string | number) {
      const targetId = String(articleId)
      favorites.items.value = favorites.items.value.filter(item => String(item.id) !== targetId)
    },

    /** 收藏的帖子 / 收藏的商品：接口只认登录态，不接受 userId——仅在自己主页调用 */
    async loadFavoriteTopics() {
      if (favoriteTopics.loaded.value) return
      await loadTopicsPage(favoriteTopics, favoriteTopicsCursor, favoriteTopicsHasMore,
        cursor => fetchMyFavoriteForumTopics({ cursor }, { apiBase }), null)
    },
    async loadMoreFavoriteTopics() {
      if (!favoriteTopicsHasMore.value || !favoriteTopicsCursor.value) return
      await loadTopicsPage(favoriteTopics, favoriteTopicsCursor, favoriteTopicsHasMore,
        cursor => fetchMyFavoriteForumTopics({ cursor }, { apiBase }), favoriteTopicsCursor.value)
    },

    async loadFavoriteProducts() {
      if (favoriteProducts.loaded.value) return
      await loadSlot(favoriteProducts, (page, size) => fetchMyFavoriteProducts({ page, size }, { apiBase }), 1)
    },
    async loadMoreFavoriteProducts() {
      if (!hasMore(favoriteProducts)) return
      await loadSlot(favoriteProducts, (page, size) => fetchMyFavoriteProducts({ page, size }, { apiBase }), favoriteProducts.page.value + 1)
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

    hasMoreWorks:            () => hasMore(works),
    hasMorePosts:            () => postsHasMore.value,
    hasMoreFavorites:        () => hasMore(favorites),
    hasMoreFavoriteTopics:   () => favoriteTopicsHasMore.value,
    hasMoreFavoriteProducts: () => hasMore(favoriteProducts),
    hasMoreComments:         () => hasMore(comments),
    hasMoreFollowers:        () => hasMore(followers),
    async loadFollowing(userId: number | string) {
      if (following.loaded.value) return
      await loadSlot(following, (page, size) => fetchFollowing(userId, { page, size }, { apiBase }), 1)
    },
    async loadMoreFollowing(userId: number | string) {
      if (!hasMore(following)) return
      await loadSlot(following, (page, size) => fetchFollowing(userId, { page, size }, { apiBase }), following.page.value + 1)
    },
    hasMoreFollowing: () => hasMore(following),

    /** 切换 user/[id] 路径时手动调，把所有槽清空避免串数据 */
    reset() {
      generation += 1
      worksGeneration += 1
      favoritesGeneration += 1
      worksType.value = 'ALL'
      worksSort.value = 'LATEST'
      worksKeyword.value = ''
      favoritesCollectionId.value = null
      favoritesType.value = null
      favoritesKeyword.value = ''
      const slots = [works, posts, favorites, comments, followers, following, favoriteTopics, favoriteProducts]
      for (const slot of slots as TabSlot<unknown>[]) {
        slot.items.value = []
        slot.page.value = 0
        slot.totalPages.value = 0
        slot.pending.value = false
        slot.loaded.value = false
        slot.error.value = null
      }
      postsCursor.value = null
      postsHasMore.value = false
      favoriteTopicsCursor.value = null
      favoriteTopicsHasMore.value = false
    }
  }
}
