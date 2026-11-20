import { applyPendingLayoutScroll, findPendingLayoutScrollContainer } from '../../app/utils/layout-scroll'
import { peekPendingScroll, setPendingScroll, takePendingScroll } from '../../app/utils/page-scroll-buffer'
import routerOptions from '../../app/router.options'
import type { RouteLocationNormalized } from 'vue-router'

function shell(layout: string, scrollTop = 0) {
  const root = document.createElement('div')
  root.dataset.layoutScope = layout
  const main = document.createElement('main')
  main.setAttribute('data-testid', 'app-content')
  main.scrollTop = scrollTop
  root.append(main)
  return { root, main }
}

describe('layout-scoped scroll restoration', () => {
  beforeEach(() => {
    document.body.replaceChildren()
    setPendingScroll(null)
  })

  afterEach(() => {
    takePendingScroll()
  })

  it('does not consume the buffer against an old layout shell', () => {
    const oldShell = shell('default', 91)
    document.body.append(oldShell.root)
    setPendingScroll({ top: 320, calibrate: false, layout: 'admin' })

    expect(findPendingLayoutScrollContainer(document)).toBeNull()
    expect(applyPendingLayoutScroll(document)).toBe(false)
    expect(oldShell.main.scrollTop).toBe(91)
    expect(peekPendingScroll()).toEqual({ top: 320, calibrate: false, layout: 'admin' })
  })

  it('consumes the buffer only after the target layout app-content mounts', () => {
    const oldShell = shell('default', 91)
    const newShell = shell('admin', 12)
    document.body.append(oldShell.root, newShell.root)
    setPendingScroll({ top: 320, calibrate: false, layout: 'admin' })

    expect(findPendingLayoutScrollContainer(document)).toBe(newShell.main)
    expect(applyPendingLayoutScroll(document)).toBe(true)
    expect(oldShell.main.scrollTop).toBe(91)
    expect(newShell.main.scrollTop).toBe(320)
    expect(peekPendingScroll()).toBeNull()
  })

  it('scopes hash lookup to the target layout main', () => {
    const oldShell = shell('default')
    const newShell = shell('admin')
    const oldTarget = document.createElement('div')
    const newTarget = document.createElement('div')
    oldTarget.id = 'section'
    newTarget.id = 'section'
    oldShell.main.append(oldTarget)
    newShell.main.append(newTarget)
    const scrollTo = vi.fn()
    newShell.main.scrollTo = scrollTo
    Object.defineProperty(newTarget, 'offsetTop', { configurable: true, value: 180 })
    Object.defineProperty(newShell.main, 'offsetTop', { configurable: true, value: 20 })
    document.body.append(oldShell.root, newShell.root)
    setPendingScroll({ top: null, calibrate: false, layout: 'admin' })

    expect(applyPendingLayoutScroll(document, '#section')).toBe(true)
    expect(scrollTo).toHaveBeenCalledWith({ top: 160, behavior: 'auto' })
    expect(peekPendingScroll()).toBeNull()
  })

  it('starts a smooth same-page anchor scroll without waiting for a page transition', () => {
    const mounted = shell('default', 40)
    const target = document.createElement('section')
    target.id = 'literature-toc'
    Object.defineProperty(target, 'offsetTop', { value: 600 })
    Object.defineProperty(mounted.main, 'offsetTop', { value: 20 })
    mounted.main.append(target)
    document.body.append(mounted.root)
    const scrollTo = vi.fn()
    mounted.main.scrollTo = scrollTo
    const from = { path: '/literature/9', hash: '', meta: {} } as RouteLocationNormalized
    const to = { ...from, hash: '#literature-toc' }

    routerOptions.scrollBehavior!(to, from, null)
    expect(scrollTo).toHaveBeenCalledWith({ top: 580, behavior: 'smooth' })
    expect(peekPendingScroll()).toBeNull()
  })

  it('leaves a cross-page anchor pending until the new page mounts', () => {
    const mounted = shell('default', 40)
    document.body.append(mounted.root)
    const scrollTo = vi.fn()
    mounted.main.scrollTo = scrollTo
    const from = { path: '/literature/8', hash: '', meta: {} } as RouteLocationNormalized
    const to = { ...from, path: '/literature/9', hash: '#literature-toc' }

    routerOptions.scrollBehavior!(to, from, null)
    expect(scrollTo).not.toHaveBeenCalled()
    expect(peekPendingScroll()).toEqual({ top: null, calibrate: false, layout: 'default' })
  })
})

describe('same-layout page transition scroll target', () => {
  beforeEach(() => {
    document.body.replaceChildren()
    setPendingScroll(null)
  })

  afterEach(() => {
    takePendingScroll()
  })

  /**
   * Vue 的 Transition.beforeEnter 在元素插入 DOM 之前触发，所以 app.vue 拿到的
   * element 是游离节点，closest('[data-layout-scope]') 必然为 null。
   * 之前的实现在这种情况下直接跳过滚动，导致正向导航不归零、返回不还原。
   */
  it('still applies the target scroll when the entering element is detached', () => {
    const mounted = shell('default', 640)
    document.body.append(mounted.root)
    const entering = document.createElement('div')

    expect(entering.closest('[data-layout-scope]')).toBeNull()

    setPendingScroll({ top: 0, calibrate: false, layout: 'default' })
    const scope = entering.closest<HTMLElement>('[data-layout-scope]')
    expect(applyPendingLayoutScroll(scope ?? document)).toBe(true)

    expect(mounted.main.scrollTop).toBe(0)
    expect(peekPendingScroll()).toBeNull()
  })
})
