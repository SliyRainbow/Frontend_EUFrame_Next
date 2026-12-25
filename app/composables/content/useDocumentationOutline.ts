import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'

export interface DocumentOutlineHeading {
  id: string
  title: string
  level: number
}

/**
 * Extracts h1-h3 headings from a rendered document container and tracks the currently
 * active section against EUFrame's `.app-content` scroll container (or `window` fallback).
 */
export function useDocumentationOutline(
  bodyRef: Ref<HTMLElement | null>,
  htmlSource: () => string
) {
  const headings = ref<DocumentOutlineHeading[]>([])
  const activeHeadingId = ref('')
  const isScrolledDown = ref(false)

  let mounted = false
  let scrollTarget: HTMLElement | Window | null = null
  let rafId: number | null = null
  let lastScrollTop = 0
  let headingElements: Array<{ id: string; element: HTMLElement }> = []

  const activeHeading = computed(() =>
    headings.value.find(item => item.id === activeHeadingId.value) ?? null
  )

  function prefersReducedMotion(): boolean {
    return typeof window !== 'undefined'
      && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  }

  function resolveScrollContainer(): HTMLElement | null {
    return bodyRef.value?.closest<HTMLElement>('.app-content') ?? null
  }

  function computeActiveHeading() {
    rafId = null
    if (!mounted || !bodyRef.value) return

    const container = resolveScrollContainer()
    const scrollTop = container ? container.scrollTop : window.scrollY
    const scrollingUp = scrollTop < lastScrollTop
    lastScrollTop = scrollTop
    isScrolledDown.value = scrollTop > 160

    if (!headingElements.length || scrollTop <= 24) {
      activeHeadingId.value = ''
      return
    }

    const containerTop = container ? container.getBoundingClientRect().top : 0
    // 向上与向下滚动保持 8px 滞回区间，防止手指停留在标题临界点微幅滑动时顶部目录胶囊来回跳变。
    const readingThreshold = containerTop + (scrollingUp ? 98 : 106)

    let current = ''
    for (const item of headingElements) {
      if (!item.element.isConnected) continue
      if (item.element.getBoundingClientRect().top <= readingThreshold) {
        current = item.id
      } else {
        break
      }
    }

    // Only snap to the last heading when the document actually has meaningful scrollable overflow.
    if (container && container.scrollHeight - container.clientHeight > 160) {
      const atBottom = container.scrollHeight - scrollTop - container.clientHeight <= 8
      if (atBottom && headings.value.length) {
        current = headings.value[headings.value.length - 1]!.id
      }
    }

    if (activeHeadingId.value !== current) {
      activeHeadingId.value = current
    }
  }

  function scheduleScrollUpdate() {
    if (rafId !== null || typeof window === 'undefined') return
    rafId = window.requestAnimationFrame(computeActiveHeading)
  }

  function detachScrollListener() {
    if (scrollTarget) {
      scrollTarget.removeEventListener('scroll', scheduleScrollUpdate)
      scrollTarget = null
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', scheduleScrollUpdate)
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
        rafId = null
      }
    }
  }

  function attachScrollListener() {
    if (typeof window === 'undefined') return
    const nextTarget: HTMLElement | Window = resolveScrollContainer() ?? window
    if (scrollTarget !== nextTarget) {
      detachScrollListener()
      scrollTarget = nextTarget
      scrollTarget.addEventListener('scroll', scheduleScrollUpdate, { passive: true })
      window.addEventListener('resize', scheduleScrollUpdate, { passive: true })
    }
  }

  async function buildOutline() {
    if (!mounted) return
    await nextTick()
    if (!mounted) return

    const elements = [...(bodyRef.value?.querySelectorAll<HTMLElement>('h1,h2,h3') ?? [])]
    const nextNodes: Array<{ id: string; element: HTMLElement }> = []
    const nextHeadings: DocumentOutlineHeading[] = []

    elements.forEach((element, index) => {
      const title = (element.textContent ?? '').trim()
      if (!title) return
      element.id = `document-section-${index + 1}`
      element.style.scrollMarginTop = '4.5rem'
      nextNodes.push({ id: element.id, element })
      nextHeadings.push({
        id: element.id,
        title,
        level: Number(element.tagName[1])
      })
    })

    headingElements = nextNodes
    headings.value = nextHeadings

    attachScrollListener()
    computeActiveHeading()
  }

  function scrollToHeading(id: string) {
    const target = bodyRef.value?.querySelector<HTMLElement>(`#${id}`)
    if (!target) return
    activeHeadingId.value = id
    target.scrollIntoView({
      block: 'start',
      behavior: prefersReducedMotion() ? 'auto' : 'smooth'
    })
  }

  function scrollToTop() {
    const container = resolveScrollContainer()
    const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth'
    if (container) {
      container.scrollTo({ top: 0, behavior })
    } else if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior })
    }
    activeHeadingId.value = ''
  }

  onMounted(() => {
    mounted = true
    void buildOutline()
  })

  onBeforeUnmount(() => {
    mounted = false
    headingElements = []
    detachScrollListener()
  })

  watch(htmlSource, () => {
    activeHeadingId.value = ''
    void buildOutline()
  })

  return {
    headings,
    activeHeadingId,
    activeHeading,
    isScrolledDown,
    scrollToHeading,
    scrollToTop,
    rebuildOutline: buildOutline
  }
}
