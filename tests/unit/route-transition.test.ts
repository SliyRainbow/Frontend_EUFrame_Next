import {
  createSameLayoutPageTransition,
  isCrossLayoutNavigation,
  resolveRouteLayout,
  setupCrossLayoutViewTransition
} from '../../app/utils/routeTransition'

const gsapMocks = vi.hoisted(() => ({
  killTweensOf: vi.fn(),
  set: vi.fn(),
  to: vi.fn()
}))

vi.mock('gsap', () => ({ gsap: gsapMocks }))

function route(layout?: string | false, matched = [{}], fullPath?: string) {
  return { meta: { layout } as Record<string, unknown>, matched, fullPath }
}

describe('route transition coordination', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })))
    gsapMocks.to.mockImplementation((_element, vars: { onComplete?: () => void }) => {
      vars.onComplete?.()
      return {}
    })
  })

  it('resolves implicit layouts and only marks real cross-layout navigations', () => {
    expect(resolveRouteLayout(route())).toBe('default')
    expect(resolveRouteLayout(route('admin'))).toBe('admin')
    expect(resolveRouteLayout(route(false))).toBe(false)
    expect(isCrossLayoutNavigation(route('admin'), route())).toBe(true)
    expect(isCrossLayoutNavigation(route('admin'), route('admin'))).toBe(false)
    expect(isCrossLayoutNavigation(route('admin'), route(undefined, []))).toBe(false)
  })

  it('drives native startViewTransition across layouts and waits for page:finish before releasing snapshot', async () => {
    let beforeResolveGuard: ((to: ReturnType<typeof route>, from: ReturnType<typeof route>) => Promise<void> | void) | undefined
    let pageFinishHook: (() => void) | undefined
    let finishViewTransition!: () => void
    const finished = new Promise<void>((resolve) => {
      finishViewTransition = resolve
    })
    const startViewTransition = vi.fn((update: () => Promise<unknown> | void) => {
      const updateResult = update()
      void Promise.resolve(updateResult).then(() => finishViewTransition())
      return { finished }
    })
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      value: startViewTransition
    })

    const dispose = setupCrossLayoutViewTransition(
      {
        beforeResolve: (guard) => {
          beforeResolveGuard = guard
          return () => { beforeResolveGuard = undefined }
        }
      },
      {
        hook: (name, cb) => {
          if (name === 'page:finish') pageFinishHook = cb
          return () => { pageFinishHook = undefined }
        }
      }
    )

    try {
      await beforeResolveGuard?.({ ...route(), fullPath: '/video' }, { ...route(), fullPath: '/' })
      expect(startViewTransition).not.toHaveBeenCalled()

      await beforeResolveGuard?.({ ...route('admin'), fullPath: '/admin' }, { ...route(), fullPath: '/' })
      expect(startViewTransition).toHaveBeenCalledOnce()
      expect(document.documentElement.dataset.crossLayoutTransition).toBe('true')

      pageFinishHook?.()
      await finished
      await Promise.resolve()
      expect(document.documentElement.dataset.crossLayoutTransition).toBeUndefined()
    } finally {
      dispose()
      delete (document as { startViewTransition?: unknown }).startViewTransition
    }
  })

  it('keeps the existing GSAP leave and enter animation for same-layout pages', async () => {
    const applyScroll = vi.fn()
    const transition = createSameLayoutPageTransition(applyScroll)
    const element = document.createElement('section')
    const leaveDone = vi.fn()
    const enterDone = vi.fn()

    transition.onBeforeLeave(element)
    transition.onLeave(element, leaveDone)
    await vi.dynamicImportSettled()
    transition.onBeforeEnter(element)
    transition.onEnter(element, enterDone)
    await vi.dynamicImportSettled()

    expect(transition.mode).toBe('out-in')
    expect(gsapMocks.to).toHaveBeenNthCalledWith(1, element, expect.objectContaining({
      autoAlpha: 0,
      y: -5,
      duration: 0.34,
      ease: 'power2.inOut'
    }))
    expect(gsapMocks.to).toHaveBeenNthCalledWith(2, element, expect.objectContaining({
      autoAlpha: 1,
      y: 0,
      duration: 0.34,
      ease: 'power2.inOut'
    }))
    expect(applyScroll).toHaveBeenCalledWith(element)
    expect(leaveDone).toHaveBeenCalledOnce()
    expect(enterDone).toHaveBeenCalledOnce()
    expect(gsapMocks.set).toHaveBeenCalledWith(element, { clearProps: 'opacity,transform,visibility' })
  })

  /**
   * 滚动必须在 onEnter 应用，不能提前到 onBeforeEnter。
   * Vue 的 beforeEnter 在 hostInsert 之前触发，那时滚动容器还是空的，正数 scrollTop 会被浏览器
   * 夹回 0 ——"返回列表停在顶部而不是离开时的位置"。真机上偶尔能靠 ResizeObserver 校准救回来，
   * 但那依赖插入内容时滚动条出现改变了容器尺寸；overlay 滚动条（macOS / scrollbar-gutter: stable）
   * 下不会触发，恢复就彻底失效。
   */
  it('applies the pending scroll only after the entering element is inserted', () => {
    const applyScroll = vi.fn()
    const transition = createSameLayoutPageTransition(applyScroll)
    const element = document.createElement('section')

    transition.onBeforeEnter(element)
    expect(applyScroll).not.toHaveBeenCalled()

    transition.onEnter(element, vi.fn())
    expect(applyScroll).toHaveBeenCalledOnce()
    expect(applyScroll).toHaveBeenCalledWith(element)
  })

  it('finishes reduced-motion transitions immediately and clears inline transition styles', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })))
    const transition = createSameLayoutPageTransition(vi.fn())
    const element = document.createElement('section')
    const leaveDone = vi.fn()
    const enterDone = vi.fn()

    transition.onBeforeLeave(element)
    transition.onLeave(element, leaveDone)
    transition.onBeforeEnter(element)
    transition.onEnter(element, enterDone)

    expect(gsapMocks.to).not.toHaveBeenCalled()
    expect(leaveDone).toHaveBeenCalledOnce()
    expect(enterDone).toHaveBeenCalledOnce()
    expect(gsapMocks.set).toHaveBeenCalledTimes(4)
    expect(gsapMocks.set).toHaveBeenCalledWith(element, { clearProps: 'opacity,transform,visibility' })
  })

  it('keeps transitioning pages inactive until their completion callbacks run', () => {
    let complete = () => {}
    gsapMocks.to.mockImplementation((_element, vars: { onComplete: () => void }) => {
      complete = vars.onComplete
      return {}
    })
    const transition = createSameLayoutPageTransition(vi.fn())
    const element = document.createElement('section')
    const done = vi.fn()
    transition.onBeforeLeave(element)
    transition.onLeave(element, done)
    expect(element.hasAttribute('inert')).toBe(true)
    expect(done).not.toHaveBeenCalled()
    complete()
    expect(element.hasAttribute('inert')).toBe(false)
    transition.onBeforeEnter(element)
    transition.onEnter(element, done)
    expect(element.hasAttribute('inert')).toBe(true)
    complete()
    expect(element.hasAttribute('inert')).toBe(false)
    expect(done).toHaveBeenCalledTimes(2)
  })

  it('restores interaction on cancellation and preserves caller-managed inertness', () => {
    const transition = createSameLayoutPageTransition(vi.fn())
    const element = document.createElement('section')
    transition.onBeforeEnter(element)
    transition.onEnterCancelled(element)
    expect(element.hasAttribute('inert')).toBe(false)
    transition.onBeforeLeave(element)
    transition.onLeaveCancelled(element)
    expect(element.hasAttribute('inert')).toBe(false)
    element.setAttribute('inert', '')
    transition.onBeforeEnter(element)
    transition.onEnterCancelled(element)
    expect(element.hasAttribute('inert')).toBe(true)
  })
})
