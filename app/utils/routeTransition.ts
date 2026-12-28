import { nextTick } from 'vue'
import { createTransitionInteraction } from './uiMotion'
import { prefersReducedMotion } from '../composables/ui/useReducedMotion'

type GsapInstance = typeof import('gsap')['gsap']

let gsapModule: GsapInstance | null = null
let gsapPromise: Promise<GsapInstance> | null = null

function loadGsap(): Promise<GsapInstance> {
  if (gsapModule) return Promise.resolve(gsapModule)
  gsapPromise ??= import('gsap')
    .then((mod) => {
      gsapModule = mod.gsap
      return mod.gsap
    })
    .catch((error) => {
      gsapPromise = null
      throw error
    })
  return gsapPromise
}

interface RouteWithLayout {
  fullPath?: string
  matched?: unknown[]
  meta?: Record<string, unknown>
}

interface ViewTransitionHandle {
  finished: Promise<unknown>
  skipTransition?: () => void
}

type StartViewTransitionFn = (updateCallback: () => Promise<unknown> | void) => ViewTransitionHandle

export interface CrossLayoutRouterLike {
  beforeResolve?: (guard: (to: RouteWithLayout, from: RouteWithLayout) => Promise<void> | void) => () => void
  onError?: (handler: () => void) => () => void
}

export interface CrossLayoutNuxtAppLike {
  hook?: (name: 'page:finish', callback: () => void) => () => void
}

export function resolveRouteLayout(route: RouteWithLayout): string | false {
  const layout = route.meta?.layout
  if (layout === false) return false
  return typeof layout === 'string' && layout ? layout : 'default'
}

export function isCrossLayoutNavigation(to: RouteWithLayout, from: RouteWithLayout): boolean {
  if (!from.matched?.length) return false
  return resolveRouteLayout(to) !== resolveRouteLayout(from)
}

/**
 * 为跨 layout 导航（主站 ↔ 管理后台 / 商户工作台 / 创作中心 / 维护页）挂载原生 `document.startViewTransition` 控制器：
 * 在 `router.beforeResolve` 阶段提前标记合成层并截取旧工作台纹理，待新 layout 与页面挂载完成（`page:finish`）后
 * 执行与同 layout 文章内页一致的 `out-in` 纵向共享轴过渡，全程无需重启开发服务且顶栏/侧栏零跳变。
 */
export function setupCrossLayoutViewTransition(
  router: CrossLayoutRouterLike,
  nuxtApp: CrossLayoutNuxtAppLike
): () => void {
  if (typeof document === 'undefined' || typeof router.beforeResolve !== 'function') {
    return () => {}
  }

  let activeTransition: ViewTransitionHandle | null = null
  let settleDomUpdate: (() => void) | null = null
  let safetyTimer: ReturnType<typeof setTimeout> | null = null

  const clearMarker = () => {
    delete document.documentElement.dataset.crossLayoutTransition
  }

  const releasePendingUpdate = () => {
    if (safetyTimer) {
      clearTimeout(safetyTimer)
      safetyTimer = null
    }
    const resolve = settleDomUpdate
    settleDomUpdate = null
    resolve?.()
  }

  const stopPageFinish = typeof nuxtApp.hook === 'function'
    ? nuxtApp.hook('page:finish', () => {
        if (!settleDomUpdate) return
        void nextTick().then(releasePendingUpdate)
      })
    : null

  const stopBeforeResolve = router.beforeResolve(async (to, from) => {
    if (!isCrossLayoutNavigation(to, from) || !to.matched?.length || to.fullPath === from.fullPath) {
      return
    }
    const doc = document as Document & { startViewTransition?: StartViewTransitionFn }
    if (typeof doc.startViewTransition !== 'function' || prefersReducedMotion()) {
      return
    }

    releasePendingUpdate()
    activeTransition?.skipTransition?.()

    document.documentElement.dataset.crossLayoutTransition = 'true'

    const domUpdated = new Promise<void>((resolve) => {
      settleDomUpdate = resolve
      safetyTimer = setTimeout(releasePendingUpdate, 550)
    })

    let proceedGuard!: () => void
    const guardReady = new Promise<void>((resolve) => {
      proceedGuard = resolve
    })

    try {
      const current = doc.startViewTransition(() => {
        proceedGuard()
        return domUpdated
      })
      activeTransition = current
      void current.finished.catch(() => {}).finally(() => {
        if (activeTransition === current) {
          activeTransition = null
          clearMarker()
        }
      })
    } catch {
      clearMarker()
      releasePendingUpdate()
      return
    }

    await guardReady
  })

  const stopRouterError = typeof router.onError === 'function'
    ? router.onError(() => {
        activeTransition?.skipTransition?.()
        activeTransition = null
        releasePendingUpdate()
        clearMarker()
      })
    : null

  return () => {
    stopBeforeResolve()
    stopPageFinish?.()
    stopRouterError?.()
    activeTransition?.skipTransition?.()
    activeTransition = null
    releasePendingUpdate()
    clearMarker()
  }
}

