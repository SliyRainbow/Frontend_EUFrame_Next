import { computed, ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { fetchMerchantEvaluations, replyEvaluation } from '../../features/commerce/api/merchant-evaluation'
import type { EvaluationPage } from '../../features/commerce/api/product-evaluation'
import type { EvaluationReplyFilter, PublicEvaluation } from '../../features/commerce/model/evaluation'
import { ApiError } from '../../services/http'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'

export interface UseMerchantEvaluationsOptions {
  pageSize?: number
  /** 测试注入用；生产走默认 fetcher。 */
  loader?: (params: { replied: EvaluationReplyFilter; page: number; size: number }, signal: AbortSignal) => Promise<EvaluationPage<PublicEvaluation>>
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

  const evaluations = ref<PublicEvaluation[]>([])
  const replied = ref<EvaluationReplyFilter>('all')
  const page = ref(1)
  const totalPages = ref(0)
  const totalElements = ref(0)
  const pending = ref(false)
  const loaded = ref(false)
  const failed = ref(false)
  /** 正在回复的评价 id；只锁那一条的按钮。 */
  const busyId = ref<string | null>(null)
  const { sessionKey, isAuthenticated } = useAuthSession()
  const identity = computed(() => JSON.stringify([sessionKey.value, replied.value, page.value]))
  const reads = useRequestScope(identity)
  const writes = useRequestScope(identity)
  watch(identity, () => {
    evaluations.value = []
    totalPages.value = totalElements.value = 0
    pending.value = loaded.value = failed.value = false
    busyId.value = null
  }, { flush: 'sync' })
  watch(sessionKey, () => { if (isAuthenticated.value) void refresh() })

  async function refresh(): Promise<void> {
    const request = reads.begin(true)
    pending.value = true
    failed.value = false
    try {
      const result = await load({ replied: replied.value, page: page.value, size: pageSize }, request.signal)
      if (!request.current()) return
      evaluations.value = result.content
      totalPages.value = result.totalPages
      totalElements.value = result.totalElements
      loaded.value = true
    } catch (failure) {
      if (request.current()) failed.value = true
      else if (failure instanceof ApiError) failure.silent = true
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  /** 换筛选就回到第一页。 */
  async function filterBy(next: EvaluationReplyFilter): Promise<void> {
    replied.value = next
    page.value = 1
    await refresh()
  }

  async function goToPage(next: number): Promise<void> {
    if (next < 1 || (totalPages.value > 0 && next > totalPages.value)) return
    page.value = next
    await refresh()
  }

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
      evaluations.value = evaluations.value.map((item) => (item.id === evaluationId ? updated : item))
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
