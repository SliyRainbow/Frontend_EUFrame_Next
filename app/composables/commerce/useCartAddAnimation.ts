import { getCurrentScope, onScopeDispose, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { safeImageUrl } from '../../utils/safeUrl'

interface CartAnimationSource {
  image: HTMLImageElement | null
  trigger: HTMLElement | null
  src: string
}

/** 成功加购后的视觉反馈；生命周期绑定当前商品和账号，不参与购物车状态更新。 */
export function useCartAddAnimation(identity: MaybeRefOrGetter<string>, reducedMotion: MaybeRefOrGetter<boolean>) {
  let flight: HTMLImageElement | null = null
  let motion: Animation | null = null
  let pulse: Animation | null = null

  function cancel() {
    if (motion) {
      motion.onfinish = null
      motion.cancel()
      motion = null
    }
    pulse?.cancel()
    pulse = null
    flight?.remove()
    flight = null
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', cancel)
      window.removeEventListener('scroll', cancel, true)
    }
  }

  function visibleCenter(element: HTMLElement | null) {
    if (!element?.isConnected) return null
    const box = element.getBoundingClientRect()
    const style = getComputedStyle(element)
    if (!box.width || !box.height || style.visibility === 'hidden' || style.display === 'none') return null
    const clip = element.closest('main')?.getBoundingClientRect()
    const left = Math.max(0, box.left, clip?.left ?? 0)
    const right = Math.min(window.innerWidth, box.right, clip?.right ?? window.innerWidth)
    const top = Math.max(0, box.top, clip?.top ?? 0)
    const bottom = Math.min(window.innerHeight, box.bottom, clip?.bottom ?? window.innerHeight)
    return right > left && bottom > top ? { x: (left + right) / 2, y: (top + bottom) / 2 } : null
  }

  /** 点击时记录图片来源，防止请求期间切换规格后飞出另一件商品的图片。 */
  function capture(image: HTMLImageElement | null, trigger: EventTarget | null): CartAnimationSource {
    return {
      image,
      trigger: trigger instanceof HTMLElement ? trigger : null,
      src: image?.complete && image.naturalWidth > 0 ? safeImageUrl(image.getAttribute('src')) : ''
    }
  }

  function play(source: CartAnimationSource) {
    if (typeof document === 'undefined') return
    cancel()
    if (toValue(reducedMotion) || document.hidden) return
    const target = document.querySelector<HTMLElement>('[data-cart-animation-target]')
    const end = visibleCenter(target)
    if (!target || !end || typeof target.animate !== 'function') return
    const acknowledge = () => {
      if (!target.isConnected || toValue(reducedMotion)) return
      pulse = target.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16)', offset: 0.45 }, { transform: 'scale(1)' }],
        { duration: 240, easing: 'ease-out' })
    }
    const start = visibleCenter(source.image) ?? visibleCenter(source.trigger)
    if (!start || !source.src) { acknowledge(); return }

    const size = window.innerWidth < 640 ? 48 : 64
    const thumbnail = document.createElement('img')
    thumbnail.src = source.src
    thumbnail.alt = ''
    thumbnail.setAttribute('aria-hidden', 'true')
    thumbnail.setAttribute('data-cart-flight', '')
    Object.assign(thumbnail.style, {
      position: 'fixed', left: '0', top: '0', width: `${size}px`, height: `${size}px`,
      objectFit: 'cover', pointerEvents: 'none', zIndex: '70', borderRadius: 'var(--md-sys-shape-medium)',
      background: 'var(--md-sys-color-surface)', boxShadow: '0 4px 14px rgb(0 0 0 / 20%)',
      transform: `translate3d(${start.x - size / 2}px, ${start.y - size / 2}px, 0)`
    })
    flight = thumbnail
    document.body.append(thumbnail)
    const control = { x: start.x + (end.x - start.x) * 0.35, y: Math.max(16, Math.min(start.y, end.y) - 96) }
    const frames = Array.from({ length: 25 }, (_, index) => {
      const t = index / 24
      const x = (1 - t) ** 2 * start.x + 2 * (1 - t) * t * control.x + t ** 2 * end.x
      const y = (1 - t) ** 2 * start.y + 2 * (1 - t) * t * control.y + t ** 2 * end.y
      return { offset: t, transform: `translate3d(${x - size / 2}px, ${y - size / 2}px, 0) scale(${1 - 0.82 * t})`,
        opacity: t < 0.8 ? 1 : (1 - t) / 0.2 }
    })
    motion = thumbnail.animate(frames, { duration: 640, easing: 'cubic-bezier(.35,0,.65,1)', fill: 'forwards' })
    motion.onfinish = () => { cancel(); acknowledge() }
    window.addEventListener('resize', cancel, { passive: true })
    window.addEventListener('scroll', cancel, { capture: true, passive: true })
  }

  watch(() => toValue(identity), cancel, { flush: 'sync' })
  watch(() => toValue(reducedMotion), (value) => { if (value) cancel() }, { flush: 'sync' })
  if (getCurrentScope()) onScopeDispose(() => { if (typeof window !== 'undefined') cancel() })
  return { capture, play }
}
