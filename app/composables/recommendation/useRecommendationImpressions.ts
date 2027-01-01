import { getCurrentScope, onMounted, onScopeDispose, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { reportRecommendationExposure } from '../../features/recommendation/api/recommendations'
import type { RecommendedFeedItem, RecommendationTracking } from '../../features/recommendation/model/recommendation'

const CARD_SELECTOR = '[data-testid="content-feedback-card"]'

interface TrackedItemSnapshot {
  id: string
  tracking: RecommendationTracking | undefined
}

function sameTracking(a: RecommendationTracking | undefined, b: RecommendationTracking | undefined): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return a.batchId === b.batchId && a.type === b.type && a.category === b.category
}

function forEachCard(node: Node, visit: (card: Element) => void) {
  if (typeof Element === 'undefined' || !(node instanceof Element)) return
  if (node.matches(CARD_SELECTOR)) visit(node)
  if (node.childElementCount > 0) {
    for (const card of node.querySelectorAll(CARD_SELECTOR)) {
      visit(card)
    }
  }
}

/** 一个列表共用一个观察器；卡片至少半数可见且持续一秒后批量上报真实曝光。 */
export function useRecommendationImpressions(root: Ref<HTMLElement | null>, items: MaybeRefOrGetter<RecommendedFeedItem[]>) {
  if (typeof document === 'undefined') return
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { sessionKey } = useAuthSession()
  const timers = new Map<Element, ReturnType<typeof setTimeout>>()
  const intersecting = new Set<Element>()
  const observed = new Set<Element>()
  const reported = new Set<string>()
  const queue = new Map<string, { tracking: RecommendationTracking, ids: Set<string> }>()
  const trackingById = new Map<string, RecommendationTracking | undefined>()
  let trackedItems: TrackedItemSnapshot[] = []
  let observer: IntersectionObserver | undefined
  let mutationObserver: MutationObserver | undefined
  let observedRoot: HTMLElement | null = null
  let flushTimer: ReturnType<typeof setTimeout> | undefined
  let controller = new AbortController()
  let mounted = false

  function clearTimers() {
    timers.forEach(clearTimeout)
    timers.clear()
  }

  function schedule(element: Element) {
    const id = element.getAttribute('data-article-id')
    const tracking = id ? trackingById.get(id) : undefined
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

  function observeCard(element: Element) {
    if (!observer || trackedItems.length === 0 || observed.has(element)) return
    observed.add(element)
    observer.observe(element)
  }

  function unobserveCard(element: Element) {
    if (observed.delete(element)) {
      observer?.unobserve(element)
    }
    intersecting.delete(element)
    clearTimeout(timers.get(element))
    timers.delete(element)
  }

  function clearObserved() {
    for (const element of observed) {
      observer?.unobserve(element)
    }
    observed.clear()
    intersecting.clear()
    clearTimers()
  }

  function scanRoot() {
    const container = root.value
    if (!container || !observer || trackedItems.length === 0) return
    container.querySelectorAll(CARD_SELECTOR).forEach(observeCard)
  }

  function syncObservedCardsFromDom() {
    const container = root.value
    if (!container || !observer) return
    for (const element of [...observed]) {
      if (!container.contains(element)) unobserveCard(element)
    }
    scanRoot()
  }

  function handleMutations(records: MutationRecord[]) {
    const container = root.value
    if (!container || !observer) return
    const handleRemovedCard = (card: Element) => {
      if (!container.contains(card)) unobserveCard(card)
    }
    const handleAddedCard = (card: Element) => {
      if (container.contains(card)) observeCard(card)
    }
    for (const record of records) {
      for (const node of record.removedNodes) {
        forEachCard(node, handleRemovedCard)
      }
      if (trackedItems.length === 0) continue
      for (const node of record.addedNodes) {
        forEachCard(node, handleAddedCard)
      }
    }
  }

  function drainPendingMutations() {
    if (typeof mutationObserver?.takeRecords === 'function') {
      handleMutations(mutationObserver.takeRecords())
    }
  }

  function disconnect() {
    observer?.disconnect()
    observer = undefined
    mutationObserver?.disconnect()
    mutationObserver = undefined
    observedRoot = null
    observed.clear()
    intersecting.clear()
    clearTimers()
  }

  function rebindObservers() {
    disconnect()
    const container = root.value
    if (!mounted || !container || typeof IntersectionObserver === 'undefined') return
    observedRoot = container
    observer = new IntersectionObserver((entries) => {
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
    if (typeof MutationObserver !== 'undefined') {
      mutationObserver = new MutationObserver(handleMutations)
      mutationObserver.observe(container, { childList: true, subtree: true })
    }
    if (trackedItems.length > 0) scanRoot()
  }

  function isAppendOnly(nextItems: RecommendedFeedItem[]): boolean {
    if (trackedItems.length === 0 || nextItems.length < trackedItems.length) return false
    for (let index = 0; index < trackedItems.length; index++) {
      const prev = trackedItems[index]!
      const next = nextItems[index]!
      if (String(next.id) !== prev.id || !sameTracking(prev.tracking, next.recommendationTracking)) {
        return false
      }
    }
    return true
  }

  function syncItems(nextItems: RecommendedFeedItem[]) {
    if (nextItems.length === 0) {
      trackingById.clear()
      trackedItems = []
      if (typeof mutationObserver?.takeRecords === 'function') mutationObserver.takeRecords()
      clearObserved()
      return
    }

    if (isAppendOnly(nextItems)) {
      const prevLength = trackedItems.length
      for (let index = prevLength; index < nextItems.length; index++) {
        const item = nextItems[index]!
        const id = String(item.id)
        trackingById.set(id, item.recommendationTracking)
        trackedItems.push({ id, tracking: item.recommendationTracking })
      }
      if (mounted && root.value) {
        if (!observer) {
          rebindObservers()
        } else if (mutationObserver) {
          drainPendingMutations()
        } else {
          syncObservedCardsFromDom()
        }
        intersecting.forEach(schedule)
      }
      return
    }

    const wasEmpty = trackedItems.length === 0
    const prevBatchById = new Map<string, string | undefined>()
    if (!wasEmpty) {
      for (const entry of trackedItems) {
        prevBatchById.set(entry.id, entry.tracking?.batchId)
      }
    }

    trackingById.clear()
    trackedItems = nextItems.map((item) => {
      const id = String(item.id)
      trackingById.set(id, item.recommendationTracking)
      return { id, tracking: item.recommendationTracking }
    })

    if (typeof mutationObserver?.takeRecords === 'function') mutationObserver.takeRecords()

    if (!wasEmpty) {
      const container = root.value
      for (const element of [...observed]) {
        const id = element.getAttribute('data-article-id')
        const inContainer = Boolean(container?.contains(element))
        const hasId = Boolean(id && trackingById.has(id))
        const nextTracking = id ? trackingById.get(id) : undefined
        const batchChanged = !id || prevBatchById.get(id) !== nextTracking?.batchId
        if (!inContainer || !hasId || batchChanged) {
          unobserveCard(element)
        }
      }
    }

    if (mounted && root.value) {
      if (!observer) {
        rebindObservers()
      } else {
        scanRoot()
      }
      intersecting.forEach(schedule)
    }
  }

  function visibilityChanged() {
    clearTimers()
    if (document.visibilityState === 'visible') intersecting.forEach(schedule)
  }

  watch(root, () => {
    if (mounted && root.value !== observedRoot) rebindObservers()
  }, { flush: 'post' })
  watch(() => toValue(items), (nextItems) => {
    if (mounted) syncItems(nextItems)
  }, { flush: 'post' })
  watch(sessionKey, () => {
    controller.abort()
    controller = new AbortController()
    clearTimeout(flushTimer)
    flushTimer = undefined
    reported.clear()
    queue.clear()
    if (mounted) rebindObservers()
  })
  onMounted(() => {
    mounted = true
    rebindObservers()
    syncItems(toValue(items))
    document.addEventListener('visibilitychange', visibilityChanged)
  })
  if (getCurrentScope()) onScopeDispose(() => {
    disconnect()
    controller.abort()
    clearTimeout(flushTimer)
    flushTimer = undefined
    document.removeEventListener('visibilitychange', visibilityChanged)
  })
}
