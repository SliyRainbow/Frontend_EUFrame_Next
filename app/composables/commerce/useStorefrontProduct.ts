import { computed, ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useRequestScope } from '../ui/useRequestScope'
import { fetchStorefrontProduct } from '../../features/commerce/api/storefront'
import type { ProductSku, StorefrontProduct } from '../../features/commerce/model/storefront'

export interface UseStorefrontProductOptions {
  /** 测试注入用；生产走默认 fetcher。 */
  loader?: (productId: string) => Promise<StorefrontProduct>
}

/** 商品详情随目标切换清空；失败提供重试，旧响应不能覆盖当前商品。 */
export function useStorefrontProduct(options: UseStorefrontProductOptions = {}) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const load = (productId: string, signal: AbortSignal) => options.loader
    ? options.loader(productId)
    : fetchStorefrontProduct(productId, { apiBase, signal })

  const product = ref<StorefrontProduct | null>(null)
  const productId = ref('')
  const requests = useRequestScope(productId)
  const pending = ref(false)
  const failed = ref(false)
  /** 当前选中的规格 id。多规格商品进来先选中第一条可买的。 */
  const selectedSkuId = ref<string | null>(null)

  const selectedSku = computed<ProductSku | null>(() =>
    product.value?.skus.find(sku => sku.id === selectedSkuId.value) ?? null)

  async function fetchProduct(id: string) {
    productId.value = id
    const request = requests.begin(true)
    product.value = null
    selectedSkuId.value = null
    failed.value = false
    pending.value = true
    try {
      const loaded = await load(id, request.signal)
      if (!request.current()) return
      product.value = loaded
      // 默认选中第一条还有货的规格；全都没货时退回第一条，让页面仍有价格可显示
      selectedSkuId.value = (loaded.skus.find(inStock) ?? loaded.skus[0])?.id ?? null
    } catch {
      if (request.current()) failed.value = true
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  function selectSku(skuId: string) {
    selectedSkuId.value = skuId
  }

  return { product, pending, failed, selectedSku, selectedSkuId, fetchProduct, selectSku }
}

/** null 库存表示不限量。 */
function inStock(sku: ProductSku): boolean {
  return sku.stockQuantity === null || sku.stockQuantity > 0
}
