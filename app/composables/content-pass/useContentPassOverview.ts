/**
 * 用户中心「内容通行证」一页的数据：自己的通行证，以及每一档在卖的套餐买下会怎样。
 *
 * 只在客户端取（页面要登录，而且买完、价格变了都要重取）；重取期间旧的数据留着，页面不闪成骨架。
 */
import { ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import { fetchPassOverview } from '../../features/content-pass/api/content-pass'
import type { PassOverview } from '../../features/content-pass/model/content-pass'

export function useContentPassOverview() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined

  const overview = ref<PassOverview | null>(null)
  const failed = ref(false)
  let latest = 0

  async function load() {
    const request = ++latest
    failed.value = false
    try {
      const fresh = await fetchPassOverview({ apiBase })
      if (request === latest) overview.value = fresh
    } catch {
      if (request === latest) failed.value = true
    }
  }

  return { overview, failed, load }
}
