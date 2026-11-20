import { peekPendingScroll, takePendingScroll } from './page-scroll-buffer'
import { scrollMainToWithCalibration } from './scroll-calibration'

const LAYOUT_SCOPE = '[data-layout-scope]'
const SCROLL_CONTAINER = '[data-testid="app-content"]'

export function findPendingLayoutScrollContainer(root: ParentNode): HTMLElement | null {
  const pending = peekPendingScroll()
  if (!pending || pending.layout === false) return null

  const scopes = root instanceof Element && root.matches(LAYOUT_SCOPE)
    ? [root]
    : Array.from(root.querySelectorAll<HTMLElement>(LAYOUT_SCOPE))
  const scope = scopes.find(element => element.getAttribute('data-layout-scope') === pending.layout)
  return scope?.querySelector<HTMLElement>(SCROLL_CONTAINER) ?? null
}

export function applyPendingLayoutScroll(root: ParentNode, hash = '', behavior: ScrollBehavior = 'auto'): boolean {
  const main = findPendingLayoutScrollContainer(root)
  if (!main) return false

  const pending = takePendingScroll()
  if (!pending) return false

  if (pending.top === null && hash) {
    try {
      const target = main.querySelector<HTMLElement>(hash)
      if (target) main.scrollTo({ top: target.offsetTop - main.offsetTop, behavior })
    } catch {
      // An invalid hash must not break navigation after the target layout mounts.
    }
    return true
  }

  if (pending.top === null) return true
  if (pending.calibrate) scrollMainToWithCalibration(main, pending.top)
  else main.scrollTop = pending.top
  return true
}
