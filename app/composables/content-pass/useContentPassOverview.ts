/** 内容权限页的私有请求状态：读取当前高级通行证及可兑换套餐。 */
import { ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { fetchPassOverview } from '../../features/content-pass/api/contentPass'
import type { PassOverview } from '../../features/content-pass/model/contentPass'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { ApiError } from '../../services/http'

export function useContentPassOverview() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { sessionKey, isAuthenticated } = useAuthSession()
  const requests = useRequestScope(sessionKey)

  const overview = ref<PassOverview | null>(null)
  const pending = ref(false)
  const failed = ref(false)
  watch(sessionKey, () => {
    overview.value = null
    pending.value = false
    failed.value = false
  }, { flush: 'sync' })
  watch(sessionKey, () => { if (isAuthenticated.value) void load() })

  async function load() {
    const request = requests.begin(true)
    if (!request.current()) return
    pending.value = true
    failed.value = false
    try {
      const fresh = await fetchPassOverview({ apiBase, signal: request.signal })
      if (request.current()) overview.value = fresh
    } catch (error) {
      if (request.current()) failed.value = true
      else if (error instanceof ApiError) error.silent = true
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  return { overview, pending, failed, load }
}
