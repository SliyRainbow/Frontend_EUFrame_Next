import { computed, ref, toValue, watch, type MaybeRefOrGetter, type Ref, type WritableComputedRef } from 'vue'
import {
  fetchArticleComments,
  postArticleComment,
  setCommentLike,
  type ArticleCommentSort
} from '../../features/content/api/article-actions'
import type { ArticleCommentView } from '../../features/content/api/article-detail'
import { commentTextToHtml } from '../../utils/comment-html'
import { ApiError } from '../../services/http'
import { ApiBusinessCode } from '../../services/api-business-code'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'

export interface CommentPagination {
  cursor: Ref<string | null>
  hasMore: Ref<boolean>
}

/** The detail loader checks the current article and session before applying the entire comment page. */
export function articleCommentsSection<T extends { comments: ArticleCommentView[] }>(
  pagination?: CommentPagination, fetcher: typeof fetchArticleComments = fetchArticleComments
) {
  return {
    fetcher,
    apply(detail: T, page: Awaited<ReturnType<typeof fetchArticleComments>>): T {
      if (pagination) {
        pagination.cursor.value = page.nextCursor
        pagination.hasMore.value = page.hasMore
      }
      return { ...detail, comments: page.items }
    }
  }
}

export interface ArticleCommentSubmitPayload {
  content: string
  parentId?: string
  replyToUserId?: string
  /** 输入框里点选的 @ 对象；服务端据此发提及通知并回显名单 */
  mentions?: Array<{ id: string, label: string }>
  /** 已上传的贴图地址，随正文一起转成 <img> 块 */
  images?: string[]
}

export interface UseArticleCommentsOptions {
  articleId: MaybeRefOrGetter<string>
  comments: WritableComputedRef<ArticleCommentView[]>
  cursor: Ref<string | null>
  hasMore: Ref<boolean>
  apiBase: MaybeRefOrGetter<string | undefined>
  isAuthenticated: MaybeRefOrGetter<boolean>
  allowCreation: MaybeRefOrGetter<boolean>
  count?: MaybeRefOrGetter<number | null | undefined>
  onLoginRequired: () => void
  onCountChange?: (delta: number) => void
  onSubmitSuccess?: () => void
  onError?: (error: unknown) => void
  onCommentsClosed?: () => void | Promise<void>
  pageSize?: number
  services?: Partial<ArticleCommentServices>
}

interface ArticleCommentServices {
  fetchPage: typeof fetchArticleComments
  post: typeof postArticleComment
  setLike: typeof setCommentLike
}

const DEFAULT_SERVICES: ArticleCommentServices = {
  fetchPage: fetchArticleComments,
  post: postArticleComment,
  setLike: setCommentLike
}

/**
 * Shared article-comment orchestration for every content detail page.
 *
 * The visual component remains `CommentPanel`; this composable owns transport, pagination,
 * optimistic reaction updates and immutable tree replacement so VIDEO/MUSIC/future article
 * types cannot drift into subtly different comment behavior.
 */
