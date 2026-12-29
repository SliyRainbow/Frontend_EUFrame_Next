import { computed, ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import {
  fetchMyMerchantApplication,
  submitMerchantApplication,
  withdrawMerchantApplication,
  type SubmitMerchantApplicationInput
} from '../../features/commerce/api/merchantApplication'
import { canReapply, type MerchantApplication } from '../../features/commerce/model/merchantApplication'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'

export interface UseMerchantApplicationOptions {
  /** 测试注入用；生产走默认 fetcher。 */
  loader?: (signal: AbortSignal) => Promise<MerchantApplication | null>
  submitter?: (input: SubmitMerchantApplicationInput, signal: AbortSignal) => Promise<MerchantApplication>
  withdrawer?: (applicationId: string, signal: AbortSignal) => Promise<MerchantApplication>
}

/**
 * 入驻申请的页面状态。
 *
 * <p>提交与撤回各有独立的 busy 标记而不是共用一个：两个动作会同时出现在界面上，
 * 共用会让点了撤回却把提交按钮也转成加载态。</p>
 *
 * <p>失败不在这里做提示——`unwrap` 已经把 ApiError 交给全局错误钩子弹 toast。
 * 这里只负责把状态复位，避免按钮永远卡在加载中。</p>
 */
export function useMerchantApplication(options: UseMerchantApplicationOptions = {}) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const { sessionKey } = useAuthSession()
  const reads = useRequestScope(sessionKey)
  const writes = useRequestScope(sessionKey)
  const load = options.loader ?? ((signal: AbortSignal) => fetchMyMerchantApplication({ apiBase, signal }))
  const send = options.submitter ?? ((input: SubmitMerchantApplicationInput, signal: AbortSignal) =>
    submitMerchantApplication(input, { apiBase, signal }))
  const drop = options.withdrawer ?? ((applicationId: string, signal: AbortSignal) =>
    withdrawMerchantApplication(applicationId, { apiBase, signal }))

  const application = ref<MerchantApplication | null>(null)
  const loading = ref(false)
  const loaded = ref(false)
  const failed = ref(false)
  const error = ref<unknown>(null)
  const submitting = ref(false)
  const withdrawing = ref(false)

  const status = computed(() => application.value?.status ?? null)
  const canSubmit = computed(() => loaded.value && canReapply(application.value))
  watch(sessionKey, () => {
    application.value = null
    loading.value = loaded.value = failed.value = submitting.value = withdrawing.value = false
    error.value = null
  }, { flush: 'sync' })

  async function refresh() {
    if (loading.value) return
    const request = reads.begin(true)
    loading.value = true
    try {
      const result = await load(request.signal)
      if (!request.current()) return
      application.value = result
      loaded.value = true
      failed.value = false
      error.value = null
    } catch (caught) {
      if (request.current()) {
        failed.value = true
        error.value = caught
      }
    } finally {
      if (request.current()) loading.value = false
      request.finish()
    }
  }

  async function submit(input: SubmitMerchantApplicationInput) {
    if (submitting.value || withdrawing.value || !canSubmit.value) return false
    const request = writes.begin()
    submitting.value = true
    try {
      const result = await send(input, request.signal)
      if (!request.current()) return false
      reads.invalidate()
      loading.value = failed.value = false
      error.value = null
      application.value = result
      return true
    } catch (failure) {
      if (request.current()) throw failure
      return false
    } finally {
      if (request.current()) submitting.value = false
      request.finish()
    }
  }

  async function withdraw() {
    const current = application.value
    if (!current || withdrawing.value || submitting.value) return false
    const request = writes.begin()
    withdrawing.value = true
    try {
      const result = await drop(current.id, request.signal)
      if (!request.current()) return false
      reads.invalidate()
      loading.value = failed.value = false
      error.value = null
      application.value = result
      return true
    } catch (failure) {
      if (request.current()) throw failure
      return false
    } finally {
      if (request.current()) withdrawing.value = false
      request.finish()
    }
  }

  return { application, status, loading, loaded, failed, error, submitting, withdrawing, canSubmit, refresh, submit, withdraw }
}
