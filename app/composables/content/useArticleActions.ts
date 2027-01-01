import { computed, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { useI18n } from '#imports'
import { useAuthDialog } from '../auth/useAuthDialog'
import { useFeedback } from '../ui/useFeedback'
import { useSharePoster, type SharePosterPayload } from '../ui/useSharePoster'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope, type ScopedRequest } from '../ui/useRequestScope'
import { useCollectionPicker } from './useCollectionPicker'
import {
  fetchArticleActionStatus,
  setArticleCollected,
  setArticleLike,
  type ArticleActionStatus,
  type ArticleInteractionOptions
} from '../../features/content/api/articleActions'
import type { ArticleActionView } from '../../features/content/api/articleDetail'

type ActionHandler = () => void | Promise<void>
type SetService = (id: string, input: ArticleInteractionOptions, active?: boolean) => Promise<boolean>
type InteractionServices = {
  fetchStatus: typeof fetchArticleActionStatus
  setLike: SetService
  setCollect: SetService
}

export interface UseArticleActionsOptions {
  articleId: MaybeRefOrGetter<string>
  actions: Ref<ArticleActionView[]>
  isAuthenticated: MaybeRefOrGetter<boolean>
  apiBase?: MaybeRefOrGetter<string | undefined>
  initialStatus?: MaybeRefOrGetter<ArticleActionStatus>
  onStatusChange?: (status: ArticleActionStatus) => void
  title?: MaybeRefOrGetter<string>
  sharePayload?: MaybeRefOrGetter<SharePosterPayload | null>
  customHandlers?: Partial<Record<string, ActionHandler>>
  commentSelector?: string
  /** 是否在点击收藏时打开多收藏夹选择弹窗（默认开启，除非显式传入自定义 setCollect 覆盖）。 */
  collectionPicker?: boolean
  services?: Partial<InteractionServices>
}

