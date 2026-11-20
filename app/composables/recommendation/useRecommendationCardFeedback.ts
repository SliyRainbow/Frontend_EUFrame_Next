import { ref, shallowRef, watch } from 'vue'
import { useRuntimeConfig, useState } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useContentFeedInvalidation } from '../content/useContentFeed'
import { fetchNotInterestedOptions } from '../../features/recommendation/api/recommendation-explanation'
import { markNotInterested, undoNotInterested } from '../../features/recommendation/api/not-interested'
import { reportRecommendationClick, reportRecommendationExposure } from '../../features/recommendation/api/recommendations'
import type {
  NotInterestedOptions,
  NotInterestedTarget,
  RecommendationReason,
  RecommendationTracking
} from '../../features/recommendation/model/recommendation'

/**
 * Shared content-card feedback, provided once by the app shell.
 * Menu options load on interaction and use a bounded cache. Successful feedback
 * invalidates recommendation feeds; chronological and trending orders stay intact.
 * Account changes discard local state and pending responses from the previous user.
 */
export interface RecommendationCardFeedback {
  /** 这张卡说过的不感兴趣；没说过为 undefined */
  targetOf: (articleId: string) => NotInterestedTarget | undefined
  /** 取过的菜单项；没取过或正在取为 undefined */
  optionsOf: (articleId: string) => NotInterestedOptions | undefined
  /** 这张卡有请求在途：菜单与撤销暂不响应 */
  isBusy: (articleId: string) => boolean
  prefetchOptions: (articleId: string) => void
  markNotInterested: (articleId: string, target: NotInterestedTarget) => Promise<boolean>
  undo: (articleId: string) => Promise<boolean>
  /** 他点开了这张卡；没有理由（不是个性化推荐）时什么也不做 */
  recordOpen: (articleId: string, reason: RecommendationReason | undefined, tracking?: RecommendationTracking) => void
}

export function useRecommendationCardFeedback(): RecommendationCardFeedback {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { sessionKey } = useAuthSession()
  const invalidateFeeds = useContentFeedInvalidation(key => key.endsWith(':recommended'))

  const dismissed = useState<Record<string, NotInterestedTarget>>('recommendation-card-feedback', () => ({}))
  const options = shallowRef(new Map<string, NotInterestedOptions>())
  const busy = ref<string[]>([])
  const loadingOptions = new Set<string>()
  const reported = new Set<string>()
  let generation = 0

  function prefetchOptions(articleId: string): void {
    if (options.value.has(articleId) || loadingOptions.has(articleId)) return
    const current = generation
    loadingOptions.add(articleId)
    fetchNotInterestedOptions(articleId, { apiBase })
      .then((loaded) => {
        if (current !== generation) return
        const next = new Map(options.value).set(articleId, loaded)
        if (next.size > 200) next.delete(next.keys().next().value!)
        options.value = next
      })
      // 取不到只是菜单少几项，「这部作品」照样能点；请求本身声明了不弹提示
      .catch(() => undefined)
      .finally(() => { if (current === generation) loadingOptions.delete(articleId) })
  }

  async function run(articleId: string, request: () => Promise<void>, apply: () => void): Promise<boolean> {
    if (busy.value.includes(articleId)) return false
    const current = generation
    busy.value = [...busy.value, articleId]
    try {
      await request()
      if (current !== generation) return false
      apply()
      return true
    } catch {
      return false
    } finally {
      if (current === generation) busy.value = busy.value.filter(id => id !== articleId)
    }
  }

  function markTarget(articleId: string, target: NotInterestedTarget): Promise<boolean> {
    if (dismissed.value[articleId]) return Promise.resolve(false)
    return run(articleId, () => markNotInterested(target, { apiBase }), () => {
      dismissed.value = { ...dismissed.value, [articleId]: target }
      invalidateFeeds()
    })
  }

  function undo(articleId: string): Promise<boolean> {
    const target = dismissed.value[articleId]
    if (!target) return Promise.resolve(false)
    return run(articleId, () => undoNotInterested(target, { apiBase }), () => {
      const next: Record<string, NotInterestedTarget> = { ...dismissed.value }
      for (const [id, dismissedTarget] of Object.entries(next)) {
        if (dismissedTarget.kind === target.kind && dismissedTarget.id === target.id) delete next[id]
      }
      dismissed.value = next
      invalidateFeeds()
    })
  }

  function recordOpen(articleId: string, reason: RecommendationReason | undefined, tracking?: RecommendationTracking): void {
    const key = `${tracking?.batchId ?? 'legacy'}:${articleId}`
    if (!reason || reported.has(key)) return
    reported.add(key)
    if (reported.size > 1000) reported.delete(reported.values().next().value!)
    const request = tracking ? reportRecommendationExposure(tracking, [articleId], true, { apiBase })
      : reportRecommendationClick(articleId, reason.channel, { apiBase })
    request.catch(() => { reported.delete(key) })
  }

  watch(sessionKey, () => {
    generation++
    dismissed.value = {}
    options.value = new Map()
    busy.value = []
    loadingOptions.clear()
    reported.clear()
  })

  return {
    targetOf: articleId => dismissed.value[articleId],
    optionsOf: articleId => options.value.get(articleId),
    isBusy: articleId => busy.value.includes(articleId),
    prefetchOptions,
    markNotInterested: markTarget,
    undo,
    recordOpen
  }
}
