import { ref, shallowRef, watch } from 'vue'
import { useRuntimeConfig, useState } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { fetchNotInterestedOptions } from '../../features/recommendation/api/recommendation-explanation'
import { markNotInterested, undoNotInterested } from '../../features/recommendation/api/not-interested'
import { reportRecommendationClick } from '../../features/recommendation/api/recommendations'
import type {
  NotInterestedOptions,
  NotInterestedTarget,
  RecommendationReason
} from '../../features/recommendation/model/recommendation'

/**
 * 首页推荐卡片上他对推荐的反馈：明确的「不感兴趣」，和隐式的「点开了」（线上指标，见 recordOpen）。
 *
 * - 菜单项懒取：指针移到 ⋯ 上或键盘聚焦时才问服务端，这张卡还能对谁说不感兴趣——作者（不是他本人时）
 *   和与他兴趣对上的标签；「这部作品」一项不用等。取过的按作品记住，同一张卡不再问。
 * - 说了之后卡片原位盖上提示和「撤销」，不从列表里抽走：瀑布流不必重排，撤销也有个落点。
 *   服务端当场作废他已排好的推荐，往下翻到的就是去掉这些之后的。
 * - 标记状态放在 useState：离开首页再回来（列表来自缓存），盖着的仍然盖着；换人时清空。
 * - 点开一张卡：带上卡片上显示的理由报给服务端，算各路召回的点击率。同一张卡只报一次（服务端也按人去重），
 *   尽力而为——报不上去不提示，也不挡着他打开作品。
 *
 * 一个首页只建一份，传给各张卡片：每张卡各建一份会各挂一个会话侦听。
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
  recordOpen: (articleId: string, reason: RecommendationReason | undefined) => void
}

export function useRecommendationCardFeedback(): RecommendationCardFeedback {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { sessionKey } = useAuthSession()

  const dismissed = useState<Record<string, NotInterestedTarget>>('recommendation-card-feedback', () => ({}))
  const options = shallowRef<Record<string, NotInterestedOptions>>({})
  const busy = ref<string[]>([])
  const loadingOptions = new Set<string>()
  const reported = new Set<string>()
  let generation = 0

  function prefetchOptions(articleId: string): void {
    if (options.value[articleId] || loadingOptions.has(articleId)) return
    const current = generation
    loadingOptions.add(articleId)
    fetchNotInterestedOptions(articleId, { apiBase })
      .then((loaded) => {
        if (current === generation) options.value = { ...options.value, [articleId]: loaded }
      })
      // 取不到只是菜单少几项，「这部作品」照样能点；请求本身声明了不弹提示
      .catch(() => undefined)
      .finally(() => loadingOptions.delete(articleId))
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
    })
  }

  function undo(articleId: string): Promise<boolean> {
    const target = dismissed.value[articleId]
    if (!target) return Promise.resolve(false)
    return run(articleId, () => undoNotInterested(target, { apiBase }), () => {
      const next = { ...dismissed.value }
      delete next[articleId]
      dismissed.value = next
    })
  }

  function recordOpen(articleId: string, reason: RecommendationReason | undefined): void {
    if (!reason || reported.has(articleId)) return
    reported.add(articleId)
    reportRecommendationClick(articleId, reason.channel, { apiBase }).catch(() => undefined)
  }

  watch(sessionKey, () => {
    generation++
    dismissed.value = {}
    options.value = {}
    busy.value = []
    loadingOptions.clear()
    reported.clear()
  })

  return {
    targetOf: articleId => dismissed.value[articleId],
    optionsOf: articleId => options.value[articleId],
    isBusy: articleId => busy.value.includes(articleId),
    prefetchOptions,
    markNotInterested: markTarget,
    undo,
    recordOpen
  }
}
