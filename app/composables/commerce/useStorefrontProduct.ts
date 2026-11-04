import { computed, ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import { fetchStorefrontProduct } from '../../features/commerce/api/storefront'
import type { ProductSku, StorefrontProduct } from '../../features/commerce/model/storefront'

export interface UseStorefrontProductOptions {
  /** 测试注入用；生产走默认 fetcher。 */
  loader?: (productId: string) => Promise<StorefrontProduct>
}

/**
 * 商品详情的页面状态。
 *
 * <p>失败时 {@link product} 保持 null，页面因此一直停在骨架屏——这是站内详情页统一的
 * 失败表现：不画独立的错误块，异常只通过 toast 告知（toast 由 `unwrap` 交给
 * 全局错误钩子弹出）。页面不需要也不该自己再判一次错误。</p>
 */
export function useStorefrontProduct(options: UseStorefrontProductOptions = {}) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const load = options.loader ?? ((productId: string) => fetchStorefrontProduct(productId, { apiBase }))

  const product = ref<StorefrontProduct | null>(null)
  const pending = ref(false)
  /** 当前选中的规格 id。多规格商品进来先选中第一条可买的。 */
  const selectedSkuId = ref<string | null>(null)

  const selectedSku = computed<ProductSku | null>(() =>
    product.value?.skus.find((sku) => sku.id === selectedSkuId.value) ?? null)

  async function fetchProduct(productId: string) {
    pending.value = true
    try {
      const loaded = await load(productId)
      product.value = loaded
      // 默认选中第一条还有货的规格；全都没货时退回第一条，让页面仍有价格可显示
      selectedSkuId.value = (loaded.skus.find(inStock) ?? loaded.skus[0])?.id ?? null
    } finally {
      pending.value = false
    }
  }

  function selectSku(skuId: string) {
    selectedSkuId.value = skuId
  }

  return { product, pending, selectedSku, selectedSkuId, fetchProduct, selectSku }
}

/** null 库存表示不限量。 */
function inStock(sku: ProductSku): boolean {
  return sku.stockQuantity === null || sku.stockQuantity > 0
}