export function useArticleActions(options: UseArticleActionsOptions) {
  const { t } = useI18n()
  const { openAuthDialog } = useAuthDialog()
  const feedback = useFeedback()
  const { openSharePoster } = useSharePoster()
  const { openCollectionPicker } = useCollectionPicker()
  const { sessionKey } = useAuthSession()
  const identity = computed(() => JSON.stringify([toValue(options.articleId), sessionKey.value]))
  const writes = useRequestScope(identity)
  const reads = useRequestScope(identity)
  let activeReadRequest: ScopedRequest | null = null
  let syncedIdentity: string | null = null
  const status = ref<ArticleActionStatus>({ ...toValue(options.initialStatus ?? { liked: false, collected: false }) })
  const busyKeys = ref<string[]>([])
  const services: InteractionServices = {
    fetchStatus: options.services?.fetchStatus ?? fetchArticleActionStatus,
    setLike: options.services?.setLike ?? setArticleLike,
    setCollect: options.services?.setCollect ?? setArticleCollected
  }

  const activeKeys = computed(() => [status.value.liked ? 'like' : '', status.value.collected ? 'favorite' : ''].filter(Boolean))

  function interactionOptions(): ArticleInteractionOptions {
    return { apiBase: toValue(options.apiBase) }
  }

  function setStatus(next: ArticleActionStatus) {
    status.value = next
    options.onStatusChange?.(next)
  }

  function initialize(next?: ArticleActionStatus) {
    const currentIdentity = identity.value
    if (next === undefined && syncedIdentity === currentIdentity) {
      options.onStatusChange?.(status.value)
      return
    }
    const resolved = next ?? toValue(options.initialStatus ?? { liked: false, collected: false })
    if (activeReadRequest?.current()) {
      setStatus({ liked: Boolean(resolved.liked), collected: Boolean(resolved.collected) })
      return
    }
    reads.invalidate()
    setStatus({ liked: Boolean(resolved.liked), collected: Boolean(resolved.collected) })
  }

  function actionCount(key: string): string | undefined {
    return options.actions.value.find(action => action.key === key)?.count
  }

  function bumpActionCount(key: string, delta: number) {
    const action = options.actions.value.find(item => item.key === key)
    if (!action?.count || !Number.isFinite(Number(action.count))) return
    options.actions.value = options.actions.value.map(item => item.key === key
      ? { ...item, count: String(Math.max(0, Number(item.count) + delta)) }
      : item)
  }

  function setBusy(key: string, busy: boolean) {
    busyKeys.value = busy
      ? [...new Set([...busyKeys.value, key])]
      : busyKeys.value.filter(item => item !== key)
  }

  async function refresh() {
    const id = toValue(options.articleId)
    if (!id) return
    if (!toValue(options.isAuthenticated)) {
      setStatus({ liked: false, collected: false })
      return
    }
    if (busyKeys.value.length) return
    const currentIdentity = identity.value
    const request = reads.begin(true)
    activeReadRequest = request
    try {
      const result = await services.fetchStatus(id, { ...interactionOptions(), signal: request.signal })
      if (request.current()) {
        syncedIdentity = currentIdentity
        setStatus(result)
      }
    } catch (err) {
      if (request.current() && typeof console !== 'undefined') console.warn('[useArticleActions] 加载交互状态失败：', err)
    } finally {
      if (activeReadRequest === request) activeReadRequest = null
      request.finish()
    }
  }

  async function toggle(key: 'like' | 'favorite') {
    if (!toValue(options.isAuthenticated)) return openAuthDialog('login')
    const id = toValue(options.articleId)
    if (!id || busyKeys.value.includes(key)) return
    const field = key === 'like' ? 'liked' : 'collected'
    const previous = status.value[field]
    const optimistic = !previous
    reads.invalidate()
    const request = writes.begin()
    setBusy(key, true)
    setStatus({ ...status.value, [field]: optimistic })
    bumpActionCount(key, previous ? -1 : 1)
    try {
      const setter = key === 'like' ? services.setLike : services.setCollect
      const actual = await setter(id, { ...interactionOptions(), signal: request.signal }, optimistic)
      if (!request.current()) return
      if (actual !== optimistic) bumpActionCount(key, actual ? 1 : -1)
      setStatus({ ...status.value, [field]: actual })
      feedback.success(actual
        ? t(key === 'like' ? 'feedback.actions.liked' : 'feedback.actions.collected')
        : t(key === 'like' ? 'feedback.actions.unliked' : 'feedback.actions.uncollected'))
    } catch (err) {
      if (!request.current()) return
      setStatus({ ...status.value, [field]: previous })
      bumpActionCount(key, previous ? 1 : -1)
      feedback.error(err instanceof Error ? err : undefined)
    } finally {
      if (request.current()) setBusy(key, false)
      request.finish()
    }
  }

  watch(identity, () => {
    activeReadRequest = null
    syncedIdentity = null
    status.value = { liked: false, collected: false }
    busyKeys.value = []
  }, { flush: 'sync' })
  watch(identity, () => { void refresh() })

  async function share() {
    if (typeof window === 'undefined') return
    const poster = toValue(options.sharePayload)
    if (poster) {
      openSharePoster(poster)
      return
    }
    const url = window.location.href
    const title = toValue(options.title) || undefined
    const nav = window.navigator as Navigator & { share?: (data: { url: string, title?: string }) => Promise<void> }
    if (typeof nav.share === 'function') await nav.share({ url, title }).catch(() => undefined)
    else await nav.clipboard?.writeText(url).catch(() => undefined)
  }

  function scrollToComments() {
    if (typeof document === 'undefined') return
    document.querySelector(options.commentSelector ?? '[data-testid="comment-panel"]')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }

  const useFolderPicker = options.collectionPicker
    ?? (options.services?.setCollect === undefined || options.services.setCollect === setArticleCollected)

  function openFavoritePicker() {
    if (!toValue(options.isAuthenticated)) return openAuthDialog('login')
    const id = toValue(options.articleId)
    if (!id) return
    openCollectionPicker({
      articleId: id,
      title: toValue(options.title) ?? '',
      apiBase: toValue(options.apiBase),
      onMembershipChange: ({ collected }) => {
        if (toValue(options.articleId) !== id) return
        if (collected !== status.value.collected) {
          bumpActionCount('favorite', collected ? 1 : -1)
          setStatus({ ...status.value, collected })
        }
      }
    })
  }

  async function handleAction({ key }: { key: string }) {
    if (busyKeys.value.includes(key)) return
    if (key === 'like') return toggle('like')
    if (key === 'favorite') {
      if (useFolderPicker) return openFavoritePicker()
      return toggle('favorite')
    }
    if (key === 'comment') return scrollToComments()
    if (key === 'share') return share()
    await options.customHandlers?.[key]?.()
  }

  return { status, activeKeys, busyKeys, actionCount, bumpActionCount, initialize, refresh, handleAction }
}
