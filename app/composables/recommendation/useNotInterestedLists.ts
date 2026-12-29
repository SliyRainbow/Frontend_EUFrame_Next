import { computed, ref, shallowRef, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useContentFeedInvalidation } from '../content/useContentFeed'
import {
  fetchDismissedArticles,
  fetchMutedAuthors,
  fetchMutedTags,
  restoreAllDismissedArticles,
  undoNotInterested
} from '../../features/recommendation/api/notInterested'
import type {
  DismissedArticle,
  DismissedArticlePage,
  MutedAuthor,
  MutedTag,
  NotInterestedTarget
} from '../../features/recommendation/model/recommendation'
import { newestFirst, reinsert } from '../../utils/listOrder'

const ARTICLE_PAGE_SIZE = 20

export type NotInterestedKind = NotInterestedTarget['kind']

function restoringKey(kind: NotInterestedKind, id: string): string {
  return `${kind}:${id}`
}

/** 三份列表各自的顺序，与服务端一致（见 JdbcRecommendationFeedbackAdapter）：标记时间倒序，同一时刻 id 大的在前。 */
const TAG_ORDER = newestFirst<MutedTag>(tag => tag.mutedAt, tag => tag.id)
const AUTHOR_ORDER = newestFirst<MutedAuthor>(author => author.mutedAt, author => author.id)
const ARTICLE_ORDER = newestFirst<DismissedArticle>(entry => entry.dismissedAt, entry => String(entry.content.id))

/** 拿掉 id 对上的那一项；putBack 把它按列表顺序放回。没找到时两者都原样。 */
function without<T>(items: readonly T[], idOf: (item: T) => string, id: string, order: (left: T, right: T) => number): {
  list: T[]
  putBack: (current: readonly T[]) => T[]
} {
  const removed = items.find(item => idOf(item) === id)
  if (removed === undefined) return { list: [...items], putBack: current => [...current] }
  return {
    list: items.filter(item => item !== removed),
    putBack: current => reinsert(current, removed, (left, right) => idOf(left) === idOf(right), order)
  }
}

/**
 * 「不想看的内容」内页：屏蔽的标签、创作者，标过不感兴趣的作品，各自可以恢复。
 *
 * 标签与创作者一次取全（各有上限，几百条以内）；作品可能很多，按页取。三份各自加载、互不阻塞。
 * 恢复是乐观的：先从列表拿掉，失败放回原处；「全部恢复」要等服务端确认。恢复之后作废首页缓存的推荐。
 * 只在浏览器里取，换人整份作废。失败提示由全局 http 钩子负责。
 */
