/**
 * 审核台上的一篇稿件：打开、处置。每个动作都带着打开时的版本号——作者在审核期间又保存过、
 * 或别的审核员先处理了，后端报冲突，由页面提示刷新。动作完成后回列表还是打开下一篇由页面决定。
 */
import { ref } from 'vue'
import { useRuntimeConfig } from '#imports'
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
  let latestRequest = 0

  /** 只认最后一次打开的：连点两篇时先发出的请求晚回来不能盖掉后打开的那篇 */
  async function open(id: string) {
    const request = ++latestRequest
    loading.value = true
    try {
      const loaded = await fetchReviewDetail(id, { apiBase })
      if (request === latestRequest) detail.value = loaded
    } finally {
      if (request === latestRequest) loading.value = false
    }
  }

  function close() {
    latestRequest++
    loading.value = false
    detail.value = null
  }

  /** 对打开着的这一篇执行一个动作，返回动作针对的那一版稿件；没有打开的稿件或上一个动作还没完成时什么也不做 */
  async function act(run: (current: ContentReviewDetail) => Promise<unknown>): Promise<ContentReviewDetail | null> {
    const current = detail.value
    if (!current || busy.value) return null
    busy.value = true
    try {
      await run(current)
      return current
    } finally {
      busy.value = false
    }
  }

  function approve(note?: string) {
    return act(current => reviewContent(current.id, 'approve', { note, version: current.version }, { apiBase }))
  }

  function moderate(action: ModerationAction, reason: ModerationReason, note?: string) {
    return act((current) => {
      const input = { ...reason, note, version: current.version }
      if (action === 'reject') return reviewContent(current.id, 'reject', input, { apiBase })
      if (action === 'takeDown') return takeDownContent(current.id, input, { apiBase })
      return deleteContentByModerator(current.id, input, { apiBase })
    })
  }

  /** 修订保存后重新载入：版本、媒体、审核历史都变了 */
  async function revise(payload: ModeratorRevisionPayload) {
    const revised = await act(current => reviseContentByModerator(current.id, payload, { apiBase }))
    if (revised) await open(revised.id)
    return revised
  }

  return { detail, loading, busy, open, close, approve, moderate, revise }
}
