import { computed, ref, toValue, watch, type MaybeRefOrGetter, type Ref, type WritableComputedRef } from 'vue'
import {
  fetchArticleComments,
  postArticleComment,
  setCommentLike
} from '../../features/content/api/article-actions'
import type { ArticleCommentView } from '../../features/content/api/article-detail'
import { ApiError } from '../../services/http'

export interface ArticleCommentSubmitPayload {
  content: string
  parentId?: string
  replyToUserId?: string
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
    const content = payload.content.trim()
    if (!content) return

    submitting.value = true
    try {
      const comment = await services.post(articleId, {
        content,
        parentId: payload.parentId ?? null,
        replyToUserId: payload.replyToUserId ?? null
      }, { apiBase: toValue(options.apiBase) })
      options.comments.value = insertComment(options.comments.value, comment, payload.parentId)
      options.onCountChange?.(1)
      options.onSubmitSuccess?.()
    } catch (error) {
      if (error instanceof ApiError) error.silent = true
      options.onError?.(error)
      if (isCommentsClosedError(error)) await options.onCommentsClosed?.()
    } finally {
      submitting.value = false
    }
  }

  async function loadMore() {
    const articleId = toValue(options.articleId)
    if (!articleId || loadingMore.value || !options.hasMore.value) return
    loadingMore.value = true
    try {
      const page = await services.fetchPage(articleId, {
        cursor: options.cursor.value,
        size: Math.max(1, Math.min(options.pageSize ?? 20, 50)),
        apiBase: toValue(options.apiBase)
      })
      options.comments.value = [...options.comments.value, ...page.items]
      options.cursor.value = page.nextCursor
      options.hasMore.value = page.hasMore
    } catch (error) {
      options.onError?.(error)
    } finally {
      loadingMore.value = false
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
    options.comments.value = replaceComment(options.comments.value, commentId, comment => ({
      ...comment,
      isLiked: !previous,
      likes: Math.max(0, comment.likes + (previous ? -1 : 1))
    }))
    likingIds.value = [...likingIds.value, commentId]

    try {
      const actual = await services.setLike(articleId, commentId, !previous, {
        apiBase: toValue(options.apiBase)
      })
      if (actual !== !previous) {
        options.comments.value = replaceComment(options.comments.value, commentId, comment => ({
          ...comment,
          isLiked: actual,
          likes: Math.max(0, comment.likes + (actual ? 1 : -1))
        }))
      }
    } catch (error) {
      options.comments.value = replaceComment(options.comments.value, commentId, comment => ({
        ...comment,
        isLiked: previous,
        likes: Math.max(0, comment.likes + (previous ? 1 : -1))
      }))
      options.onError?.(error)
    } finally {
      likingIds.value = likingIds.value.filter(id => id !== commentId)
    }
  }

  function resetPagination() {
    options.cursor.value = null
    options.hasMore.value = true
    loadingMore.value = false
    likingIds.value = []
  }

  watch(() => toValue(options.articleId), resetPagination)

  return {
    submitting,
    loadingMore,
    likingIds,
    totalCount,
    submit,
    loadMore,
    toggleLike,
    resetPagination
  }
}

function isCommentsClosedError(error: unknown): boolean {
  return error instanceof ApiError && /评论功能.*关闭|评论.*关闭/.test(error.message)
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
