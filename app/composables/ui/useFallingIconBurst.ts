import { onBeforeUnmount, ref } from 'vue'

export interface FallingIconParticle {
  id: number
  key: string
  icon: string
  x: number
  y: number
  vx: number
  vy: number
  forceX: number
  forceY: number
  rotation: number
  angularVelocity: number
  opacity: number
  elapsed: number
}

export interface UseFallingIconBurstOptions {
  /** Duration of the click scale-burst pulse in milliseconds. Defaults to `220`. */
  burstDurationMs?: number
  /** Pixel size of the spawned falling icon element, used to center it over the target rect. Defaults to `24`. */
  iconSizePx?: number
}

/**
 * Shared MD3 action icon micro-interaction:
 * - `triggerBurst(key)` applies a short scale-up pulse when an item is pressed or activated.
 * - `spawnFallingIcon(key, icon)` detaches a filled icon copy from the registered anchor element
 *   and drops it under gravity with slight upward toss, spin, and fade-out when deactivated.
 */
export function useFallingIconBurst(options: UseFallingIconBurstOptions = {}) {
  const burstDurationMs = options.burstDurationMs ?? 220
  const iconSizePx = options.iconSizePx ?? 24

  const burstingKeys = ref<Set<string>>(new Set())
  const fallingIcons = ref<FallingIconParticle[]>([])

  const targetRefs = new Map<string, HTMLElement>()
  const burstTimers = new Set<ReturnType<typeof setTimeout>>()
  let nextFallingIconId = 0
  let animationFrame: number | null = null
  let lastTimestamp = 0

  function setTargetRef(key: string, element: unknown) {
    if (typeof HTMLElement !== 'undefined' && element instanceof HTMLElement) {
      targetRefs.set(key, element)
    } else {
      targetRefs.delete(key)
    }
  }

  function fallingIconStyle(icon: FallingIconParticle): Record<string, string | number> {
    return {
      transform: `translate3d(${icon.x}px, ${icon.y}px, 0) rotate(${icon.rotation}deg)`,
      opacity: icon.opacity
    }
  }

  function animateFallingIcons(timestamp: number) {
    animationFrame = null
    if (!fallingIcons.value.length) return

    const delta = lastTimestamp ? Math.min((timestamp - lastTimestamp) / 1000, 0.05) : 0
    lastTimestamp = timestamp
    const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 0

    for (const icon of fallingIcons.value) {
      icon.vy += 980 * delta
      icon.x += icon.vx * delta
      icon.y += icon.vy * delta
      icon.rotation += icon.angularVelocity * delta
      icon.elapsed += delta
      icon.opacity = Math.max(0, 1 - icon.elapsed / 0.9)
    }

    fallingIcons.value = fallingIcons.value.filter(
      icon => icon.elapsed < 0.95 && (viewportHeight <= 0 || icon.y < viewportHeight + 48)
    )
    if (fallingIcons.value.length && typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      animationFrame = window.requestAnimationFrame(animateFallingIcons)
    }
  }

  function startFallingAnimation() {
    if (
      animationFrame !== null
      || typeof window === 'undefined'
      || typeof window.requestAnimationFrame !== 'function'
      || !fallingIcons.value.length
    ) {
      return
    }
    lastTimestamp = 0
    animationFrame = window.requestAnimationFrame(animateFallingIcons)
  }

  function spawnFallingIcon(key: string, iconName: string) {
    const target = targetRefs.get(key)
    if (!iconName || !target || typeof window === 'undefined') return

    const rect = target.getBoundingClientRect()
    const angle = Math.random() * Math.PI * 2
    const force = 22 + Math.random() * 28
    const forceX = Math.cos(angle) * force
    const forceY = -72 + Math.sin(angle) * force * 0.45

    fallingIcons.value = [...fallingIcons.value, {
      id: nextFallingIconId++,
      key,
      icon: iconName,
      x: rect.left + (rect.width - iconSizePx) / 2,
      y: rect.top + (rect.height - iconSizePx) / 2,
      vx: forceX,
      vy: forceY,
      forceX,
      forceY,
      rotation: 0,
      angularVelocity: (Math.random() - 0.5) * 260,
      opacity: 1,
      elapsed: 0
    }]
    startFallingAnimation()
  }

  function triggerBurst(key: string) {
    burstingKeys.value = new Set([...burstingKeys.value, key])
    const timer = setTimeout(() => {
      burstTimers.delete(timer)
      const next = new Set(burstingKeys.value)
      next.delete(key)
      burstingKeys.value = next
    }, burstDurationMs)
    burstTimers.add(timer)
  }

  onBeforeUnmount(() => {
    if (
      animationFrame !== null
      && typeof window !== 'undefined'
      && typeof window.cancelAnimationFrame === 'function'
    ) {
      window.cancelAnimationFrame(animationFrame)
    }
    animationFrame = null
    for (const timer of burstTimers) clearTimeout(timer)
    burstTimers.clear()
    fallingIcons.value = []
    targetRefs.clear()
  })

  return {
    burstingKeys,
    fallingIcons,
    setTargetRef,
    fallingIconStyle,
    spawnFallingIcon,
    triggerBurst
  }
}
