import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { vi } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import AppTopbar from '../../../app/components/layout/AppTopbar.vue'

const global = {
  stubs: {
    UIcon: {
      props: ['name'],
      template: '<span :name="name" />'
    }
  }
}

describe('AppTopbar lazy TopbarSearch loading', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    resetNuxtImportMocks()
  })

  it('latches early mobile search clicks until async TopbarSearch resolves and mounts', async () => {
    const wrapper = mount(AppTopbar, { global, attachTo: document.body })

    try {
      // Before the async chunk settles, TopbarSearch has not mounted yet.
      expect(wrapper.find('[data-testid="topbar-search"]').exists()).toBe(false)
      expect(document.querySelector('[data-testid="topbar-search-mobile-panel"]')).toBeNull()

      // Tap mobile search early — AppTopbar must latch the request rather than dropping it.
      await wrapper.get('[data-testid="topbar-mobile-search"]').trigger('click')

      // Once TopbarSearch finishes resolving, the pendingSearchOpen watcher opens the overlay.
      await vi.dynamicImportSettled()
      await flushPromises()

      expect(wrapper.find('[data-testid="topbar-search"]').exists()).toBe(true)
      const panel = document.querySelector('[data-testid="topbar-search-mobile-panel"]')
      expect(panel).not.toBeNull()
      expect(panel?.getAttribute('role')).toBe('dialog')

      // Close and re-open to verify direct invocation once searchRef is populated.
      const close = panel?.querySelector('[data-testid="topbar-search-mobile-close"]') as HTMLElement | null
      expect(close).not.toBeNull()
      close?.click()
      await flushPromises()
      expect(document.querySelector('[data-testid="topbar-search-mobile-panel"]')).toBeNull()

      await wrapper.get('[data-testid="topbar-mobile-search"]').trigger('click')
      await flushPromises()
      expect(document.querySelector('[data-testid="topbar-search-mobile-panel"]')).not.toBeNull()
    } finally {
      wrapper.unmount()
    }
  })
})
