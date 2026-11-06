/**
 * 审核台上的一篇稿件：打开、处置。每个动作都带着打开时的版本号——作者在审核期间又保存过、
 * 或别的审核员先处理了，后端报冲突，由页面提示刷新。动作完成后回列表还是打开下一篇由页面决定。
 */
import { computed, ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import {
  deleteContentByModerator,
  fetchReviewDetail,
  reviewContent,
  reviseContentByModerator,
  takeDownContent,
  type ModeratorRevisionPayload
} from '../../features/content/api/content-review'
import type { ContentReviewDetail, ModerationAction, ModerationReason } from '../../features/content/model/content-review'

export function useReviewWorkbench() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const detail = ref<ContentReviewDetail | null>(null)
  const loading = ref(false)
  const busy = ref(false)
  const articleId = ref('')
  const { sessionKey } = useAuthSession()
  const identity = computed(() => JSON.stringify([sessionKey.value, articleId.value]))
  const reads = useRequestScope(identity)
  const writes = useRequestScope(identity)
  watch(identity, () => {
    detail.value = null
    loading.value = busy.value = false
  }, { flush: 'sync' })

  /** 只认最后一次打开的：连点两篇时先发出的请求晚回来不能盖掉后打开的那篇 */
  async function open(id: string) {
    articleId.value = id
    const request = reads.begin(true)
    loading.value = true
    try {
      const loaded = await fetchReviewDetail(id, { apiBase, signal: request.signal })
      if (request.current()) detail.value = loaded
    } catch (error) {
      if (request.current()) throw error
    } finally {
      if (request.current()) loading.value = false
      request.finish()
    }
  }

  function close() {
    reads.invalidate()
    writes.invalidate()
    articleId.value = ''
    loading.value = false
    detail.value = null
  }

  /** 对打开着的这一篇执行一个动作，返回动作针对的那一版稿件；没有打开的稿件或上一个动作还没完成时什么也不做 */
  async function act(run: (current: ContentReviewDetail, signal: AbortSignal) => Promise<unknown>): Promise<ContentReviewDetail | null> {
    const current = detail.value
    if (!current || busy.value) return null
    const request = writes.begin()
    busy.value = true
    try {
      await run(current, request.signal)
      return request.current() ? current : null
    } catch (error) {
      if (request.current()) throw error
      return null
    } finally {
      if (request.current()) busy.value = false
      request.finish()
    }
  }

  function approve(note?: string) {
    return act((current, signal) => reviewContent(current.id, 'approve', { note, version: current.version }, { apiBase, signal }))
  }

  function moderate(action: ModerationAction, reason: ModerationReason, note?: string) {
    return act((current, signal) => {
      const input = { ...reason, note, version: current.version }
      if (action === 'reject') return reviewContent(current.id, 'reject', input, { apiBase, signal })
      if (action === 'takeDown') return takeDownContent(current.id, input, { apiBase, signal })
      return deleteContentByModerator(current.id, input, { apiBase, signal })
    })
  }

  /** 修订保存后重新载入：版本、媒体、审核历史都变了 */
  async function revise(payload: ModeratorRevisionPayload) {
    const request = writes.begin()
    try {
      const revised = await act((current, signal) => reviseContentByModerator(current.id, payload, { apiBase, signal }))
      if (revised) await open(revised.id)
      return request.current() ? revised : null
    } finally { request.finish() }
  }

  return { detail, loading, busy, open, close, approve, moderate, revise }
}
