import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtAppMock, resetNuxtImportMocks, setMockRoute } from '#imports'
import MascotCompanion from '../../../app/components/mascot/MascotCompanion.vue'

const engineMocks = vi.hoisted(() => ({
  loadCubismCore: vi.fn<() => Promise<never>>(() => Promise.reject(new Error('webgl unavailable'))),
  loadCubismPlayback: vi.fn<() => Promise<never>>(() => Promise.reject(new Error('webgl unavailable'))),
  loadMascotAssets: vi.fn<() => Promise<never>>(() => Promise.reject(new Error('webgl unavailable')))
}))

vi.mock('../../../app/features/mascot/engine/cubismCore', () => ({
  CubismCoreModel: vi.fn(),
  loadCubismCore: engineMocks.loadCubismCore,
  loadCubismPlayback: engineMocks.loadCubismPlayback
}))

vi.mock('../../../app/features/mascot/engine/assets', () => ({
  loadMascotAssets: engineMocks.loadMascotAssets
}))

const MASCOT_PREFS_KEY = 'euframe-mascot-prefs-v3'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    MascotAssistantPopover: { template: '<div data-testid="mascot-assistant-popover-stub" />' }
  }
}

describe('MascotCompanion fallback accessibility', () => {
  const originalRequestIdleCallback = window.requestIdleCallback
  const originalMatchMedia = window.matchMedia

  beforeEach(() => {
    resetNuxtAppMock()
    resetNuxtImportMocks()
    setMockRoute({ path: '/' })
    localStorage.clear()
    localStorage.setItem(MASCOT_PREFS_KEY, JSON.stringify({ collapsed: false }))

    Object.defineProperty(window, 'requestIdleCallback', {
      configurable: true,
      writable: true,
      value: (cb: IdleRequestCallback) => {
        cb({ didTimeout: false, timeRemaining: () => 50 })
        return 1
      }
    })
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn(() => ({
        matches: false,
        media: '',
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn()
      }))
    })
  })

  afterEach(() => {
    localStorage.clear()
    Object.defineProperty(window, 'requestIdleCallback', {
      configurable: true,
      writable: true,
      value: originalRequestIdleCallback
    })
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia
    })
    vi.restoreAllMocks()
  })

  it('renders a native mascot-character-hit button in expanded fallback mode without a click handler on the fallback img', async () => {
    const wrapper = mount(MascotCompanion, { global })
    await flushPromises()
    await flushPromises()

    const fallbackImg = wrapper.get('img.mascot-dock__fallback')
    const hitBtn = wrapper.get('[data-testid="mascot-character-hit"]')

    expect(hitBtn.element.tagName).toBe('BUTTON')
    expect(hitBtn.attributes('type')).toBe('button')
    expect(hitBtn.attributes('aria-label')).toBeTruthy()
    expect(hitBtn.classes()).toContain('mascot-dock__hit--fallback')
    expect(wrapper.find('[data-testid="mascot-sign-hit"]').exists()).toBe(false)

    // Clicking the fallback <img> directly does not trigger handleCharacterTap
    expect(wrapper.find('[data-testid="mascot-speech-bubble"]').exists()).toBe(false)
    await fallbackImg.trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="mascot-speech-bubble"]').exists()).toBe(false)

    // Activating the native mascot-character-hit button triggers handleCharacterTap and shows the speech bubble
    await hitBtn.trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="mascot-speech-bubble"]').exists()).toBe(true)

    wrapper.unmount()
  })
})