function notifyPageTransition(phase: 'start' | 'end') {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(`euframe:page-transition-${phase}`))
  }
}

/** 不支持原生 View Transitions 的浏览器回退：在新 layout 的主内容容器挂载后执行平滑上浮淡入。 */
export function animateCrossLayoutContentFallback(root: ParentNode = document): void {
  if (prefersReducedMotion()) return
  const content = root.querySelector<HTMLElement>('[data-testid="app-content"]')
  if (!content) return
  const run = (gsap: GsapInstance) => {
    gsap.killTweensOf(content)
    notifyPageTransition('start')
    gsap.fromTo(
      content,
      { autoAlpha: 0, y: 8 },
      {
        autoAlpha: 1,
        y: 0,
        duration: 0.3,
        ease: 'power2.out',
        onComplete: () => {
          clearTransitionStyles(content)
          notifyPageTransition('end')
        }
      }
    )
  }
  if (gsapModule) {
    run(gsapModule)
    return
  }
  void loadGsap().then(run).catch(() => {
    clearTransitionStyles(content)
    notifyPageTransition('end')
  })
}

function clearTransitionStyles(element: Element) {
  if (gsapModule) {
    gsapModule.set(element, { clearProps: 'opacity,transform,visibility' })
    return
  }
  if (element instanceof HTMLElement) {
    element.style.opacity = ''
    element.style.transform = ''
    element.style.visibility = ''
  }
}

export function createSameLayoutPageTransition(applyPendingScroll: (element: Element) => void) {
  const interaction = createTransitionInteraction()
  const activeTokens = new WeakMap<Element, number>()

  function nextToken(element: Element): number {
    const token = (activeTokens.get(element) ?? 0) + 1
    activeTokens.set(element, token)
    return token
  }

  function finishTransition(element: Element) {
    clearTransitionStyles(element)
    interaction.restore(element)
    notifyPageTransition('end')
  }

  function cancelTransition(element: Element) {
    nextToken(element)
    gsapModule?.killTweensOf(element)
    finishTransition(element)
  }

  return {
    name: 'page',
    mode: 'out-in' as const,
    css: false,
    onBeforeLeave(element: Element) {
      nextToken(element)
      gsapModule?.killTweensOf(element)
      interaction.suspend(element)
      if (prefersReducedMotion()) {
        finishTransition(element)
        return
      }
      notifyPageTransition('start')
      gsapModule?.set(element, { autoAlpha: 1, y: 0 })
    },
    onLeave(element: Element, done: () => void) {
      if (prefersReducedMotion()) {
        finishTransition(element)
        done()
        return
      }

      const token = nextToken(element)
      const animate = (gsap: GsapInstance) => {
        if (activeTokens.get(element) !== token) return
        gsap.to(element, {
          autoAlpha: 0,
          y: -5,
          duration: 0.34,
          ease: 'power2.inOut',
          onComplete: () => {
            finishTransition(element)
            done()
          }
        })
      }

      if (gsapModule) {
        animate(gsapModule)
        return
      }

      void loadGsap()
        .then(animate)
        .catch(() => {
          if (activeTokens.get(element) !== token) return
          finishTransition(element)
          done()
        })
    },
    onBeforeEnter(element: Element) {
      nextToken(element)
      gsapModule?.killTweensOf(element)
      interaction.suspend(element)
      if (prefersReducedMotion()) {
        finishTransition(element)
        return
      }
      notifyPageTransition('start')
      if (gsapModule) {
        gsapModule.set(element, { autoAlpha: 0, y: 5 })
      } else if (element instanceof HTMLElement) {
        element.style.opacity = '0'
      }
    },
    onEnter(element: Element, done: () => void) {
      // 滚动必须在这里应用，不能放 onBeforeEnter：Vue 的 beforeEnter 在 hostInsert 之前触发，
      // 那一刻 element 还没进 main，滚动容器是空的，任何正数 scrollTop 都会被浏览器夹回 0
      // （返回列表停在顶部而不是离开时的位置）。onEnter 在插入之后、淡入之前，位置调整不会被看到。
      applyPendingScroll(element)
      if (prefersReducedMotion()) {
        finishTransition(element)
        done()
        return
      }

      const token = nextToken(element)
      const animate = (gsap: GsapInstance, needsInitialState: boolean) => {
        if (activeTokens.get(element) !== token) return
        if (needsInitialState) {
          gsap.set(element, { autoAlpha: 0, y: 5 })
        }
        gsap.to(element, {
          autoAlpha: 1,
          y: 0,
          duration: 0.34,
          ease: 'power2.inOut',
          onComplete: () => {
            finishTransition(element)
            done()
          }
        })
      }

      if (gsapModule) {
        animate(gsapModule, false)
        return
      }

      void loadGsap()
        .then(gsap => animate(gsap, true))
        .catch(() => {
          if (activeTokens.get(element) !== token) return
          finishTransition(element)
          done()
        })
    },
    onEnterCancelled: cancelTransition,
    onLeaveCancelled: cancelTransition
  }
}
