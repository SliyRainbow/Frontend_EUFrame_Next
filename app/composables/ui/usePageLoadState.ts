import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'

export interface PageLoadRegion {
  /** 标识当前查询；筛选变化时解除上一轮重试的页面占位。 */
  key: string
  pending: boolean
  loaded: boolean
  hasContent: boolean
  error: unknown
  refresh: () => Promise<unknown>
}

/** 协调首页各区域的首次加载与重试，保留可用内容，并合并整页失败状态。 */
export function usePageLoadState(regions: MaybeRefOrGetter<readonly PageLoadRegion[]>) {
  const sources = computed(() => toValue(regions))
  const retrying = ref(false)
  const keepPageError = ref(false)
  let generation = 0
  const pending = computed(() => retrying.value || sources.value.some(region => region.pending))
  const hasError = computed(() => sources.value.some(region => Boolean(region.error)))
  const settled = computed(() => sources.value.every(region => !region.pending && (region.loaded || Boolean(region.error))))
  const hasContent = computed(() => sources.value.some(region => region.hasContent))
  const showPageError = computed(() => keepPageError.value || (settled.value && hasError.value && !hasContent.value))

  watch(() => JSON.stringify(sources.value.map(region => region.key)), () => {
    generation++
    retrying.value = false
    keepPageError.value = false
  }, { flush: 'sync' })

  async function retry(failedOnly = false) {
    if (pending.value) return
    const selected = sources.value.filter(region => !failedOnly || region.error)
    if (!selected.length) return
    const current = ++generation
    keepPageError.value = showPageError.value
    retrying.value = true
    try {
      await Promise.allSettled(selected.map(region => Promise.resolve().then(region.refresh)))
    } finally {
      if (generation === current) {
        retrying.value = false
        keepPageError.value = false
      }
    }
  }

  return { pending, retrying, hasError, hasContent, settled, showPageError, retry }
}
