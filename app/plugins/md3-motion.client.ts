import { gsap } from 'gsap'

export default defineNuxtPlugin(() => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  if (reduced.matches) return

  const materialButtonSelector = [
    'md-filled-button',
    'md-filled-tonal-button',
    'md-elevated-button',
    'md-outlined-button',
    'md-text-button',
    'md-icon-button'
  ].join(',')

  const press = (event: PointerEvent) => {
    // Material Web already provides ripple and state-layer feedback. The
    // composed path check works even when the actual pointer target is the
    // native button inside the component's Shadow DOM.
    const pressesMaterialButton = event.composedPath().some(node => (
      node instanceof HTMLElement && node.matches(materialButtonSelector)
    ))
    if (pressesMaterialButton) return

    const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('button, [role="button"], a')
    if (!target) return
    // 带 md-ripple 的控件已经用 MD3 涟漪反馈，别再叠一层 GSAP 缩放（那是给普通按钮的替代品）
    if (target.querySelector(':scope > md-ripple')) return
    gsap.killTweensOf(target)
    gsap.to(target, { scale: 0.96, duration: 0.14, ease: 'power2.out' })
    const release = () => {
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      gsap.to(target, { scale: 1, duration: 0.45, ease: 'elastic.out(1, 0.45)', clearProps: 'transform' })
    }
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
  }

  document.addEventListener('pointerdown', press)
})
