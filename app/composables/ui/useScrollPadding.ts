import {
  computed,
  inject,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  provide,
  ref,
  toValue,
  watch,
  type ComputedRef,
  type InjectionKey,
  type MaybeRefOrGetter,
  type Ref
} from 'vue'
import { useMediaQuery } from './useMediaQuery'

export type ScrollPaddingEdge = 'top' | 'bottom'

export interface ScrollPaddingOffset {
  /** Measured overlay height in pixels. */
  px: number
  /** Additional CSS rem offset or clearance buffer. */
  rem?: number
}

export interface ScrollPaddingRegistry {
  setOffset: (edge: ScrollPaddingEdge, id: symbol, offset: ScrollPaddingOffset | null) => void
  clearOffset: (edge: ScrollPaddingEdge, id: symbol) => void
}

export interface UseScrollPaddingOffsetOptions {
  /** Which edge of `<main>` the sticky or fixed bar occupies. Defaults to `'top'`. */
  edge?: ScrollPaddingEdge
  /** Additional clearance in rem added while active. Defaults to `0.75` (`0.75rem`). */
  bufferRem?: MaybeRefOrGetter<number>
  /** Reactive active guard (e.g. `visible` for `MiniPlayerBar`). Defaults to `true`. */
  active?: MaybeRefOrGetter<boolean>
  /** Optional viewport media query required for the overlay to be sticky/active. */
  mediaQuery?: string
}

export const DEFAULT_SCROLL_PADDING_BUFFER_REM = 0.75

const scrollPaddingRegistryKey: InjectionKey<ScrollPaddingRegistry | null> = Symbol('app-shell-scroll-padding')

function readRootFontSizePx(): number {
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return 16
  }
  const parsed = Number.parseFloat(window.getComputedStyle(document.documentElement).fontSize)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 16
}

function formatScrollPaddingOffset(offset: ScrollPaddingOffset | null): string {
  if (!offset) return '0px'
  const px = Math.max(0, Math.ceil(offset.px))
  const rem = Math.max(0, offset.rem ?? 0)
  if (px <= 0 && rem <= 0) return '0px'
  if (px > 0 && rem > 0) return `calc(${px}px + ${rem}rem)`
  if (px > 0) return `${px}px`
  return `${rem}rem`
}

function resolveLargestOffset(entries: ReadonlyMap<symbol, ScrollPaddingOffset>): string {
  if (entries.size === 0) return '0px'
  const rootFontSize = readRootFontSizePx()
  let best: ScrollPaddingOffset | null = null
  let bestTotalPx = -1
  for (const entry of entries.values()) {
    const totalPx = entry.px + (entry.rem ?? 0) * rootFontSize
    if (totalPx > bestTotalPx) {
      bestTotalPx = totalPx
      best = entry
    }
  }
  return formatScrollPaddingOffset(best)
}

function measureElementHeight(element: HTMLElement): number {
  const offsetHeight = element.offsetHeight || 0
  const rectHeight = typeof element.getBoundingClientRect === 'function'
    ? element.getBoundingClientRect().height
    : 0
  return Math.max(offsetHeight, Math.ceil(rectHeight))
}

/**
 * 为当前 `AppShell` 提供共享的滚动内边距偏移注册表（WCAG 2.2 SC 2.4.11 / C43）。
 * `<main data-testid="app-content">` 内的吸顶栏和固定浮层通过 `useScrollPaddingOffset` 上报高度。
 */
