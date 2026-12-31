import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import {
  DANMAKU_DISPLAY_SAVE_DEBOUNCE_MS,
  DANMAKU_PREFERENCES_STORAGE_KEY,
  useDanmakuPreferences
} from '../../app/composables/content/useDanmakuPreferences'
import { resetNuxtImportMocks } from '../mocks/nuxt-imports'

describe('useDanmakuPreferences', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    window.localStorage.clear()
    resetNuxtImportMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    window.localStorage.clear()
    resetNuxtImportMocks()
  })

  it('updates display state immediately in memory while debouncing localStorage writes', () => {
    const setItemSpy = vi.spyOn(window.localStorage, 'setItem')
    const scope = effectScope()
    const prefs = scope.run(() => useDanmakuPreferences())!

    const initialShield = prefs.preferences.value.shield

    prefs.updateDisplay({ opacity: 0.8 })
    prefs.updateDisplay({ opacity: 0.6 })
    prefs.updateDisplay({ speed: 7, fontSize: 28 })

    expect(prefs.preferences.value.display.opacity).toBe(0.6)
    expect(prefs.preferences.value.display.speed).toBe(7)
    expect(prefs.preferences.value.display.fontSize).toBe(28)
    // Shield reference stays intact so display-only drags do not invalidate shield watchers.
    expect(prefs.preferences.value.shield).toBe(initialShield)
    expect(setItemSpy).not.toHaveBeenCalled()

    vi.advanceTimersByTime(DANMAKU_DISPLAY_SAVE_DEBOUNCE_MS - 1)
    expect(setItemSpy).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(setItemSpy).toHaveBeenCalledTimes(1)
    const saved = JSON.parse(window.localStorage.getItem(DANMAKU_PREFERENCES_STORAGE_KEY) || '{}')
    expect(saved.display).toMatchObject({ opacity: 0.6, speed: 7, fontSize: 28 })

    scope.stop()
  })

  it('flushes pending display writes immediately on flushPreferences and scope disposal', () => {
    const setItemSpy = vi.spyOn(window.localStorage, 'setItem')
    const scope = effectScope()
    const prefs = scope.run(() => useDanmakuPreferences())!

    prefs.updateDisplay({ opacity: 0.45 })
    expect(setItemSpy).not.toHaveBeenCalled()

    prefs.flushPreferences()
    expect(setItemSpy).toHaveBeenCalledTimes(1)
    expect(JSON.parse(window.localStorage.getItem(DANMAKU_PREFERENCES_STORAGE_KEY) || '{}').display?.opacity).toBe(0.45)

    // Timer was cancelled by flush; advancing time does not write again.
    vi.advanceTimersByTime(DANMAKU_DISPLAY_SAVE_DEBOUNCE_MS * 2)
    expect(setItemSpy).toHaveBeenCalledTimes(1)

    // Pending write is flushed when the effect scope is disposed.
    prefs.updateDisplay({ speed: 9 })
    expect(setItemSpy).toHaveBeenCalledTimes(1)
    scope.stop()
    expect(setItemSpy).toHaveBeenCalledTimes(2)
    expect(JSON.parse(window.localStorage.getItem(DANMAKU_PREFERENCES_STORAGE_KEY) || '{}').display?.speed).toBe(9)
  })

  it('persists shield mutations and resetPreferences immediately while cancelling pending display timers', () => {
    const setItemSpy = vi.spyOn(window.localStorage, 'setItem')
    const scope = effectScope()
    const prefs = scope.run(() => useDanmakuPreferences())!

    prefs.updateDisplay({ opacity: 0.5 })
    expect(setItemSpy).not.toHaveBeenCalled()

    const displayBeforeShield = prefs.preferences.value.display
    expect(prefs.addKeyword('剧透')).toEqual({ ok: true })
    expect(prefs.preferences.value.display).toBe(displayBeforeShield)
    expect(setItemSpy).toHaveBeenCalledTimes(1)

    prefs.updateDisplay({ fontSize: 32 })
    expect(setItemSpy).toHaveBeenCalledTimes(1)

    prefs.resetPreferences()
    expect(setItemSpy).toHaveBeenCalledTimes(2)

    // Pending debounced write from before reset must not overwrite defaults later.
    vi.advanceTimersByTime(DANMAKU_DISPLAY_SAVE_DEBOUNCE_MS * 2)
    expect(setItemSpy).toHaveBeenCalledTimes(2)

    const saved = JSON.parse(window.localStorage.getItem(DANMAKU_PREFERENCES_STORAGE_KEY) || '{}')
    expect(saved.display?.fontSize).toBe(22)
    expect(saved.display?.opacity).toBe(1)
    expect(saved.shield?.keywords).toEqual([])

    scope.stop()
  })
})
