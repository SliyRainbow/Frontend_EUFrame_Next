import { getCurrentScope, onScopeDispose } from 'vue'

export interface DebouncedTimer {
  schedule(callback: () => void): void
  cancel(): void
}

/** Schedules a single debounced callback and cancels any pending timer when the Vue scope disposes. */
export function useDebouncedTimer(delayMs: number): DebouncedTimer {
  let timer: ReturnType<typeof setTimeout> | null = null

  function cancel() {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  function schedule(callback: () => void) {
    cancel()
    timer = setTimeout(() => {
      timer = null
      callback()
    }, delayMs)
  }

  if (getCurrentScope()) onScopeDispose(cancel)

  return { schedule, cancel }
}
