import { effectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDebouncedTimer } from '../../app/composables/ui/useDebouncedTimer'

describe('useDebouncedTimer', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('invokes the scheduled callback only after the configured delay', () => {
    const scope = effectScope()
    const timer = scope.run(() => useDebouncedTimer(300))!
    const callback = vi.fn()

    timer.schedule(callback)
    vi.advanceTimersByTime(299)
    expect(callback).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(callback).toHaveBeenCalledTimes(1)

    scope.stop()
  })

  it('clears the previous timeout and resets the delay on rapid schedule calls', () => {
    const scope = effectScope()
    const timer = scope.run(() => useDebouncedTimer(300))!
    const first = vi.fn()
    const second = vi.fn()

    timer.schedule(first)
    vi.advanceTimersByTime(200)
    timer.schedule(second)

    vi.advanceTimersByTime(299)
    expect(first).not.toHaveBeenCalled()
    expect(second).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)

    scope.stop()
  })

  it('cancels a pending callback and treats cancelling with no active timer as a no-op', () => {
    const scope = effectScope()
    const timer = scope.run(() => useDebouncedTimer(300))!
    const callback = vi.fn()

    expect(() => timer.cancel()).not.toThrow()

    timer.schedule(callback)
    vi.advanceTimersByTime(150)
    timer.cancel()
    expect(vi.getTimerCount()).toBe(0)

    vi.advanceTimersByTime(500)
    expect(callback).not.toHaveBeenCalled()

    // Safe to call cancel again after already cancelled
    expect(() => timer.cancel()).not.toThrow()

    scope.stop()
  })

  it('automatically cancels a pending timer when the effect scope disposes', () => {
    const scope = effectScope()
    const timer = scope.run(() => useDebouncedTimer(300))!
    const callback = vi.fn()

    timer.schedule(callback)
    expect(vi.getTimerCount()).toBe(1)

    scope.stop()
    expect(vi.getTimerCount()).toBe(0)

    vi.advanceTimersByTime(500)
    expect(callback).not.toHaveBeenCalled()
  })

  it('preserves a follow-up timer scheduled from within a callback', () => {
    const scope = effectScope()
    const timer = scope.run(() => useDebouncedTimer(200))!
    const second = vi.fn()

    timer.schedule(() => {
      timer.schedule(second)
    })

    vi.advanceTimersByTime(200)
    expect(second).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(1)

    timer.cancel()
    expect(vi.getTimerCount()).toBe(0)

    vi.advanceTimersByTime(300)
    expect(second).not.toHaveBeenCalled()

    scope.stop()
  })

  it('works safely outside an active effect scope', () => {
    const timer = useDebouncedTimer(100)
    const callback = vi.fn()

    timer.schedule(callback)
    vi.advanceTimersByTime(100)
    expect(callback).toHaveBeenCalledTimes(1)
  })
})
