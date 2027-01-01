import { getCurrentScope, nextTick, onScopeDispose, ref, watch, type CSSProperties, type Ref } from 'vue'

export interface FloatingPanelOptions {
  /** 优先与触发元素左边对齐（start）还是右边对齐（end）；放不下时换另一边 */
  align?: 'start' | 'end'
  /** 面板与触发元素的间距 */
  gap?: number
  /** 面板离视口边缘至少留多少 */
  margin?: number
  /** 面板可选上限高度；未指定时自动按当前视口可用空间展开，避免屏幕充裕时仍产生多余滚动条 */
  maxHeight?: number
  /** 面板打开后还会变高（如搜索结果）时，按这个高度判断放上方还是下方，免得边输入边翻面 */
  reserveHeight?: number
}

export type FloatingPanelStyle = Pick<CSSProperties, 'position' | 'top' | 'bottom' | 'left' | 'maxHeight' | 'overflowY'>

const RESIZE_LISTENER_OPTIONS: AddEventListenerOptions = { passive: true }
const SCROLL_LISTENER_OPTIONS: AddEventListenerOptions = { capture: true, passive: true }

/**
 * 贴着触发元素的浮动面板（下拉菜单、@ 选人）。
 *
 * 面板要 Teleport 到 body、按视口坐标 fixed 定位：放在触发元素旁边用 absolute 的话，
 * 会被祖先的 overflow 裁掉（编辑器工具栏可横向滚动、编辑器外框 overflow: hidden，面板一出工具栏就被切掉）。
 * 下方放不下而上方更宽裕时翻到上方；横向优先按 align 对齐，放不下换另一边，再夹在视口里；
 * 滚动（含任一祖先）与缩放时跟着触发元素走，监听只在打开期间挂着。
 *
 * 面板插入后的第一次渲染还在默认位置，定位紧跟在同一轮微任务里完成，浏览器绘制前就到位，不会闪；
 * 也因此不能先用 visibility: hidden 藏起来——那样面板里的输入框/菜单项在定位前拿不到焦点。
 */
export function useFloatingPanel(
  anchor: () => HTMLElement | null | undefined,
  panel: Ref<HTMLElement | null>,
  open: () => boolean,
  options: FloatingPanelOptions = {}
) {
  const align = options.align ?? 'start'
  const gap = options.gap ?? 6
  const margin = options.margin ?? 8
  const explicitMaxHeight = options.maxHeight
  const reserveHeight = options.reserveHeight ?? 0
  const style = ref<FloatingPanelStyle>({ position: 'fixed', top: '0px', left: '0px' })
  const placement = ref<'bottom' | 'top'>('bottom')
  let frame = 0

  function horizontalPosition(rect: DOMRect, width: number, viewportWidth: number): number {
    const start = rect.left
    const end = rect.right - width
    const fitsStart = start + width <= viewportWidth - margin
    const fitsEnd = end >= margin
    const preferred = align === 'start'
      ? (fitsStart || !fitsEnd ? start : end)
      : (fitsEnd || !fitsStart ? end : start)
    return Math.min(Math.max(margin, preferred), Math.max(margin, viewportWidth - margin - width))
  }

  function update(): void {
    const anchorElement = anchor()
    const panelElement = panel.value
    if (!open() || !anchorElement || !panelElement || typeof window === 'undefined') return
    const rect = anchorElement.getBoundingClientRect()
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth
    const viewportHeight = window.innerHeight
    const below = viewportHeight - rect.bottom - gap - margin
    const above = rect.top - gap - margin
    const ceiling = explicitMaxHeight ?? Number.POSITIVE_INFINITY
    const contentHeight = Math.ceil(panelElement.scrollHeight)
    const wanted = Math.min(Math.max(contentHeight, reserveHeight), ceiling)
    placement.value = below < wanted && above > below ? 'top' : 'bottom'
    const available = placement.value === 'bottom' ? below : above
    const resolvedMax = Math.max(96, Math.floor(Math.min(ceiling, available)))
    const fitsWithoutScroll = contentHeight > 0 && reserveHeight <= resolvedMax && contentHeight <= resolvedMax
    style.value = {
      position: 'fixed',
      left: `${Math.round(horizontalPosition(rect, panelElement.offsetWidth, viewportWidth))}px`,
      ...(placement.value === 'bottom'
        ? { top: `${Math.round(rect.bottom + gap)}px` }
        : { bottom: `${Math.round(viewportHeight - rect.top + gap)}px` }),
      maxHeight: `${resolvedMax}px`,
      ...(fitsWithoutScroll ? { overflowY: 'hidden' } : {})
    }
  }

  function cancelScheduled(): void {
    if (frame !== 0 && typeof window !== 'undefined') {
      cancelAnimationFrame(frame)
    }
    frame = 0
  }

  function schedule(): void {
    if (frame !== 0) return
    let ranSynchronously = false
    const scheduledFrame = requestAnimationFrame(() => {
      ranSynchronously = true
      frame = 0
      update()
    })
    if (!ranSynchronously) frame = scheduledFrame
  }

  function listen(active: boolean): void {
    if (typeof window === 'undefined') return
    if (active) {
      window.addEventListener('resize', schedule, RESIZE_LISTENER_OPTIONS)
      window.addEventListener('scroll', schedule, SCROLL_LISTENER_OPTIONS)
    } else {
      window.removeEventListener('resize', schedule)
      window.removeEventListener('scroll', schedule, true)
      cancelScheduled()
    }
  }

  watch(open, async (isOpen) => {
    listen(false)
    if (!isOpen) return
    await nextTick()
    // 等渲染的这一拍里可能又关上了
    if (!open()) return
    update()
    listen(true)
  }, { immediate: true })

  if (getCurrentScope()) onScopeDispose(() => {
    listen(false)
    cancelScheduled()
  })

  return { style, placement, update }
}
