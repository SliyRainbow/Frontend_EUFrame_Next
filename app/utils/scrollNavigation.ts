const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Escape', 'Tab'])

/** Prevents browser scroll anchoring from moving the viewport during an explicit content reorder. */
export function suspendScrollAnchoring(main: HTMLElement, signal: AbortSignal): () => void {
  if (signal.aborted) return () => {}
  const value = main.style.getPropertyValue('overflow-anchor')
  const priority = main.style.getPropertyPriority('overflow-anchor')
  let restored = false

  function restore() {
    if (restored) return
    restored = true
    signal.removeEventListener('abort', restore)
    // Commit pending layout with anchoring disabled before restoring the original policy.
    main.getBoundingClientRect()
    if (value) main.style.setProperty('overflow-anchor', value, priority)
    else main.style.removeProperty('overflow-anchor')
  }

  main.style.setProperty('overflow-anchor', 'none')
  signal.addEventListener('abort', restore, { once: true })
  return restore
}

/** Scrolls within the page shell; user input or an invalidated action cancels the movement. */
export function scrollMainTo(
  main: HTMLElement,
  top: number,
  options: { signal: AbortSignal, reducedMotion: boolean }
): Promise<boolean> {
  const view = main.ownerDocument.defaultView
  if (!view || options.signal.aborted || !main.isConnected) return Promise.resolve(false)
  const target = Math.max(0, Math.min(top, main.scrollHeight - main.clientHeight))
  if (Math.abs(main.scrollTop - target) <= 1) return Promise.resolve(true)
  if (options.reducedMotion) {
    main.scrollTo({ top: target, behavior: 'instant' })
    return Promise.resolve(true)
  }

  return new Promise((resolve) => {
    const listeners = new AbortController()
    const startedAt = view.performance.now()
    let frame = 0
    let finished = false

    function finish(completed: boolean) {
      if (finished) return
      finished = true
      view!.cancelAnimationFrame(frame)
      listeners.abort()
      options.signal.removeEventListener('abort', cancel)
      if (!completed) main.scrollTo({ top: main.scrollTop, behavior: 'instant' })
      resolve(completed)
    }

    function cancel() { finish(false) }
    function check() {
      if (!main.isConnected) { finish(false); return }
      if (Math.abs(main.scrollTop - target) <= 1) { finish(true); return }
      // Native scroll duration varies by browser; a bounded wait also handles layout changes.
      if (view!.performance.now() - startedAt > 2000) { finish(false); return }
      frame = view!.requestAnimationFrame(check)
    }

    const passive = { passive: true, signal: listeners.signal }
    for (const event of ['wheel', 'touchstart', 'pointerdown']) main.addEventListener(event, cancel, passive)
    main.ownerDocument.addEventListener('keydown', (event) => {
      if (SCROLL_KEYS.has(event.key)) cancel()
    }, { signal: listeners.signal })
    main.ownerDocument.addEventListener('visibilitychange', () => {
      if (main.ownerDocument.hidden) cancel()
    }, { signal: listeners.signal })
    view.addEventListener('resize', cancel, passive)
    options.signal.addEventListener('abort', cancel, { once: true })
    main.scrollTo({ top: target, behavior: 'smooth' })
    frame = view.requestAnimationFrame(check)
  })
}
