import { computed, onBeforeUnmount, onMounted, ref, watch, type CSSProperties, type Ref } from 'vue'

export interface UseViewportPinnedBarOptions {
  /**
   * 固定后是否铺满主滚动容器（`.app-content`）的整个内测可视宽度（跨越 `.app-content` 的水平内边距）。
   * - `true`（默认）：左边界与宽度对齐 `main.getBoundingClientRect().left` 与 `main.clientWidth`；
   * - `false`：左边界与宽度严格对齐流式占位节点 `spacerRef` 的水平盒模型（如小说章节阅读器的居中版心工具栏）。
   */
  fullBleed?: boolean
  /**
   * 是否在初始静止态（`scrollTop === 0`）且工具栏已贴合主区顶边时即进入视口固定态。
   * 适用于无顶部头图、初始即紧贴全站顶栏下沿的文档导览条。
   */
  pinAtRest?: boolean
  /**
   * 生效的最大视口宽度（px）。例如仅在 `< 1024px` 显示的移动端局部工具栏传入 `1023`，桌面端自动停用固定与占位。
   */
  maxWidthPx?: number
}

/**
 * 消除非整数缩放（如 125% / 150% / 2.625x / 2.75x DPR）下内层滚动容器（`.app-content`）中
 * `position: sticky` 的 Blink 合成器亚像素取整锯齿抖动。
 *
 * 原理：在 Blink 变换树中，`overflow: auto` 子滚动容器的 `ScrollTranslation` 会按物理像素四舍五入（`-round(scrollTop * DPR)`），
 * 而其内部 `position: sticky` 子节点的补偿位移 `StickyTranslation` 在非整数 DPR 下存在相位差，导致吸顶条相对于静止的 `AppTopbar`
 * 每滚动 1px 产生约 1 物理像素的上下往复抖动。当工具栏抵达吸顶阈值后，将其提升为挂载于根视口变换节点的 `position: fixed`
 * 并以同尺寸流式兄弟节点占位，使合成器位移彻底脱离 `ScrollTranslation`，同时在页面/侧栏过渡动画期间自动回退原流式定位。
 */
