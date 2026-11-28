import { computed, type Ref } from 'vue'
import { createError, useAsyncData, useRuntimeConfig } from '#imports'
import { ApiError } from '../../services/http'
import { fetchStorefrontShop } from '../../features/commerce/api/shop'

/** 店铺资料按路由 ID 隔离，切换店铺时由 Nuxt 取消旧请求。 */
export function useStorefrontShop(merchantId: Ref<string>) {
  const config = useRuntimeConfig()
  const { data, pending, error, refresh } = useAsyncData(
    computed(() => `storefront-shop:${merchantId.value}`),
    async (_app, context) => {
      try {
        return await fetchStorefrontShop(merchantId.value, { apiBase: config.public.apiBase, signal: context.signal })
      } catch (reason) {
        if (reason instanceof ApiError) reason.silent = true
        throw createError({ statusCode: reason instanceof ApiError ? reason.status : 503, statusMessage: 'Shop unavailable' })
      }
    }, { default: () => null }
  )
  return { shop: data, pending, error, refresh }
}
