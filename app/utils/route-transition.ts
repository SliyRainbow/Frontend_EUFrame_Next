import { gsap } from 'gsap'

interface RouteWithLayout {
  matched?: unknown[]
  meta?: Record<string, unknown>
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

function clearTransitionStyles(element: Element) {
  gsap.set(element, { clearProps: 'opacity,transform,visibility' })
}

function prefersReducedMotion() {
  return typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

export function createSameLayoutPageTransition(applyPendingScroll: (element: Element) => void) {
  const interactionSuspended = new WeakSet<Element>()

  function suspendInteraction(element: Element) {
    if (element.hasAttribute('inert')) return
    interactionSuspended.add(element)
    element.setAttribute('inert', '')
  }

  function finishTransition(element: Element) {
    clearTransitionStyles(element)
    if (interactionSuspended.delete(element)) element.removeAttribute('inert')
  }

  function cancelTransition(element: Element) {
    gsap.killTweensOf(element)
    finishTransition(element)
  }

  return {
    name: 'page',
    mode: 'out-in' as const,
    css: false,
    onBeforeLeave(element: Element) {
      gsap.killTweensOf(element)
      suspendInteraction(element)
      if (prefersReducedMotion()) {
        finishTransition(element)
        return
      }
      gsap.set(element, { autoAlpha: 1, y: 0 })
    },
    onLeave(element: Element, done: () => void) {
      if (prefersReducedMotion()) {
        finishTransition(element)
        done()
        return
      }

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
    },
    onBeforeEnter(element: Element) {
      gsap.killTweensOf(element)
      suspendInteraction(element)
      if (prefersReducedMotion()) {
        finishTransition(element)
        return
      }
      gsap.set(element, { autoAlpha: 0, y: 5 })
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
    },
    onEnterCancelled: cancelTransition,
    onLeaveCancelled: cancelTransition
  }
}
