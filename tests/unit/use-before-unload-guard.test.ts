import { effectScope, nextTick, ref } from 'vue'
import { useBeforeUnloadGuard } from '../../app/composables/ui/useBeforeUnloadGuard'

describe('useBeforeUnloadGuard', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('attaches beforeunload listener only while dirty and calls preventDefault', async () => {
    const addSpy = vi.spyOn(window, 'addEventListener')
    const removeSpy = vi.spyOn(window, 'removeEventListener')
    const dirty = ref(false)
    const scope = effectScope()

    scope.run(() => {
      useBeforeUnloadGuard(dirty)
    })

    expect(addSpy).not.toHaveBeenCalledWith('beforeunload', expect.any(Function))
    const cleanEvent = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(cleanEvent)
    expect(cleanEvent.defaultPrevented).toBe(false)

    dirty.value = true
    await nextTick()
    expect(addSpy).toHaveBeenCalledTimes(1)
    expect(addSpy).toHaveBeenCalledWith('beforeunload', expect.any(Function))

    const dirtyEvent = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(dirtyEvent)
    expect(dirtyEvent.defaultPrevented).toBe(true)

    dirty.value = false
    await nextTick()
    expect(removeSpy).toHaveBeenCalledTimes(1)
    expect(removeSpy).toHaveBeenCalledWith('beforeunload', expect.any(Function))

    const afterCleanEvent = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(afterCleanEvent)
    expect(afterCleanEvent.defaultPrevented).toBe(false)

    scope.stop()
  })

  it('supports getter inputs and avoids duplicate listener registrations', async () => {
    const addSpy = vi.spyOn(window, 'addEventListener')
    const count = ref(1)
    const scope = effectScope()

    scope.run(() => {
      useBeforeUnloadGuard(() => count.value > 0)
    })

    expect(addSpy).toHaveBeenCalledTimes(1)

    count.value = 2
    await nextTick()
    expect(addSpy).toHaveBeenCalledTimes(1)

    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)

    scope.stop()
  })

  it('removes the listener when the effect scope is disposed', () => {
    const removeSpy = vi.spyOn(window, 'removeEventListener')
    const dirty = ref(true)
    const scope = effectScope()

    scope.run(() => {
      useBeforeUnloadGuard(dirty)
    })

    const beforeStop = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(beforeStop)
    expect(beforeStop.defaultPrevented).toBe(true)

    scope.stop()
    expect(removeSpy).toHaveBeenCalledWith('beforeunload', expect.any(Function))

    const afterStop = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(afterStop)
    expect(afterStop.defaultPrevented).toBe(false)
  })

  it('is safe during SSR when window is undefined', async () => {
    vi.stubGlobal('window', undefined)
    const dirty = ref(true)
    const scope = effectScope()

    expect(() => {
      scope.run(() => {
        useBeforeUnloadGuard(dirty)
      })
    }).not.toThrow()

    dirty.value = false
    await nextTick()

    expect(() => scope.stop()).not.toThrow()
  })
})
