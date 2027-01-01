/**
 * 使用 IntersectionObserver 观察吸顶哨兵元素，避免在滚动容器上绑定 scroll 监听与同步布局读取。
 *
 * 哨兵滚出最近 `[data-testid="app-content"]` 滚动容器上沿时返回 `true`，
 * 位于视口下方未进入可视区时保持 `false`；哨兵延迟挂载或切换时自动断开旧观察器并重新绑定。
 */
import { onBeforeUnmount, onMounted, readonly, ref, watch, type Ref } from 'vue'

const SCROLL_CONTAINER_SELECTOR = '[data-testid="app-content"]'

export function useStickySentinel(sentinelRef: Readonly<Ref<HTMLElement | null>>): Readonly<Ref<boolean>> {
  const isStuck = ref(false)
  let observer: IntersectionObserver | null = null
  let observedSentinel: HTMLElement | null = null
  let observedRoot: HTMLElement | null = null
  let mounted = false

  function syncOnScrollEnd() {
    if (!observedSentinel || !observedRoot) return
    isStuck.value = observedSentinel.getBoundingClientRect().bottom <= observedRoot.getBoundingClientRect().top + 0.5
  }

  function disconnect() {
    observer?.disconnect()
    observer = null
    observedRoot?.removeEventListener('scrollend', syncOnScrollEnd)
    observedRoot = null
    observedSentinel = null
  }

  function attach(sentinel: HTMLElement | null) {
    if (sentinel && sentinel === observedSentinel && observer) return
    disconnect()
    if (!sentinel || typeof IntersectionObserver === 'undefined') {
      isStuck.value = false
      return
    }
    const root = sentinel.closest<HTMLElement>(SCROLL_CONTAINER_SELECTOR)
    if (!root) {
      isStuck.value = false
      return
    }
    isStuck.value = false
    observedSentinel = sentinel
    observedRoot = root
    observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1]
        if (!entry) return
        isStuck.value = !entry.isIntersecting && entry.boundingClientRect.top < (entry.rootBounds?.top ?? 0)
      },
      { root, threshold: 0, rootMargin: '-1px 0px 0px 0px' }
    )
    observer.observe(sentinel)
    root.addEventListener('scrollend', syncOnScrollEnd, { passive: true })
  }

  onMounted(() => {
    mounted = true
    attach(sentinelRef.value)
  })

  watch(
    sentinelRef,
    (sentinel) => {
      if (!mounted) return
      attach(sentinel)
    },
    { flush: 'post' }
  )

  onBeforeUnmount(() => {
    mounted = false
    disconnect()
  })

  return readonly(isStuck)
}
