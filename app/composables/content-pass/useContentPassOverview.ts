/**
 * 用户中心「内容通行证」一页的数据：自己的通行证，以及每一档在卖的套餐买下会怎样。
 *
 * 只在客户端取（页面要登录，而且买完、价格变了都要重取）；重取期间旧的数据留着，页面不闪成骨架。
 */
import { ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { fetchPassOverview } from '../../features/content-pass/api/content-pass'
import type { PassOverview } from '../../features/content-pass/model/content-pass'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { ApiError } from '../../services/http'

export function useContentPassOverview() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { sessionKey, isAuthenticated } = useAuthSession()
  const requests = useRequestScope(sessionKey)

  const overview = ref<PassOverview | null>(null)
  const failed = ref(false)
  watch(sessionKey, () => {
    overview.value = null
    failed.value = false
  }, { flush: 'sync' })
  watch(sessionKey, () => { if (isAuthenticated.value) void load() })

  async function load() {
    const request = requests.begin(true)
    if (!request.current()) return
    failed.value = false
    try {
      const fresh = await fetchPassOverview({ apiBase, signal: request.signal })
      if (request.current()) overview.value = fresh
    } catch (error) {
      if (request.current()) failed.value = true
      else if (error instanceof ApiError) error.silent = true
    } finally {
      request.finish()
    }
  }

  return { overview, failed, load }
}