export function useArticleComments(options: UseArticleCommentsOptions) {
  const services = { ...DEFAULT_SERVICES, ...options.services }
  const submitting = ref(false)
  const loadingMore = ref(false)
  const likingIds = ref<string[]>([])
  /** 详情接口内嵌的首屏评论就是最新序，所以默认 latest；切到 hot 时整页重拉。 */
  const sort = ref<ArticleCommentSort>('latest')
  const { sessionKey } = useAuthSession()
  const identity = computed(() => JSON.stringify([toValue(options.articleId), sessionKey.value]))
  const actions = useRequestScope(identity)
  const pages = useRequestScope(identity)
  const totalCount = computed(() => {
    const supplied = options.count === undefined ? undefined : toValue(options.count)
    return typeof supplied === 'number' && Number.isFinite(supplied)
      ? Math.max(0, supplied)
      : options.comments.value.length
  })

  async function submit(payload: ArticleCommentSubmitPayload) {
    if (!toValue(options.isAuthenticated)) {
      options.onLoginRequired()
      return
    }
    const articleId = toValue(options.articleId)
    if (!articleId || submitting.value || !toValue(options.allowCreation)) return
    const text = payload.content.trim()
    const images = payload.images ?? []
    if (!text && !images.length) return
    // 编辑框是纯文本，后端存的是净化后的富文本：换行转 <br>、``` 转 pre/code、附件转 <img>，
    // 点选的 @ 对象还原成 span[data-mention]。与论坛回复走同一个转换。
    const content = commentTextToHtml(text, payload.mentions, images)

    const request = actions.begin()
    submitting.value = true
    try {
      const comment = await services.post(articleId, {
        content,
        parentId: payload.parentId ?? null,
        replyToUserId: payload.replyToUserId ?? null,
        mentionUserIds: payload.mentions?.map(mention => mention.id) ?? []
      }, { apiBase: toValue(options.apiBase), signal: request.signal })
      if (!request.current()) return
      options.comments.value = insertComment(options.comments.value, comment, payload.parentId)
      options.onCountChange?.(1)
      options.onSubmitSuccess?.()
    } catch (error) {
      if (error instanceof ApiError) error.silent = true
      if (!request.current()) return
      options.onError?.(error)
      if (isCommentsClosedError(error)) await options.onCommentsClosed?.()
    } finally {
      if (request.current()) submitting.value = false
      request.finish()
    }
  }

  async function loadMore() {
    const articleId = toValue(options.articleId)
    if (!articleId || loadingMore.value || !options.hasMore.value) return
    const request = pages.begin(true)
    loadingMore.value = true
    try {
      const page = await services.fetchPage(articleId, {
        cursor: options.cursor.value,
        size: Math.max(1, Math.min(options.pageSize ?? 20, 50)),
        sort: sort.value,
        apiBase: toValue(options.apiBase), signal: request.signal
      })
      if (!request.current()) return
      options.comments.value = [...options.comments.value, ...page.items]
      options.cursor.value = page.nextCursor
      options.hasMore.value = page.hasMore
    } catch (error) {
      if (request.current()) options.onError?.(error)
    } finally {
      if (request.current()) loadingMore.value = false
      request.finish()
    }
  }

  /** 切换排序：从第一页整体重拉并替换当前列表。 */
  async function changeSort(next: string) {
    const target: ArticleCommentSort = next === 'hot' ? 'hot' : 'latest'
    const articleId = toValue(options.articleId)
    if (!articleId || target === sort.value || loadingMore.value) return
    const request = pages.begin(true)
    loadingMore.value = true
    try {
      const page = await services.fetchPage(articleId, {
        cursor: null,
        size: Math.max(1, Math.min(options.pageSize ?? 20, 50)),
        sort: target,
        apiBase: toValue(options.apiBase), signal: request.signal
      })
      if (!request.current()) return
      sort.value = target
      options.comments.value = page.items
      options.cursor.value = page.nextCursor
      options.hasMore.value = page.hasMore
    } catch (error) {
      if (request.current()) options.onError?.(error)
    } finally {
      if (request.current()) loadingMore.value = false
      request.finish()
    }
  }

  async function toggleLike({ commentId }: { commentId: string }) {
    if (!toValue(options.isAuthenticated)) {
      options.onLoginRequired()
      return
    }
    const articleId = toValue(options.articleId)
    const target = findComment(options.comments.value, commentId)
    if (!articleId || !target || likingIds.value.includes(commentId)) return

    const previous = target.isLiked
    const request = actions.begin()
    options.comments.value = replaceComment(options.comments.value, commentId, comment => ({
      ...comment,
      isLiked: !previous,
      likes: Math.max(0, comment.likes + (previous ? -1 : 1))
    }))
    likingIds.value = [...likingIds.value, commentId]

    try {
      const actual = await services.setLike(articleId, commentId, !previous, {
        apiBase: toValue(options.apiBase), signal: request.signal
      })
      if (!request.current()) return
      if (actual !== !previous) {
        options.comments.value = replaceComment(options.comments.value, commentId, comment => ({
          ...comment,
          isLiked: actual,
          likes: Math.max(0, comment.likes + (actual ? 1 : -1))
        }))
      }
    } catch (error) {
      if (!request.current()) return
      options.comments.value = replaceComment(options.comments.value, commentId, comment => ({
        ...comment,
        isLiked: previous,
        likes: Math.max(0, comment.likes + (previous ? 1 : -1))
      }))
      options.onError?.(error)
    } finally {
      if (request.current()) likingIds.value = likingIds.value.filter(id => id !== commentId)
      request.finish()
    }
  }

  function resetPagination() {
    pages.invalidate()
    actions.invalidate()
    submitting.value = false
    options.cursor.value = null
    options.hasMore.value = true
    loadingMore.value = false
    likingIds.value = []
    // 换文章后首屏评论重新来自详情内嵌数据（最新序）
    sort.value = 'latest'
  }

  watch(identity, resetPagination, { flush: 'sync' })

  return {
    submitting,
    loadingMore,
    likingIds,
    totalCount,
    sort,
    submit,
    loadMore,
    changeSort,
    toggleLike,
    resetPagination
  }
}

/** 按业务码判断，不匹配文案——文案会随语言和后端措辞变化。 */
function isCommentsClosedError(error: unknown): boolean {
  return error instanceof ApiError && error.code === ApiBusinessCode.COMMENTS_CLOSED
}

function insertComment(
  roots: ArticleCommentView[],
  comment: ArticleCommentView,
  parentId?: string
): ArticleCommentView[] {
  if (!parentId) return [comment, ...roots]
  return roots.map(root => root.id === parentId
    ? { ...root, children: [...(root.children ?? []), comment] }
    : root)
}

function findComment(roots: ArticleCommentView[], commentId: string): ArticleCommentView | null {
  for (const root of roots) {
    if (root.id === commentId) return root
    const child = root.children?.find(item => item.id === commentId)
    if (child) return child
  }
  return null
}

/** Preserve untouched root references so reply editors and other child state stay mounted. */
function replaceComment(
  roots: ArticleCommentView[],
  commentId: string,
  update: (comment: ArticleCommentView) => ArticleCommentView
): ArticleCommentView[] {
  let changed = false
  const next = roots.map((root) => {
    if (root.id === commentId) {
      changed = true
      return update(root)
    }
    const childIndex = root.children?.findIndex(child => child.id === commentId) ?? -1
    if (childIndex < 0 || !root.children) return root
    const children = [...root.children]
    const child = children[childIndex]
    if (!child) return root
    children[childIndex] = update(child)
    changed = true
    return { ...root, children }
  })
  return changed ? next : roots
}