export function useViewportPinnedBar(
  barRef: Readonly<Ref<HTMLElement | null>>,
  spacerRef: Readonly<Ref<HTMLElement | null>>,
  options: UseViewportPinnedBarOptions = {}
) {
  const fullBleed = options.fullBleed ?? true
  const pinAtRest = options.pinAtRest ?? false
  const maxWidthPx = options.maxWidthPx

  const rawPinned = ref(false)
  const suspended = ref(false)
  const topPx = ref(0)
  const leftPx = ref(0)
  const widthPx = ref(0)
  const heightPx = ref(0)
  const marginTopPx = ref(0)
  const marginBottomPx = ref(0)

  interface ViewportPinnedBarLayoutCache {
    mainClientWidth: number
    mainClientHeight: number
    mainTop: number
    barVisible: boolean
    hasAncestorContainingBlock: boolean
    pinThreshold: number
  }

  let scroller: HTMLElement | null = null
  let resizeObserver: ResizeObserver | null = null
  let transitionRetryTimer: ReturnType<typeof setTimeout> | null = null
  let scrollRafId: number | null = null
  let layoutCache: ViewportPinnedBarLayoutCache | null = null

  const isPinned = computed(() => rawPinned.value && !suspended.value)

  const pinnedStyle = computed<CSSProperties | undefined>(() => {
    if (!isPinned.value) return undefined
    return {
      position: 'fixed',
      top: `${topPx.value}px`,
      left: `${leftPx.value}px`,
      width: `${widthPx.value}px`,
      marginTop: '0px',
      marginBottom: '0px',
      marginLeft: '0px',
      marginRight: '0px'
    }
  })

  const spacerStyle = computed<CSSProperties | undefined>(() => {
    if (!isPinned.value) return undefined
    return {
      height: `${heightPx.value}px`,
      marginTop: `${marginTopPx.value}px`,
      marginBottom: `${marginBottomPx.value}px`
    }
  })

  function cancelScrollRaf() {
    if (scrollRafId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(scrollRafId)
    }
    scrollRafId = null
  }

  function isContainingEffect(value: string | undefined): boolean {
    return Boolean(value && value !== 'none')
  }

  function isContainingContainment(style: CSSStyleDeclaration): boolean {
    if (style.containerType && style.containerType !== 'normal') return true
    return /(?:^|\s)(?:layout|paint|strict|content)(?:\s|$)/.test(style.contain || '')
  }

  function hasActiveGlobalTransition(): boolean {
    if (typeof document === 'undefined') return false
    return (
      document.documentElement.dataset.sidebarTransitioning === 'true'
      || document.documentElement.dataset.crossLayoutTransition === 'true'
    )
  }

  function hasAncestorContainingBlock(element: HTMLElement, stopAt: HTMLElement): boolean {
    if (typeof window === 'undefined') return false
    let current: HTMLElement | null = element.parentElement
    const boundary = stopAt.parentElement
    while (current && current !== boundary) {
      const style = window.getComputedStyle(current)
      if (
        isContainingEffect(style.transform)
        || isContainingEffect(style.filter)
        || isContainingEffect(style.backdropFilter)
        || isContainingEffect(style.perspective)
        || isContainingContainment(style)
      ) {
        return true
      }
      current = current.parentElement
    }
    return false
  }

  function scheduleTransitionRecheck() {
    if (transitionRetryTimer !== null || typeof window === 'undefined') return
    transitionRetryTimer = setTimeout(() => {
      transitionRetryTimer = null
      suspended.value = false
      sync(true)
    }, 360)
  }

  function measureBarFlowMetrics(bar: HTMLElement) {
    const computedStyle = window.getComputedStyle(bar)
    heightPx.value = bar.offsetHeight
    marginTopPx.value = Number.parseFloat(computedStyle.marginTop) || 0
    marginBottomPx.value = Number.parseFloat(computedStyle.marginBottom) || 0
  }

  function updateViewportCoordinates(main: HTMLElement, bar: HTMLElement, premeasuredMainRect?: DOMRect) {
    const mainRect = premeasuredMainRect ?? main.getBoundingClientRect()
    topPx.value = mainRect.top
    if (fullBleed) {
      const scrollbarGutter = Math.max(0, main.offsetWidth - main.clientWidth)
      leftPx.value = mainRect.left
      widthPx.value = Math.max(0, mainRect.width - scrollbarGutter)
    } else {
      const reference = isPinned.value && spacerRef.value ? spacerRef.value : bar
      const refRect = reference.getBoundingClientRect()
      leftPx.value = refRect.left
      widthPx.value = refRect.width
    }
  }

  function refreshLayoutCache(
    main: HTMLElement,
    bar: HTMLElement
  ): { cache: ViewportPinnedBarLayoutCache, mainRect: DOMRect } | null {
    const mainClientWidth = main.clientWidth
    const mainClientHeight = main.clientHeight
    // JSDOM 单元测试或隐藏视口下不启用视口固定，保持原生 DOM 结构零副作用
    if (mainClientWidth <= 0 || mainClientHeight <= 0) {
      layoutCache = null
      return null
    }

    const barVisible = isPinned.value ? true : window.getComputedStyle(bar).display !== 'none'
    const ancestorContainingBlock = hasAncestorContainingBlock(bar, main)
    const mainRect = main.getBoundingClientRect()
    const probe = isPinned.value && spacerRef.value ? spacerRef.value : bar
    const probeTop = probe.getBoundingClientRect().top
    const pinThreshold = main.scrollTop + (probeTop - mainRect.top)

    layoutCache = {
      mainClientWidth,
      mainClientHeight,
      mainTop: mainRect.top,
      barVisible,
      hasAncestorContainingBlock: ancestorContainingBlock,
      pinThreshold
    }
    return { cache: layoutCache, mainRect }
  }

  function sync(forceGeometry = false) {
    if (forceGeometry) {
      cancelScrollRaf()
    }

    const bar = barRef.value
    const main = scroller ?? bar?.closest<HTMLElement>('[data-testid="app-content"]') ?? null
    if (!bar || !main || typeof window === 'undefined') {
      rawPinned.value = false
      layoutCache = null
      return
    }

    if (typeof maxWidthPx === 'number' && window.innerWidth > maxWidthPx) {
      rawPinned.value = false
      return
    }

    if (suspended.value || hasActiveGlobalTransition()) {
      rawPinned.value = false
      scheduleTransitionRecheck()
      return
    }

    let refreshedMainRect: DOMRect | undefined
    if (forceGeometry || !layoutCache) {
      const refreshed = refreshLayoutCache(main, bar)
      if (!refreshed) {
        rawPinned.value = false
        return
      }
      refreshedMainRect = refreshed.mainRect
    }

    const cache = layoutCache
    if (!cache || cache.mainClientWidth <= 0 || cache.mainClientHeight <= 0) {
      rawPinned.value = false
      return
    }

    if (!isPinned.value && !cache.barVisible) {
      rawPinned.value = false
      return
    }

    if (cache.hasAncestorContainingBlock) {
      rawPinned.value = false
      scheduleTransitionRecheck()
      return
    }

    const scrollTop = main.scrollTop
    const shouldPin = (pinAtRest || scrollTop > 0) && scrollTop >= cache.pinThreshold - 0.5

    if (shouldPin && !rawPinned.value) {
      if (!refreshedMainRect) {
        const mainRect = main.getBoundingClientRect()
        const probe = isPinned.value && spacerRef.value ? spacerRef.value : bar
        const probeTop = probe.getBoundingClientRect().top
        cache.mainTop = mainRect.top
        cache.pinThreshold = scrollTop + (probeTop - mainRect.top)
        const confirmedShouldPin = (pinAtRest || scrollTop > 0) && probeTop <= mainRect.top + 0.5
        if (!confirmedShouldPin) {
          return
        }
        refreshedMainRect = mainRect
      }
      measureBarFlowMetrics(bar)
      updateViewportCoordinates(main, bar, refreshedMainRect)
      rawPinned.value = true
      return
    }

    if (!shouldPin && rawPinned.value) {
      if (!refreshedMainRect) {
        const mainRect = main.getBoundingClientRect()
        const probe = isPinned.value && spacerRef.value ? spacerRef.value : bar
        const probeTop = probe.getBoundingClientRect().top
        cache.mainTop = mainRect.top
        cache.pinThreshold = scrollTop + (probeTop - mainRect.top)
        const confirmedShouldPin = (pinAtRest || scrollTop > 0) && probeTop <= mainRect.top + 0.5
        if (confirmedShouldPin) {
          return
        }
      }
      rawPinned.value = false
      return
    }

    if (shouldPin && forceGeometry) {
      heightPx.value = bar.offsetHeight
      updateViewportCoordinates(main, bar, refreshedMainRect)
    }
  }

  function handleScroll() {
    if (typeof window === 'undefined') return
    if (typeof window.requestAnimationFrame !== 'function') {
      sync(false)
      return
    }
    if (scrollRafId !== null) return
    scrollRafId = window.requestAnimationFrame(() => {
      scrollRafId = null
      sync(false)
    })
  }

  function handleResize() {
    sync(true)
  }

  function handleTransitionStart() {
    cancelScrollRaf()
    suspended.value = true
  }

  function handleTransitionEnd() {
    if (transitionRetryTimer !== null) {
      clearTimeout(transitionRetryTimer)
      transitionRetryTimer = null
    }
    suspended.value = false
    sync(true)
  }

  let mounted = false

  function detachBarBindings() {
    cancelScrollRaf()
    layoutCache = null
    scroller?.removeEventListener('scroll', handleScroll)
    scroller = null
    resizeObserver?.disconnect()
  }

  function attachBarBindings() {
    if (!mounted || typeof window === 'undefined') return
    detachBarBindings()
    const bar = barRef.value
    scroller = bar?.closest<HTMLElement>('[data-testid="app-content"]') ?? null
    if (scroller) {
      scroller.addEventListener('scroll', handleScroll, { passive: true })
    }
    if (resizeObserver) {
      if (scroller) resizeObserver.observe(scroller)
      if (bar) resizeObserver.observe(bar)
      const announce = document.querySelector<HTMLElement>('[data-testid="global-announcement-region"]')
      if (announce) resizeObserver.observe(announce)
    }
    sync(true)
  }

  watch(barRef, () => {
    attachBarBindings()
  }, { flush: 'post' })

  onMounted(() => {
    if (typeof window === 'undefined') return
    mounted = true
    window.addEventListener('resize', handleResize, { passive: true })
    window.addEventListener('euframe:page-transition-start', handleTransitionStart)
    window.addEventListener('euframe:page-transition-end', handleTransitionEnd)
    window.addEventListener('euframe:sidebar-transition-start', handleTransitionStart)
    window.addEventListener('euframe:sidebar-transition-end', handleTransitionEnd)

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => sync(true))
    }

    attachBarBindings()
  })

  onBeforeUnmount(() => {
    mounted = false
    if (transitionRetryTimer !== null) {
      clearTimeout(transitionRetryTimer)
      transitionRetryTimer = null
    }
    detachBarBindings()
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('euframe:page-transition-start', handleTransitionStart)
      window.removeEventListener('euframe:page-transition-end', handleTransitionEnd)
      window.removeEventListener('euframe:sidebar-transition-start', handleTransitionStart)
      window.removeEventListener('euframe:sidebar-transition-end', handleTransitionEnd)
    }
    resizeObserver = null
  })

  return {
    isPinned,
    pinnedStyle,
    spacerStyle,
    marginTopPx
  }
}
