import { gsap } from 'gsap'

export default defineNuxtPlugin((nuxtApp) => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  if (reduced.matches) return

  const press = (event: PointerEvent) => {
    const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('button, [role="button"], a')
    if (!target) return
    gsap.to(target, { scale: 0.96, duration: 0.14, ease: 'power2.out' })
    const release = () => gsap.to(target, { scale: 1, duration: 0.45, ease: 'elastic.out(1, 0.45)', clearProps: 'transform' })
    window.addEventListener('pointerup', release, { once: true })
    window.addEventListener('pointercancel', release, { once: true })
  }

  document.addEventListener('pointerdown', press)
})
