import { gsap } from 'gsap'

export default defineNuxtPlugin((nuxtApp) => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  if (reduced.matches) return

  const animatePage = () => {
    requestAnimationFrame(() => {
      const content = document.querySelector<HTMLElement>('[data-testid="app-content"]')
      if (!content) return
      gsap.fromTo(content.children, { autoAlpha: 0, y: 16 }, {
        autoAlpha: 1,
        y: 0,
        duration: 0.55,
        stagger: 0.045,
        ease: 'power3.out',
        clearProps: 'opacity,transform,visibility'
      })
      gsap.fromTo('[data-testid="home-feed-card"]', { autoAlpha: 0, y: 22, scale: 0.98 }, {
        autoAlpha: 1,
        y: 0,
        scale: 1,
        duration: 0.5,
        stagger: { each: 0.035, from: 'start' },
        ease: 'back.out(1.35)',
        clearProps: 'opacity,transform,visibility'
      })
    })
  }

  const press = (event: PointerEvent) => {
    const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('button, [role="button"], a')
    if (!target) return
    gsap.to(target, { scale: 0.96, duration: 0.14, ease: 'power2.out' })
    const release = () => gsap.to(target, { scale: 1, duration: 0.45, ease: 'elastic.out(1, 0.45)', clearProps: 'transform' })
    window.addEventListener('pointerup', release, { once: true })
    window.addEventListener('pointercancel', release, { once: true })
  }

  document.addEventListener('pointerdown', press)
  nuxtApp.hook('page:finish', animatePage)
  nuxtApp.hook('app:mounted', animatePage)
})