export function provideScrollPadding(): {
  topOffset: ComputedRef<string>
  bottomOffset: ComputedRef<string>
  setOffset: ScrollPaddingRegistry['setOffset']
  clearOffset: ScrollPaddingRegistry['clearOffset']
} {
  const topOffsets = ref(new Map<symbol, ScrollPaddingOffset>())
  const bottomOffsets = ref(new Map<symbol, ScrollPaddingOffset>())

  function storeFor(edge: ScrollPaddingEdge) {
    return edge === 'top' ? topOffsets : bottomOffsets
  }

  function setOffset(edge: ScrollPaddingEdge, id: symbol, offset: ScrollPaddingOffset | null) {
    const store = storeFor(edge)
    const current = store.value
    if (!offset || (offset.px <= 0 && (offset.rem ?? 0) <= 0)) {
      if (!current.has(id)) return
      const next = new Map(current)
      next.delete(id)
      store.value = next
      return
    }

    const normalized: ScrollPaddingOffset = {
      px: Math.max(0, Math.ceil(offset.px)),
      rem: Math.max(0, offset.rem ?? 0)
    }
    const previous = current.get(id)
    if (previous && previous.px === normalized.px && (previous.rem ?? 0) === (normalized.rem ?? 0)) {
      return
    }
    const next = new Map(current)
    next.set(id, normalized)
    store.value = next
  }

  function clearOffset(edge: ScrollPaddingEdge, id: symbol) {
    setOffset(edge, id, null)
  }

  provide(scrollPaddingRegistryKey, { setOffset, clearOffset })

  const topOffset = computed(() => resolveLargestOffset(topOffsets.value))
  const bottomOffset = computed(() => resolveLargestOffset(bottomOffsets.value))

  return {
    topOffset,
    bottomOffset,
    setOffset,
    clearOffset
  }
}

/**
 * 将吸顶顶栏或固定底栏的渲染高度实时上报到所属 `AppShell`，
 * 使主滚动容器的 `scroll-padding-top` / `scroll-padding-bottom` 始终避让焦点控件。
 */
export function useScrollPaddingOffset(
  target: Readonly<Ref<HTMLElement | null>>,
  options: UseScrollPaddingOffsetOptions = {}
) {
  const registry = inject(scrollPaddingRegistryKey, null)
  if (!registry) {
    return { sync: () => {} }
  }

  const id = Symbol('scroll-padding-offset')
  const edge: ScrollPaddingEdge = options.edge ?? 'top'
  const mediaMatches = options.mediaQuery
    ? useMediaQuery(options.mediaQuery, () => sync())
    : ref(true)
  let observer: ResizeObserver | undefined
  let observedElement: HTMLElement | null = null
  let resizeRafId: number | null = null

  function cancelResizeRaf() {
    if (resizeRafId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(resizeRafId)
    }
    resizeRafId = null
  }

  function scheduleResizeSync() {
    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      sync()
      return
    }
    if (resizeRafId !== null) return
    resizeRafId = window.requestAnimationFrame(() => {
      resizeRafId = null
      sync()
    })
  }

  function isActive(): boolean {
    if (!mediaMatches.value) return false
    if (options.active === undefined) return true
    return Boolean(toValue(options.active))
  }

  function sync() {
    cancelResizeRaf()
    const element = target.value
    if (!element || !isActive()) {
      registry!.clearOffset(edge, id)
      return
    }
    const height = measureElementHeight(element)
    if (height <= 0) {
      registry!.clearOffset(edge, id)
      return
    }
    const rawBuffer = options.bufferRem === undefined
      ? DEFAULT_SCROLL_PADDING_BUFFER_REM
      : toValue(options.bufferRem)
    const bufferRem = Number.isFinite(rawBuffer) ? Math.max(0, rawBuffer) : DEFAULT_SCROLL_PADDING_BUFFER_REM
    registry!.setOffset(edge, id, { px: height, rem: bufferRem })
  }

  function reobserve() {
    if (!observer) return
    const element = target.value
    if (observedElement === element) return
    observer.disconnect()
    observedElement = element
    if (element) {
      observer.observe(element)
    }
  }

  onMounted(() => {
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(scheduleResizeSync)
      reobserve()
    }
    sync()
  })

  watch(target, () => {
    reobserve()
    sync()
  }, { flush: 'post' })

  watch(
    () => [
      options.active === undefined ? true : Boolean(toValue(options.active)),
      options.bufferRem === undefined ? DEFAULT_SCROLL_PADDING_BUFFER_REM : toValue(options.bufferRem)
    ] as const,
    sync,
    { flush: 'post' }
  )

  onActivated(sync)
  onDeactivated(() => {
    cancelResizeRaf()
    registry.clearOffset(edge, id)
  })

  onBeforeUnmount(() => {
    cancelResizeRaf()
    observer?.disconnect()
    observedElement = null
    registry.clearOffset(edge, id)
  })

  return { sync }
}
