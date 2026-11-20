import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { IMAGE_PENDING_ATTR, observeImageFade, prepareImageFade } from '../../app/utils/image-fade'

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
})