export function useNotInterestedLists() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { isAuthenticated, sessionKey } = useAuthSession()
  const invalidateContentFeeds = useContentFeedInvalidation()

  /** 还没读到时为 null */
  const tags = shallowRef<MutedTag[] | null>(null)
  const authors = shallowRef<MutedAuthor[] | null>(null)
  const articles = shallowRef<DismissedArticlePage | null>(null)
  const tagsPending = ref(false)
  const tagsError = ref<unknown>(null)
  const authorsPending = ref(false)
  const authorsError = ref<unknown>(null)
  const articlesPending = ref(false)
  const articlesError = ref<unknown>(null)
  const lastArticlesPage = ref(1)
  const restoring = ref<string[]>([])
  const restoringAll = ref(false)
  let generation = 0

  async function loadTags(): Promise<void> {
    if (!isAuthenticated.value || tagsPending.value) return
    const current = generation
    tagsPending.value = true
    try {
      const loaded = await fetchMutedTags({ apiBase })
      if (current === generation) {
        tags.value = loaded
        tagsError.value = null
      }
    } catch (caught) {
      if (current === generation) tagsError.value = caught
    } finally {
      if (current === generation) tagsPending.value = false
    }
  }

  async function loadAuthors(): Promise<void> {
    if (!isAuthenticated.value || authorsPending.value) return
    const current = generation
    authorsPending.value = true
    try {
      const loaded = await fetchMutedAuthors({ apiBase })
      if (current === generation) {
        authors.value = loaded
        authorsError.value = null
      }
    } catch (caught) {
      if (current === generation) authorsError.value = caught
    } finally {
      if (current === generation) authorsPending.value = false
    }
  }

  async function loadArticles(page = articles.value?.page ?? 1): Promise<void> {
    if (!isAuthenticated.value || articlesPending.value) return
    const current = generation
    lastArticlesPage.value = page
    articlesPending.value = true
    try {
      const loaded = await fetchDismissedArticles({ page, size: ARTICLE_PAGE_SIZE }, { apiBase })
      if (current !== generation) return
      // 恢复掉最后一页的最后几部后，当前页可能已经不存在了：退回到最后一页
      if (loaded.items.length === 0 && page > 1 && loaded.totalPages > 0 && page > loaded.totalPages) {
        articlesPending.value = false
        await loadArticles(loaded.totalPages)
        return
      }
      articles.value = loaded
      articlesError.value = null
    } catch (caught) {
      if (current === generation) articlesError.value = caught
    } finally {
      if (current === generation) articlesPending.value = false
    }
  }

  function retryArticles(): Promise<void> {
    return loadArticles(lastArticlesPage.value)
  }

  function loadAll(): Promise<void> {
    return Promise.all([loadTags(), loadAuthors(), loadArticles(1)]).then(() => undefined)
  }

  /**
   * 把一项从对应列表里拿掉，返回放回去的办法：只放回这一项、按顺序放回——
   * 期间别的项可能也恢复成功了，不能把整份旧列表盖回去。
   */
  function detach(target: NotInterestedTarget): (() => void) | null {
    if (target.kind === 'tag' && tags.value) {
      const { list, putBack } = without(tags.value, tag => tag.id, target.id, TAG_ORDER)
      tags.value = list
      return () => { if (tags.value) tags.value = putBack(tags.value) }
    }
    if (target.kind === 'author' && authors.value) {
      const { list, putBack } = without(authors.value, author => author.id, target.id, AUTHOR_ORDER)
      authors.value = list
      return () => { if (authors.value) authors.value = putBack(authors.value) }
    }
    if (target.kind === 'article' && articles.value) {
      const { list, putBack } = without(articles.value.items, entry => String(entry.content.id), target.id, ARTICLE_ORDER)
      articles.value = { ...articles.value, items: list, totalElements: Math.max(0, articles.value.totalElements - 1) }
      return () => {
        if (articles.value) articles.value = { ...articles.value, items: putBack(articles.value.items), totalElements: articles.value.totalElements + 1 }
      }
    }
    return null
  }

  /** @returns 是否恢复成功 */
  async function restore(target: NotInterestedTarget): Promise<boolean> {
    const key = restoringKey(target.kind, target.id)
    if (restoring.value.includes(key)) return false
    const current = generation
    restoring.value = [...restoring.value, key]
    const putBack = detach(target)
    try {
      await undoNotInterested(target, { apiBase })
      if (current !== generation) return false
      invalidateContentFeeds()
      // 这一页恢复空了：补上后面的
      if (target.kind === 'article' && articles.value && articles.value.items.length === 0 && articles.value.totalElements > 0) {
        void loadArticles()
      }
      return true
    } catch {
      if (current === generation) putBack?.()
      return false
    } finally {
      if (current === generation) restoring.value = restoring.value.filter(item => item !== key)
    }
  }

  /** @returns 恢复了几部；失败为 null */
  async function restoreAllArticles(): Promise<number | null> {
    if (restoringAll.value) return null
    const current = generation
    restoringAll.value = true
    try {
      const restored = await restoreAllDismissedArticles({ apiBase })
      if (current !== generation) return null
      articles.value = { items: [], page: 1, totalPages: 0, totalElements: 0 }
      invalidateContentFeeds()
      return restored
    } catch {
      return null
    } finally {
      if (current === generation) restoringAll.value = false
    }
  }

  function isRestoring(kind: NotInterestedKind, id: string): boolean {
    return restoring.value.includes(restoringKey(kind, id))
  }

  watch(sessionKey, () => {
    generation++
    tags.value = null
    authors.value = null
    articles.value = null
    tagsPending.value = false
    tagsError.value = null
    authorsPending.value = false
    authorsError.value = null
    articlesPending.value = false
    articlesError.value = null
    lastArticlesPage.value = 1
    restoring.value = []
    restoringAll.value = false
    void loadAll()
  })

  return {
    tags: computed(() => tags.value),
    authors: computed(() => authors.value),
    articles: computed(() => articles.value),
    tagsPending: computed(() => tagsPending.value),
    tagsError: computed(() => tagsError.value),
    authorsPending: computed(() => authorsPending.value),
    authorsError: computed(() => authorsError.value),
    articlesPending: computed(() => articlesPending.value),
    articlesError: computed(() => articlesError.value),
    restoringAll: computed(() => restoringAll.value),
    isRestoring,
    loadAll,
    loadTags,
    loadAuthors,
    loadArticles,
    retryArticles,
    restore,
    restoreAllArticles
  }
}
