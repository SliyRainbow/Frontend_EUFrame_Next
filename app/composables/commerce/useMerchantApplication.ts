import { computed, ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import {
  fetchMyMerchantApplication,
  submitMerchantApplication,
  withdrawMerchantApplication,
  type SubmitMerchantApplicationInput
} from '../../features/commerce/api/merchant-application'
import { canReapply, type MerchantApplication } from '../../features/commerce/model/merchant-application'

export interface UseMerchantApplicationOptions {
  /** 测试注入用；生产走默认 fetcher。 */
  loader?: () => Promise<MerchantApplication | null>
  submitter?: (input: SubmitMerchantApplicationInput) => Promise<MerchantApplication>
  withdrawer?: (applicationId: string) => Promise<MerchantApplication>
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

  const load = options.loader ?? (() => fetchMyMerchantApplication({ apiBase }))
  const send = options.submitter ?? ((input: SubmitMerchantApplicationInput) =>
    submitMerchantApplication(input, { apiBase }))
  const drop = options.withdrawer ?? ((applicationId: string) =>
    withdrawMerchantApplication(applicationId, { apiBase }))

  const application = ref<MerchantApplication | null>(null)
  const loading = ref(false)
  const loaded = ref(false)
  const submitting = ref(false)
  const withdrawing = ref(false)

  const status = computed(() => application.value?.status ?? null)
  const canSubmit = computed(() => loaded.value && canReapply(application.value))

  async function refresh() {
    loading.value = true
    try {
      application.value = await load()
      loaded.value = true
    } finally {
      loading.value = false
    }
  }

  async function submit(input: SubmitMerchantApplicationInput) {
    if (submitting.value) return
    submitting.value = true
    try {
      application.value = await send(input)
    } finally {
      submitting.value = false
    }
  }

  async function withdraw() {
    const current = application.value
    if (!current || withdrawing.value) return
    withdrawing.value = true
    try {
      application.value = await drop(current.id)
    } finally {
      withdrawing.value = false
    }
  }

  return { application, status, loading, loaded, submitting, withdrawing, canSubmit, refresh, submit, withdraw }
}
