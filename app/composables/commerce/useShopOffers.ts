import { onMounted, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useRequestScope } from '../ui/useRequestScope'
import { fetchShopOffers } from '../../features/commerce/api/storefront'
import type { ShopOffers } from '../../features/commerce/model/promotion'
import { ApiError } from '../../services/http'

/** 商品价格区与优惠明细共享一次店铺优惠读取，切店或卸载时取消旧请求。 */
export function useShopOffers(merchantId: MaybeRefOrGetter<string>) {
  const config = useRuntimeConfig()
  const requests = useRequestScope(merchantId)
  const offers = ref<ShopOffers | null>(null)
  const pending = ref(false)
  const failed = ref(false)

  async function refresh() {
    const id = toValue(merchantId)
    if (!id) return
    const request = requests.begin(true)
    pending.value = true
    failed.value = false
    try {
      const result = await fetchShopOffers(id, { apiBase: config.public.apiBase as string | undefined, signal: request.signal })
      if (request.current()) offers.value = result
    } catch (error) {
      if (error instanceof ApiError) error.silent = true
      if (request.current()) failed.value = true
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  onMounted(refresh)
  watch(() => toValue(merchantId), () => {
    offers.value = null
    void refresh()
  })
  return { offers, pending, failed, refresh }
}
