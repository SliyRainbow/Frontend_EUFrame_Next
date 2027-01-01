import {
  getCurrentInstance,
  getCurrentScope,
  nextTick,
  onScopeDispose,
  readonly,
  ref,
  toValue,
  watch
} from 'vue'
import type { MaybeRefOrGetter, Ref } from 'vue'
import { prefersReducedMotion, useReducedMotion } from './useReducedMotion'
import { getLoadedGsap, loadGsap, type GsapInstance } from '../../utils/gsap'

export type GsapRevealContainer = HTMLElement | { $el?: unknown } | null

export interface UseGsapRevealOptions {
  /** Whether reveal animation is enabled. Defaults to `true`. */
  enabled?: MaybeRefOrGetter<boolean>
  /** Optional CSS selector queried within the container. Defaults to direct HTMLElement children. */
  selector?: string
  /** Initial horizontal offset in px. When set, animates `x` from this value to `0`. */
  x?: number
  /** Initial vertical offset in px. Defaults to `14` when neither `x` nor `y` is specified. */
  y?: number
  /** Tween duration in seconds. Defaults to `0.42`. */
  duration?: number
  /** Optional delay before starting the reveal tween in seconds. */
  delay?: number
  /** Stagger interval between elements in seconds. Defaults to `0.035`. */
  stagger?: number
  /** GSAP easing string. Defaults to `'power3.out'`. */
  ease?: string
  /** Optional reactive reduced-motion ref to avoid registering duplicate matchMedia listeners. */
  reducedMotion?: Readonly<Ref<boolean>>
}

const CLEAR_PROPS = 'opacity,transform,visibility'

function resolveContainerElement(target: GsapRevealContainer): HTMLElement | null {
  if (typeof HTMLElement === 'undefined' || !target) return null
  if (target instanceof HTMLElement) return target
  return target.$el instanceof HTMLElement ? target.$el : null
}

function collectRevealTargets(root: HTMLElement, selector?: string): HTMLElement[] {
  if (selector) {
    return Array.from(root.querySelectorAll<HTMLElement>(selector))
  }
  return Array.from(root.children).filter((child): child is HTMLElement => child instanceof HTMLElement)
}

/**
 * Shared one-shot GSAP stagger reveal for feed containers (`CardList`, `MasonryGrid`,
 * `HorizontalShelf`). Handles client-side guards, `prefers-reduced-motion` bypass,
 * lazy GSAP loading, and automatic tween/style cleanup on scope disposal.
 */
export function useGsapReveal(
  containerRef: Ref<GsapRevealContainer>,
  options: UseGsapRevealOptions = {}
) {
  const {
    enabled = true,
    selector,
    x,
    y,
    duration = 0.42,
    delay,
    stagger = 0.035,
    ease = 'power3.out'
  } = options

  const reducedMotion = options.reducedMotion ?? (getCurrentInstance() ? useReducedMotion() : undefined)
  const entering = ref(false)

  let revealTargets: HTMLElement[] = []
  let hasRevealed = false
  let disposed = false
  let clearPropsRafId: number | null = null

  function isReducedMotion(): boolean {
    return Boolean(reducedMotion?.value) || prefersReducedMotion()
  }

  function cancelPendingClearProps() {
    if (clearPropsRafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(clearPropsRafId)
    }
    clearPropsRafId = null
  }

  function cleanup() {
    cancelPendingClearProps()
    entering.value = false
    if (!revealTargets.length) return
    const gsap = getLoadedGsap()
    if (gsap) {
      gsap.killTweensOf(revealTargets)
      gsap.set(revealTargets, { clearProps: CLEAR_PROPS })
    }
    revealTargets = []
  }

  function scheduleClearProps(gsap: GsapInstance, targets: HTMLElement[]) {
    if (typeof requestAnimationFrame !== 'function') {
      if (!disposed) gsap.set(targets, { clearProps: CLEAR_PROPS })
      return
    }
    clearPropsRafId = requestAnimationFrame(() => {
      clearPropsRafId = null
      if (!disposed) {
        gsap.set(targets, { clearProps: CLEAR_PROPS })
      }
    })
  }

  async function reveal(): Promise<void> {
    if (disposed || hasRevealed || !toValue(enabled) || typeof window === 'undefined') return
    await nextTick()
    if (disposed || hasRevealed || !toValue(enabled)) return

    const root = resolveContainerElement(containerRef.value)
    if (!root) return

    const targets = collectRevealTargets(root, selector)
    if (!targets.length) return

    hasRevealed = true
    revealTargets = targets
    entering.value = true

    if (isReducedMotion()) {
      entering.value = false
      return
    }

    let gsap = getLoadedGsap()
    if (!gsap) {
      try {
        gsap = await loadGsap()
      } catch {
        entering.value = false
        return
      }
    }

    if (disposed || isReducedMotion()) {
      entering.value = false
      return
    }

    const fromVars: Record<string, unknown> = { autoAlpha: 0 }
    const toVars: Record<string, unknown> = {
      autoAlpha: 1,
      duration,
      stagger,
      ease,
      onComplete: () => {
        entering.value = false
        scheduleClearProps(gsap, targets)
      }
    }

    if (delay !== undefined) {
      toVars.delay = delay
    }

    if (x !== undefined) {
      fromVars.x = x
      toVars.x = 0
    }
    if (y !== undefined || x === undefined) {
      fromVars.y = y ?? 14
      toVars.y = 0
    }

    gsap.fromTo(targets, fromVars, toVars)
  }

  if (reducedMotion) {
    watch(reducedMotion, (reduced) => {
      if (!reduced || !revealTargets.length) return
      cleanup()
    })
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      disposed = true
      cleanup()
    })
  }

  return {
    entering: readonly(entering),
    reveal,
    cleanup
  }
}
