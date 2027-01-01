import { ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import { fetchMerchantEvaluations, replyEvaluation } from '../../features/commerce/api/merchantEvaluation'
import type { EvaluationPage } from '../../features/commerce/api/productEvaluation'
import type { EvaluationReplyFilter, PublicEvaluation } from '../../features/commerce/model/evaluation'
import { ApiError } from '../../services/http'
import { useMerchantPaginatedList } from './useMerchantPaginatedList'

export interface UseMerchantEvaluationsOptions {
  pageSize?: number
  /** 测试注入用；生产走默认 fetcher。 */
  loader?: (params: { replied: EvaluationReplyFilter, page: number, size: number }, signal: AbortSignal) => Promise<EvaluationPage<PublicEvaluation>>
  replier?: (evaluationId: string, content: string, signal: AbortSignal) => Promise<PublicEvaluation>
}

const DEFAULT_PAGE_SIZE = 20

/**
 * 商户后台"评价"的页面状态：本店收到的评价，按回复与否筛选，逐条回复。
 *
 * <p>与 useMerchantOrders 同构：`pending` 管整张表，`busyId` 只锁正在回复的那一条。</p>
 *
 * <p>回复成功就地替换那一条，<strong>不</strong>因为它离开了「待回复」筛选就重拉：
 * 刚写完的回复一闪就没了，店主会以为没发出去。下次换页或换筛选时它自然归位。</p>
 */
export function useMerchantEvaluations(options: UseMerchantEvaluationsOptions = {}) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE

  const load: NonNullable<UseMerchantEvaluationsOptions['loader']> = options.loader ?? ((params, signal) =>
    fetchMerchantEvaluations(params, { apiBase, signal }))
  const reply = options.replier ?? ((evaluationId: string, content: string, signal: AbortSignal) =>
    replyEvaluation(evaluationId, content, { apiBase, signal }))

  /** 正在回复的评价 id；只锁那一条的按钮。 */
  const busyId = ref<string | null>(null)
  const {
    items: evaluations,
    filter: replied,
    page,
    totalPages,
    totalElements,
    pending,
    loaded,
    failed,
    reads,
    writes,
    refresh,
    setFilter: filterBy,
    goToPage
  } = useMerchantPaginatedList<PublicEvaluation, EvaluationReplyFilter>({
    initialFilter: 'all',
    pageSize,
    load: ({ filter, page: targetPage, size }, signal) =>
      load({ replied: filter, page: targetPage, size }, signal),
    onIdentityReset: () => { busyId.value = null }
  })

  /** 回复；成功返回 true。一条评价只能回复一次，服务端对重复回复给 409。 */
  async function replyTo(evaluationId: string, content: string): Promise<boolean> {
    if (busyId.value) return false
    const request = writes.begin()
    busyId.value = evaluationId
    try {
      const updated = await reply(evaluationId, content, request.signal)
      if (!request.current()) return false
      reads.invalidate()
      pending.value = false
      evaluations.value = evaluations.value.map(item => (item.id === evaluationId ? updated : item))
      return true
    } catch (failure) {
      if (request.current()) throw failure
      if (failure instanceof ApiError) failure.silent = true
      return false
    } finally {
      if (request.current()) busyId.value = null
      request.finish()
    }
  }

  return {
    evaluations, replied, page, totalPages, totalElements, pending, loaded, failed, busyId,
    refresh, filterBy, goToPage, replyTo
  }
}
