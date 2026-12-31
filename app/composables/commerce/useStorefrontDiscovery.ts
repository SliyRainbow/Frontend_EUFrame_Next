import { useAsyncData, useRuntimeConfig } from '#imports'
import { toValue, watch, type MaybeRefOrGetter } from 'vue'
import { fetchStorefrontDiscovery } from '../../features/commerce/api/storefront'
import { ApiError } from '../../services/http'
import type { StorefrontDiscovery } from '../../features/commerce/model/storefront'

/** 首页导购独立于目录分页，筛选时卸载，重返首页复用当前请求。 */
export function useStorefrontDiscovery(enabled: MaybeRefOrGetter<boolean> = true) {
  const config = useRuntimeConfig()
  const state = useAsyncData<StorefrontDiscovery | null>('storefront-discovery', async (_app, context) => {
    try {
      return await fetchStorefrontDiscovery({ apiBase: config.public.apiBase as string | undefined, signal: context.signal })
    } catch (error) {
      if (error instanceof ApiError) error.silent = true
      throw error
    }
  }, { default: () => null, lazy: true, immediate: toValue(enabled), dedupe: 'cancel' })
  watch(() => toValue(enabled), (active) => {
    if (active && !state.pending.value && (!state.data.value || state.error.value)) void state.refresh()
  })
  return state
}

export type StorefrontDiscoveryHandle = ReturnType<typeof useStorefrontDiscovery>
