import { getCurrentScope, onScopeDispose } from 'vue'
import { useState } from '#imports'

/** 新激活面板重排期间补偿 scrollTop 的最大帧数（约 1/3 秒）。 */
const MAX_RESTORE_FRAMES = 20

export interface TabScrollMemoryOptions {
  /** 多页签共享的主滚动容器访问器。 */
  container: () => HTMLElement | null
  /** 页签栏精确吸顶时的 scrollTop，未访问页签最多回退至该吸顶线。 */
  stuckScrollTop: () => number
}

export interface TabScrollMemory<Tab extends string> {
  /** 离开当前页签前记录其滚动偏移。 */
  remember: (tab: Tab) => void
  /** 目标页签可见后恢复其历史滚动偏移。 */
  restore: (tab: Tab) => void
  /** 会话切换时清空历史滚动记忆并取消未完成帧回调。 */
  forget: () => void
}

/**
 * 为共享同一滚动容器的多页签视图维护独立滚动偏移记忆，并在作用域销毁或容器脱离 DOM 时自动终止动画帧。
 */
export function useTabScrollMemory<Tab extends string>(key: string, options: TabScrollMemoryOptions): TabScrollMemory<Tab> {
  const positions = useState<Partial<Record<Tab, number>>>(key, () => ({}))
  let frame = 0

  function cancelPendingFrame(): void {
    if (frame !== 0) {
      cancelAnimationFrame(frame)
      frame = 0
    }
  }

  if (getCurrentScope()) {
    if (getCurrentScope()) onScopeDispose(cancelPendingFrame)
  }

  function remember(tab: Tab): void {
    const container = options.container()
    if (container) {
      positions.value = { ...positions.value, [tab]: container.scrollTop }
    }
  }

  function restore(tab: Tab): void {
    const container = options.container()
    if (!container) return
    const wasConnected = container.isConnected
    const target = positions.value[tab] ?? Math.min(container.scrollTop, options.stuckScrollTop())
    cancelPendingFrame()
    let attempts = 0
    const apply = () => {
      frame = 0
      const current = options.container()
      if (!current || current !== container || (wasConnected && !current.isConnected)) return
      current.scrollTop = target
      if (Math.abs(current.scrollTop - target) > 1 && ++attempts < MAX_RESTORE_FRAMES) {
        frame = requestAnimationFrame(apply)
      }
    }
    apply()
  }

  function forget(): void {
    cancelPendingFrame()
    positions.value = {}
  }

  return { remember, restore, forget }
}
