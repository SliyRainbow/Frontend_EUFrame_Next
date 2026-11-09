import { nextTick, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'
import { useColorMode } from '#imports'
import { useUserTheme } from '../theme/useUserTheme'
import type { MaterialChartPalette } from '../../features/analytics/model/chart'

/** Canvas charts consume resolved colors; mirror the same tokens as Material Web controls. */
export function useMaterialChartPalette() {
  const palette = shallowRef<MaterialChartPalette | null>(null)
  const mode = useColorMode()
  const { active } = useUserTheme()
  let observer: MutationObserver | undefined
  let frame: number | undefined
  let mounted = false
  let motion: MediaQueryList | undefined
  function read() {
    const style = getComputedStyle(document.documentElement)
    const token = (name: string) => style.getPropertyValue(name).trim()
    palette.value = {
      primary: token('--md-sys-color-primary'), secondary: token('--md-sys-color-secondary'),
      tertiary: token('--md-sys-color-tertiary'), success: token('--md-custom-color-success'),
      warning: token('--md-custom-color-warning'), error: token('--md-sys-color-error'), outline: token('--md-sys-color-outline'),
      text: token('--md-sys-color-on-surface'), muted: token('--md-sys-color-on-surface-variant'),
      surface: token('--md-sys-color-surface-container-high'), track: token('--md-sys-color-surface-container'),
      font: getComputedStyle(document.body).fontFamily, radius: Number.parseFloat(token('--md-sys-shape-small')) || 8,
      reducedMotion: motion?.matches ?? false
    }
  }
  function schedule() {
    if (!mounted) return
    if (frame !== undefined) cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => { frame = undefined; read() })
  }
  watch([() => mode.value, active], () => { void nextTick(schedule) }, { flush: 'post' })
  onMounted(() => {
    mounted = true
    motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    motion.addEventListener('change', schedule)
    observer = new MutationObserver(schedule)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] })
    read()
  })
  onBeforeUnmount(() => {
    mounted = false
    observer?.disconnect()
    motion?.removeEventListener('change', schedule)
    if (frame !== undefined) cancelAnimationFrame(frame)
  })
  return palette
}
