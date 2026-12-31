import type { Locator } from '@playwright/test'

/** Capture computed styles on the real CSS transition before the next browser command can miss it. */
export async function sampleTransition(root: Locator, selector: string, property: string, times: number[]) {
  // A handle confirms registration without waiting for a transition that the caller has yet to trigger.
  const handle = await root.evaluateHandle((element, options) => ({ samples: new Promise<string[]>((resolve) => {
    function capture(event: Event) {
      const target = event.target
      if (!(target instanceof Element) || !target.matches(options.selector)
        || (event as TransitionEvent).propertyName !== options.property) return
      const transition = target.getAnimations().find(animation =>
        animation instanceof CSSTransition && animation.transitionProperty === options.property)
      if (!transition) return
      element.removeEventListener('transitionrun', capture)
      transition.pause()
      const samples = options.times.map((time) => {
        transition.currentTime = time
        return getComputedStyle(target).getPropertyValue(options.property)
      })
      transition.finish()
      resolve(samples)
    }
    element.addEventListener('transitionrun', capture)
  }) }), { selector, property, times })
  return async () => {
    try { return await handle.evaluate(result => result.samples) } finally { await handle.dispose() }
  }
}
