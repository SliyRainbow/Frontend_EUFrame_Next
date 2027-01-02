/**
 * 测量横向分段胶囊栏中当前激活项的位置与尺寸，驱动底层滑块指示器并按需居中滚动。
 *
 * 自动处理挂载首测、容器引用变更、ResizeObserver 监听与卸载清理，并遵循减少动态效果偏好。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch, type ComputedRef, type Ref } from 'vue'
import { useReducedMotion } from './useReducedMotion'

export interface PillIndicatorRect {
  x: number
  y: number
  width: number
  height: number
}

export interface UsePillIndicatorOptions {
  /** 容器内用于匹配当前激活胶囊的选择器。 */
  activeSelector: string
  /** 动画同步且容器存在横向溢出时，是否自动将激活胶囊滚动至水平居中。 */
  scrollActiveIntoView?: boolean
  /** 每次同步测量完成后触发的回调（例如更新左右边缘渐变遮罩）。 */
  onSync?: (rect: PillIndicatorRect | null) => void
}

export interface UsePillIndicatorReturn {
  rect: Readonly<Ref<PillIndicatorRect | null>>
  animated: Readonly<Ref<boolean>>
  style: ComputedRef<Record<string, string> | undefined>
  sync: (animate?: boolean) => void
}

function measurePill(container: HTMLElement | null, selector: string): PillIndicatorRect | null {
  const active = container?.querySelector<HTMLElement>(selector)
  if (!container || !active || active.offsetWidth <= 0 || active.offsetHeight <= 0) return null
  return {
    x: active.offsetLeft,
    y: active.offsetTop,
    width: active.offsetWidth,
    height: active.offsetHeight
  }
}

export function usePillIndicator(
  containerRef: Readonly<Ref<HTMLElement | null>>,
  options: UsePillIndicatorOptions
): UsePillIndicatorReturn {
  const reducedMotion = useReducedMotion()
  const rect = ref<PillIndicatorRect | null>(null)
  const animated = ref(false)

  const style = computed<Record<string, string> | undefined>(() => {
    const current = rect.value
    if (!current) return undefined
    return {
      width: `${current.width}px`,
      height: `${current.height}px`,
      transform: `translate3d(${current.x}px, ${current.y}px, 0)`
    }
  })

  function sync(animate = false) {
    const container = containerRef.value
    const next = measurePill(container, options.activeSelector)
    animated.value = animate && rect.value !== null && next !== null && !reducedMotion.value
    rect.value = next
    if (
      options.scrollActiveIntoView
      && animate
      && container
      && next
      && container.scrollWidth > container.clientWidth + 1
    ) {
      const targetLeft = Math.max(0, next.x - (container.clientWidth - next.width) / 2)
      container.scrollTo?.({ left: targetLeft, behavior: reducedMotion.value ? 'auto' : 'smooth' })
    }
    options.onSync?.(next)
  }

  let resizeObserver: ResizeObserver | undefined

  function observeContainer() {
    if (!resizeObserver) return
    resizeObserver.disconnect()
    if (containerRef.value) resizeObserver.observe(containerRef.value)
  }

  onMounted(() => {
    sync(false)
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        sync(false)
      })
      observeContainer()
    }
  })

  onBeforeUnmount(() => {
    resizeObserver?.disconnect()
    resizeObserver = undefined
  })

  watch(containerRef, () => {
    observeContainer()
    sync(false)
  })

  return {
    rect,
    animated,
    style,
    sync
  }
}
