import { computed, getCurrentScope, onMounted, onScopeDispose, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { reportRecommendationExposure } from '../../features/recommendation/api/recommendations'
import type { RecommendedFeedItem, RecommendationTracking } from '../../features/recommendation/model/recommendation'

/** 一个列表共用一个观察器；卡片至少半数可见且持续一秒后批量上报真实曝光。 */
export function useRecommendationImpressions(root: Ref<HTMLElement | null>, items: MaybeRefOrGetter<RecommendedFeedItem[]>) {
  if (typeof document === 'undefined') return
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { sessionKey } = useAuthSession()
  const timers = new Map<Element, ReturnType<typeof setTimeout>>()
  const intersecting = new Set<Element>()
  const reported = new Set<string>()
  const queue = new Map<string, { tracking: RecommendationTracking; ids: Set<string> }>()
  let observer: IntersectionObserver | undefined
  let flushTimer: ReturnType<typeof setTimeout> | undefined
  let controller = new AbortController()
  let mounted = false
  const trackingById = computed(() => new Map(toValue(items).map(item => [String(item.id), item.recommendationTracking])))

  function schedule(element: Element) {
    const id = element.getAttribute('data-article-id')
    const tracking = id ? trackingById.value.get(id) : undefined
    if (!id || !tracking || document.visibilityState !== 'visible' || timers.has(element)) return
    const key = `${tracking.batchId}:${id}`
    if (reported.has(key)) return
    timers.set(element, setTimeout(() => {
      timers.delete(element)
      if (!intersecting.has(element) || document.visibilityState !== 'visible'
        || element.closest('[inert], [aria-hidden="true"]')) return
      reported.add(key)
      if (reported.size > 2000) reported.delete(reported.values().next().value!)
      const batch = queue.get(tracking.batchId) ?? { tracking, ids: new Set<string>() }
      batch.ids.add(id)
      queue.set(tracking.batchId, batch)
      flushTimer ??= setTimeout(flush, 200)
    }, 1000))
  }

  function flush() {
    flushTimer = undefined
    const signal = controller.signal
    for (const batch of queue.values()) {
      const ids = [...batch.ids]
      for (let index = 0; index < ids.length; index += 50) {
        const chunk = ids.slice(index, index + 50)
        reportRecommendationExposure(batch.tracking, chunk, false, { apiBase, signal }).catch(() => {
          if (!signal.aborted) chunk.forEach(id => reported.delete(`${batch.tracking.batchId}:${id}`))
        })
      }
    }
    queue.clear()
  }

  function disconnect() {
    observer?.disconnect()
    timers.forEach(clearTimeout)
    timers.clear()
    intersecting.clear()
  }

  function observe() {
    if (!mounted || typeof IntersectionObserver === 'undefined') return
    disconnect()
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
          intersecting.add(entry.target)
          schedule(entry.target)
        } else {
          intersecting.delete(entry.target)
          clearTimeout(timers.get(entry.target))
          timers.delete(entry.target)
        }
      }
    }, { threshold: 0.5 })
    root.value?.querySelectorAll('[data-testid="content-feedback-card"]').forEach(element => observer?.observe(element))
  }

  function visibilityChanged() {
    timers.forEach(clearTimeout)
    timers.clear()
    if (document.visibilityState === 'visible') intersecting.forEach(schedule)
  }

  watch([root, () => toValue(items)], observe, { flush: 'post' })
  watch(sessionKey, () => {
    controller.abort()
    controller = new AbortController()
    reported.clear()
    queue.clear()
    observe()
  })
  onMounted(() => {
    mounted = true
    observe()
    document.addEventListener('visibilitychange', visibilityChanged)
  })
  if (getCurrentScope()) onScopeDispose(() => {
    disconnect()
    controller.abort()
    clearTimeout(flushTimer)
    document.removeEventListener('visibilitychange', visibilityChanged)
  })
}
