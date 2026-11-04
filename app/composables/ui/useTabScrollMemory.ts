import { useState } from '#imports'

/** 新显示的标签还在排版时，最多再补这么多帧（约 1/3 秒） */
const MAX_RESTORE_FRAMES = 20

export interface TabScrollMemoryOptions {
  /** 几个标签共用的滚动容器 */
  container: () => HTMLElement | null
  /** 标签栏刚好吸顶时容器的 scrollTop：没去过的标签最多滚回到这里 */
  stuckScrollTop: () => number
}

export interface TabScrollMemory<Tab extends string> {
  /** 切走之前调用：记下这个标签看到了哪里 */
  remember: (tab: Tab) => void
  /** 这个标签已经显示出来之后调用：回到它上次的位置 */
  restore: (tab: Tab) => void
  /** 换了人：记下的位置对下一个人没有意义 */
  forget: () => void
}

/**
 * 同一个滚动容器里切换的几个标签页，各记各的滚动位置：切走时记下，切回来时还原。
 * 没去过的标签从头看，但不把已经吸顶的标签栏又滚回去——最多回到刚好吸顶的位置；还没吸顶就不动。
 *
 * 位置放在 useState：进详情页再回到首页，另外几个标签也还记得。刚显示出来的标签可能还在排版
 * （瀑布流要重新量尺寸），内容不够高时浏览器会把 scrollTop 截短，所以接下来几帧里再补。
 */
export function useTabScrollMemory<Tab extends string>(key: string, options: TabScrollMemoryOptions): TabScrollMemory<Tab> {
  const positions = useState<Partial<Record<Tab, number>>>(key, () => ({}))
  let frame = 0

  function remember(tab: Tab): void {
    const container = options.container()
    if (container) positions.value = { ...positions.value, [tab]: container.scrollTop }
  }

  function restore(tab: Tab): void {
    const container = options.container()
    if (!container) return
    const target = positions.value[tab] ?? Math.min(container.scrollTop, options.stuckScrollTop())
    cancelAnimationFrame(frame)
    let attempts = 0
    const apply = () => {
      container.scrollTop = target
      if (Math.abs(container.scrollTop - target) > 1 && ++attempts < MAX_RESTORE_FRAMES) {
        frame = requestAnimationFrame(apply)
      }
    }
    apply()
  }

  function forget(): void {
    cancelAnimationFrame(frame)
    positions.value = {}
  }

  return { remember, restore, forget }
}
