import { useNuxtApp } from '#imports'

/** Short-lived scroll history scoped to the current Nuxt request/application. */
const histories = new WeakMap<object, Map<string, number>>()
const MAX_ENTRIES = 100

export function useNavigationHistory() {
  const app = useNuxtApp()
  let history = histories.get(app)
  if (!history) {
    history = new Map()
    histories.set(app, history)
  }
  const scrolls = history

  function recordScroll(fullPath: string, top: number) {
    scrolls.delete(fullPath)
    scrolls.set(fullPath, top)
    if (scrolls.size > MAX_ENTRIES) {
      const oldest = scrolls.keys().next().value
      if (oldest !== undefined) scrolls.delete(oldest)
    }
  }
  function consumeScroll(fullPath: string): number | undefined {
    const value = scrolls.get(fullPath)
    scrolls.delete(fullPath)
    return value
  }
  return { recordScroll, consumeScroll }
}
