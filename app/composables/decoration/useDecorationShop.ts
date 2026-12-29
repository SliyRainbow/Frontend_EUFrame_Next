/**
 * 装扮商城的货架：一种装扮一页一页地往下翻。
 *
 * 第一页走 useAsyncData（服务端渲染，进页面就有货），往后的页在客户端追加；
 * 换种类从第一页重来。价格变了（购买时 409）由页面调 reload 重新上货。
 */
import { computed, ref, watch, type Ref } from 'vue'
import { useAsyncData, useRuntimeConfig } from '#imports'
import { fetchShopItems, type DecorationShopPage } from '../../features/decoration/api/decoration'
import type { DecorationItem, DecorationKind } from '../../features/decoration/model/decoration'

export interface UseDecorationShopOptions {
  pageSize?: number
  /** 测试注入用；生产走默认 fetcher。 */
  loader?: (params: { kind: DecorationKind; page: number; size: number }) => Promise<DecorationShopPage>
}

const DEFAULT_PAGE_SIZE = 24

export function useDecorationShop(kind: Ref<DecorationKind>, options: UseDecorationShopOptions = {}) {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const size = options.pageSize ?? DEFAULT_PAGE_SIZE
  const load = options.loader ?? (params => fetchShopItems(params, { apiBase }))

  const { data, pending, error, refresh } = useAsyncData<DecorationShopPage | null>(
    'decoration-shop',
    () => load({ kind: kind.value, page: 1, size }),
    { watch: [kind], default: () => null }
  )

  /** 第一页之后追加的货；换种类、重新上货时清空。 */
  const more = ref<DecorationItem[]>([])
  const page = ref(1)
  const loadingMore = ref(false)
  const loadMoreError = ref<unknown>(null)

  watch(kind, () => {
    more.value = []
    page.value = 1
    loadMoreError.value = null
  })

  const items = computed(() => [...(data.value?.content ?? []), ...more.value])
  const hasMore = computed(() => !!data.value && page.value < data.value.totalPages)

  async function loadMore() {
    if (!hasMore.value || loadingMore.value) return
    const requestedKind = kind.value
    loadingMore.value = true
    try {
      const next = await load({ kind: requestedKind, page: page.value + 1, size })
      if (requestedKind !== kind.value) return
      more.value = [...more.value, ...next.content]
      page.value += 1
      loadMoreError.value = null
    } catch (caught) {
      if (requestedKind === kind.value) loadMoreError.value = caught
    } finally {
      loadingMore.value = false
    }
  }

  async function reload() {
    if (pending.value) return
    more.value = []
    page.value = 1
    loadMoreError.value = null
    await refresh()
  }

  return {
    items,
    pending,
    error,
    failed: computed(() => error.value !== null && error.value !== undefined),
    hasMore,
    loadingMore,
    loadMoreError,
    loadMore,
    reload
  }
}
