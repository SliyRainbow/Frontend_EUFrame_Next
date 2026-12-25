import { computed, onBeforeUnmount, onMounted, ref, watch, type CSSProperties, type Ref } from 'vue'

export interface UseStickySidebarOptions {
  /** 侧栏吸顶时距离主滚动容器顶边的最小安全留白（px），若容器自身已有更大的 padding-top 则沿用容器内边距。 */
  topGap?: number
  /** 侧栏高度超出视口、向下滚动触底固定时距离主滚动容器底边的最小安全留白（px）。 */
  bottomGap?: number
}

/**
 * 桌面端长短自适应双向吸顶侧栏（对齐 X / 知乎 / Discourse 右栏交互范式）：
 * - CSS `position: sticky` 的 `top` 偏移基准为滚动容器（`.app-content`）扣除 `padding-top` 后的内容盒顶边；
 * - 当侧栏总高度未超出主滚动容器内容盒可视高度时，锁定 `top = maxTop`，全程完整吸顶展示；
 * - 当侧栏总高度超出可视高度时，避免传统固定 `top` 永久裁切底部版块或引入双层嵌套滚动条：
 *   向下滚动时侧栏随页面自然上移直至底边完整停靠于视口下沿安全留白上方，向上回滚时即时随滚轮下移露出顶部入口。
 */
export function useStickySidebar(
  sidebarRef: Readonly<Ref<HTMLElement | null>>,
  options: UseStickySidebarOptions = {}
) {
  const topGap = options.topGap ?? 16
  const bottomGap = options.bottomGap ?? 16

  const stickyTopPx = ref(0)
  let scroller: HTMLElement | null = null
  let resizeObserver: ResizeObserver | null = null
  let lastScrollTop = 0
  let mounted = false

  const stickySidebarStyle = computed<CSSProperties>(() => ({
    '--ef-sticky-sidebar-top': `${stickyTopPx.value}px`
  }))

  function resolveNaturalTopInStickyBox(sidebar: HTMLElement, main: HTMLElement, mainPaddingTop: number): number {
    const stickyOriginTop = main.getBoundingClientRect().top + mainPaddingTop
    const sidebarStyle = window.getComputedStyle(sidebar)
    const sidebarMarginTop = Number.parseFloat(sidebarStyle.marginTop) || 0
    const parent = sidebar.parentElement
    if (parent) {
      const parentStyle = window.getComputedStyle(parent)
      if (parentStyle.display.includes('grid') || parentStyle.display.includes('flex')) {
        const parentPaddingTop = Number.parseFloat(parentStyle.paddingTop) || 0
        return parent.getBoundingClientRect().top + parentPaddingTop + sidebarMarginTop - stickyOriginTop
      }
      const prev = sidebar.previousElementSibling
      if (
        prev instanceof HTMLElement
        && prev.offsetHeight > 0
        && window.getComputedStyle(prev).position !== 'sticky'
        && window.getComputedStyle(prev).display !== 'none'
      ) {
        return prev.getBoundingClientRect().bottom + sidebarMarginTop - stickyOriginTop
      }
      const parentPaddingTop = Number.parseFloat(parentStyle.paddingTop) || 0
      return parent.getBoundingClientRect().top + parentPaddingTop + sidebarMarginTop - stickyOriginTop
    }
    return -main.scrollTop
  }

  function sync() {
    const sidebar = sidebarRef.value
    const main = scroller ?? sidebar?.closest<HTMLElement>('[data-testid="app-content"]') ?? null
    if (!sidebar || !main || typeof window === 'undefined') {
      stickyTopPx.value = 0
      return
    }

    const mainStyle = window.getComputedStyle(main)
    const mainPaddingTop = Number.parseFloat(mainStyle.paddingTop) || 0
    const mainPaddingBottom = Number.parseFloat(mainStyle.paddingBottom) || 0
    const maxTop = Math.max(0, Math.round(topGap - mainPaddingTop))
    const effectiveBottomInset = Math.max(bottomGap, mainPaddingBottom)

    const scrollTop = main.scrollTop
    const deltaY = scrollTop - lastScrollTop
    lastScrollTop = scrollTop

    if (
      main.clientHeight <= 0
      || sidebar.offsetHeight <= 0
      || window.getComputedStyle(sidebar).position !== 'sticky'
    ) {
      stickyTopPx.value = maxTop
      return
    }

    const availableHeight = main.clientHeight - mainPaddingTop - maxTop - effectiveBottomInset
    const sidebarHeight = sidebar.offsetHeight

    if (sidebarHeight <= availableHeight) {
      stickyTopPx.value = maxTop
      return
    }

    const minTop = Math.round(main.clientHeight - mainPaddingTop - effectiveBottomInset - sidebarHeight)
    const naturalTop = resolveNaturalTopInStickyBox(sidebar, main, mainPaddingTop)

    if (scrollTop <= 0 || naturalTop >= maxTop) {
      stickyTopPx.value = maxTop
      return
    }

    const candidate = Math.max(naturalTop, stickyTopPx.value - deltaY)
    stickyTopPx.value = Math.min(maxTop, Math.max(minTop, Math.round(candidate)))
  }

  function handleScroll() {
    sync()
  }

  function handleResize() {
    sync()
  }

  function detachBindings() {
    scroller?.removeEventListener('scroll', handleScroll)
    scroller = null
    resizeObserver?.disconnect()
  }

  function attachBindings() {
    if (!mounted || typeof window === 'undefined') return
    detachBindings()
    const sidebar = sidebarRef.value
    scroller = sidebar?.closest<HTMLElement>('[data-testid="app-content"]') ?? null
    if (scroller) {
      lastScrollTop = scroller.scrollTop
      scroller.addEventListener('scroll', handleScroll, { passive: true })
    }
    if (resizeObserver) {
      if (scroller) resizeObserver.observe(scroller)
      if (sidebar) resizeObserver.observe(sidebar)
    }
    sync()
  }

  watch(sidebarRef, () => {
    attachBindings()
  }, { flush: 'post' })

  onMounted(() => {
    if (typeof window === 'undefined') return
    mounted = true
    window.addEventListener('resize', handleResize, { passive: true })
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => sync())
    }
    attachBindings()
  })

  onBeforeUnmount(() => {
    mounted = false
    detachBindings()
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', handleResize)
    }
    resizeObserver = null
  })

  return {
    stickyTopPx,
    stickySidebarStyle
  }
}
