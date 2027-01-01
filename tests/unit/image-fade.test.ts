import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import imageFadePlugin from '../../app/plugins/imageFade.client'
import { IMAGE_FADE_IGNORE_ATTR, IMAGE_PENDING_ATTR, observeImageFade, prepareImageFade } from '../../app/utils/imageFade'

vi.hoisted(() => {
  ;(globalThis as { defineNuxtPlugin?: unknown }).defineNuxtPlugin = (plugin: unknown) => plugin
})

/** happy-dom 不会真的去拉网络，complete/naturalWidth 只能自己摆。 */
function makeImage(loaded = false) {
  const img = document.createElement('img')
  img.src = '/cover.webp'
  Object.defineProperty(img, 'complete', { configurable: true, get: () => loaded })
  Object.defineProperty(img, 'naturalWidth', { configurable: true, get: () => (loaded ? 640 : 0) })
  document.body.append(img)
  return img
}

function finishLoading(img: HTMLImageElement) {
  Object.defineProperty(img, 'complete', { configurable: true, get: () => true })
  Object.defineProperty(img, 'naturalWidth', { configurable: true, get: () => 640 })
  img.dispatchEvent(new Event('load'))
}

describe('image fade', () => {
  let stop: (() => void) | null = null

  beforeEach(() => {
    document.body.innerHTML = ''
    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })))
  })

  afterEach(() => {
    stop?.()
    stop = null
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('hides an image that is still loading and reveals it after load + decode', async () => {
    const img = makeImage()
    stop = observeImageFade(document.body)

    expect(img.style.opacity).toBe('0')
    expect(img.hasAttribute(IMAGE_PENDING_ATTR)).toBe(true)

    finishLoading(img)
    await Promise.resolve()

    expect(img.hasAttribute(IMAGE_PENDING_ATTR)).toBe(false)
    expect(img.style.opacity).toBe('')
    expect(img.style.transition).toContain('opacity')

    // 过渡结束后清掉内联 transition，别压住图片自己的 hover 变换
    vi.advanceTimersByTime(400)
    expect(img.style.transition).toBe('')
  })

  it('leaves an already painted image alone instead of replaying the fade', () => {
    const img = makeImage(true)
    stop = observeImageFade(document.body)

    expect(img.style.opacity).toBe('')
    expect(img.hasAttribute(IMAGE_PENDING_ATTR)).toBe(false)
  })

  it('reveals failed images too, so a 404 never leaves a transparent hole', async () => {
    const img = makeImage()
    stop = observeImageFade(document.body)

    img.dispatchEvent(new Event('error'))
    await Promise.resolve()

    expect(img.hasAttribute(IMAGE_PENDING_ATTR)).toBe(false)
    expect(img.style.opacity).toBe('')
  })

  it('picks up images inserted after the observer starts', async () => {
    stop = observeImageFade(document.body)

    const img = makeImage()
    await vi.advanceTimersByTimeAsync(0)

    expect(img.style.opacity).toBe('0')
    expect(img.hasAttribute(IMAGE_PENDING_ATTR)).toBe(true)
  })

  it('skips querySelectorAll for direct img and childless leaf insertions while scanning container subtrees', async () => {
    stop = observeImageFade(document.body)

    const directImg = document.createElement('img')
    directImg.src = '/direct.webp'
    Object.defineProperty(directImg, 'complete', { configurable: true, get: () => false })
    const directImgQuerySpy = vi.spyOn(directImg, 'querySelectorAll')

    const leafSpan = document.createElement('span')
    leafSpan.textContent = 'caption'
    const leafQuerySpy = vi.spyOn(leafSpan, 'querySelectorAll')

    const container = document.createElement('div')
    const nestedImg = document.createElement('img')
    nestedImg.src = '/nested.webp'
    Object.defineProperty(nestedImg, 'complete', { configurable: true, get: () => false })
    container.append(nestedImg)
    const containerQuerySpy = vi.spyOn(container, 'querySelectorAll')

    document.body.append(directImg, leafSpan, container)
    await vi.advanceTimersByTimeAsync(0)

    expect(directImg.hasAttribute(IMAGE_PENDING_ATTR)).toBe(true)
    expect(directImg.style.opacity).toBe('0')
    expect(directImgQuerySpy).not.toHaveBeenCalled()

    expect(leafQuerySpy).not.toHaveBeenCalled()

    expect(containerQuerySpy).toHaveBeenCalledWith('img')
    expect(nestedImg.hasAttribute(IMAGE_PENDING_ATTR)).toBe(true)
    expect(nestedImg.style.opacity).toBe('0')
  })

  it('skips the transition when the user asks for reduced motion', async () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })))
    const img = makeImage()
    stop = observeImageFade(document.body)

    finishLoading(img)
    await Promise.resolve()

    expect(img.hasAttribute(IMAGE_PENDING_ATTR)).toBe(false)
    expect(img.style.opacity).toBe('')
    expect(img.style.transition).toBe('')
  })

  it('does not take over the same element twice', () => {
    const img = makeImage()
    const tracked = new WeakSet<HTMLImageElement>()

    prepareImageFade(img, tracked)
    img.style.opacity = '0.7'
    prepareImageFade(img, tracked)

    // 第二次调用要是重新接管，这里会被改回 0
    expect(img.style.opacity).toBe('0.7')
  })

  it('skips images opted out via data-img-fade-ignore so secondary hover screenshot layers never trigger container pending shimmers', async () => {
    stop = observeImageFade(document.body)

    const ignored = document.createElement('img')
    ignored.setAttribute(IMAGE_FADE_IGNORE_ATTR, '')
    ignored.src = '/shot-2.webp'
    Object.defineProperty(ignored, 'complete', { configurable: true, get: () => false })
    document.body.append(ignored)
    await vi.advanceTimersByTimeAsync(0)

    expect(ignored.hasAttribute(IMAGE_PENDING_ATTR)).toBe(false)
    expect(ignored.style.opacity).toBe('')
  })

  it('pre-warms lazy images approaching the app-content scroll container', () => {
    const observed: Array<{ target: Element, root: Element | Document | null | undefined, rootMargin: string | undefined }> = []
    let triggerIntersect: ((target: Element) => void) | undefined
    const disconnect = vi.fn()
    const unobserve = vi.fn()

    vi.stubGlobal('IntersectionObserver', class {
      private cb: IntersectionObserverCallback
      private options?: IntersectionObserverInit
      constructor(cb: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        this.cb = cb
        this.options = options
        triggerIntersect = (target: Element) => this.cb(
          [{ isIntersecting: true, target } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver
        )
      }

      observe(target: Element) {
        observed.push({ target, root: this.options?.root, rootMargin: this.options?.rootMargin })
      }

      unobserve = unobserve
      disconnect = disconnect
    })

    const scroller = document.createElement('main')
    scroller.setAttribute('data-testid', 'app-content')
    const img = makeImage(false)
    img.setAttribute('loading', 'lazy')
    scroller.append(img)
    document.body.append(scroller)

    stop = observeImageFade(document.body)

    expect(observed).toHaveLength(1)
    expect(observed[0]?.root).toBe(scroller)
    expect(observed[0]?.rootMargin).toBe('1200px 0px')

    triggerIntersect?.(img)
    expect(img.loading).toBe('eager')
    expect(unobserve).toHaveBeenCalledWith(img)

    stop()
    stop = null
    expect(disconnect).toHaveBeenCalledTimes(1)
  })

  it('defers DOM takeover until app:suspense:resolve while Nuxt async Suspense hydration is still in flight', () => {
    const img = makeImage(false)
    img.setAttribute('loading', 'lazy')

    const hooks = new Map<string, () => void>()
    let unmountCb: (() => void) | undefined
    const fakeNuxtApp = {
      isHydrating: true,
      hook: (name: string, cb: () => void) => {
        hooks.set(name, cb)
      },
      vueApp: {
        onUnmount: (cb: () => void) => {
          unmountCb = cb
        }
      }
    }

    ;(imageFadePlugin as unknown as (app: typeof fakeNuxtApp) => void)(fakeNuxtApp)

    // app:mounted 触发时异步页面仍在 hydrating，严禁提前改写 SSR <img> 属性引发水合失配
    hooks.get('app:mounted')?.()
    expect(img.hasAttribute(IMAGE_PENDING_ATTR)).toBe(false)
    expect(img.style.opacity).toBe('')

    // 所有嵌套 Suspense 水合完毕触发 app:suspense:resolve 后再安全接管
    fakeNuxtApp.isHydrating = false
    hooks.get('app:suspense:resolve')?.()
    expect(img.hasAttribute(IMAGE_PENDING_ATTR)).toBe(true)
    expect(img.style.opacity).toBe('0')

    unmountCb?.()
  })
})
