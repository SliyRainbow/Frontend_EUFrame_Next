/**
 * 滚动校准辅助：把 main 滚到 target，并在 800ms 窗口内追校尺寸异步撑开。
 *
 * 触发场景：列表页（瀑布流、图片懒加载）从详情页 popstate 返回时，第 N 页的累积 items
 * 已经在 store 里，但 DOM 尚未 reflow 到完整高度——直接 scrollTo 会被浏览器截到
 * `scrollHeight - clientHeight`，看起来"返回卡在第一页底"。
 *
 * 用 ResizeObserver 监听 main 与首个子元素，在 800ms 窗口内每次高度变化都重新尝试滚到
 * target；超过窗口或精确命中即停。窗口足够覆盖瀑布流图片解码 + 布局抖动。
 */
export function scrollMainToWithCalibration(main: HTMLElement, target: number) {
  main.scrollTop = target

  if (typeof ResizeObserver === 'undefined') return

  const startedAt = (typeof performance !== 'undefined' ? performance.now() : Date.now())
  const WINDOW_MS = 800
  let stopped = false

  const tryScroll = () => {
    if (stopped) return
    const max = main.scrollHeight - main.clientHeight
    const next = Math.min(target, Math.max(0, max))
    if (Math.abs(main.scrollTop - next) > 1) main.scrollTop = next
    if (max >= target && Math.abs(main.scrollTop - target) <= 1) {
      stop()
    }
  }

  const observer = new ResizeObserver(() => {
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now())
    if (now - startedAt > WINDOW_MS) {
      stop()
      return
    }
    tryScroll()
  })

  function stop() {
    if (stopped) return
    stopped = true
    observer.disconnect()
  }

  observer.observe(main)
  const firstChild = main.firstElementChild
  if (firstChild instanceof Element) observer.observe(firstChild)

  setTimeout(stop, WINDOW_MS + 50)
}
