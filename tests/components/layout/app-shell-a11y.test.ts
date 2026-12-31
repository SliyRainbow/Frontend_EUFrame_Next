import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { describe, expect, it, beforeEach } from 'vitest'
import { resetNuxtAppMock, useI18n } from '#imports'
import AppShell from '../../../app/components/layout/AppShell.vue'
import AppSidebar from '../../../app/components/layout/AppSidebar.vue'
import SideSheet from '../../../app/components/ui/SideSheet.vue'
import { useThemeEditor } from '../../../app/composables/theme/useThemeEditor'
import { useAuthDialog } from '../../../app/composables/auth/useAuthDialog'

const global = {
  stubs: {
    ClientOnly: true,
    NuxtLink: {
      props: ['to'],
      template: '<a :href="to"><slot /></a>'
    },
    UIcon: {
      props: ['name'],
      template: '<span :name="name" />'
    }
  }
}

describe('AppShell, AppTopbar, AppSidebar, and SideSheet accessibility', () => {
  beforeEach(() => {
    resetNuxtAppMock()
  })

  it('renders a visually hidden skip link first in AppShell and moves focus to #main-content', async () => {
    const wrapper = mount(AppShell, {
      attachTo: document.body,
      slots: {
        default: '<div data-testid="page-slot">Main content</div>'
      },
      global
    })

    try {
      const shell = wrapper.get('[data-testid="app-shell"]')
      const skipLink = wrapper.get('[data-testid="skip-to-main"]')
      const main = wrapper.get('[data-testid="app-content"]')

      expect(shell.element.firstElementChild).toBe(skipLink.element)
      expect(skipLink.element.tagName).toBe('A')
      expect(skipLink.attributes('href')).toBe('#main-content')
      expect(skipLink.classes()).toEqual(expect.arrayContaining(['sr-only', 'focus:not-sr-only']))
      expect(main.attributes('id')).toBe('main-content')
      expect(main.attributes('tabindex')).toBe('-1')

      await skipLink.trigger('click')
      expect(document.activeElement).toBe(main.element)
    } finally {
      wrapper.unmount()
    }
  })

  it('marks the closed mobile drawer inert and exposes expanded dialog semantics, Escape dismissal, and trigger focus restoration when opened', async () => {
    const wrapper = mount(AppShell, {
      attachTo: document.body,
      global
    })

    try {
      const trigger = wrapper.get('[data-testid="topbar-mobile-menu"]')
      const drawer = wrapper.get('[data-testid="mobile-sidebar-drawer"]')

      // Closed state: inert, no dialog role, trigger collapsed and pointing at drawer ID.
      expect(drawer.attributes('id')).toBe('mobile-sidebar-drawer')
      expect(drawer.attributes('inert')).toBeDefined()
      expect(drawer.attributes('role')).toBeUndefined()
      expect(drawer.attributes('aria-modal')).toBeUndefined()
      expect(drawer.attributes('aria-label')).toBeUndefined()
      expect(drawer.attributes('tabindex')).toBe('-1')
      expect(trigger.attributes('aria-expanded')).toBe('false')
      expect(trigger.attributes('aria-controls')).toBe('mobile-sidebar-drawer')

      // Make custom element focusable in jsdom for activeElement tracking.
      const triggerEl = trigger.element as HTMLElement
      triggerEl.tabIndex = 0
      triggerEl.focus()
      expect(document.activeElement).toBe(triggerEl)

      await trigger.trigger('click')
      await nextTick()
      await nextTick()

      // Open state: active dialog, not inert, focus moved inside drawer.
      expect(drawer.attributes('data-open')).toBe('true')
      expect(drawer.attributes('inert')).toBeUndefined()
      expect(drawer.attributes('role')).toBe('dialog')
      expect(drawer.attributes('aria-modal')).toBe('true')
      expect(drawer.attributes('aria-label')).toBe('导航菜单')
      expect(trigger.attributes('aria-expanded')).toBe('true')
      expect(drawer.element.contains(document.activeElement)).toBe(true)

      // Escape dismisses drawer and restores focus to topbar-mobile-menu.
      drawer.element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      await nextTick()
      await nextTick()

      expect(drawer.attributes('data-open')).toBe('false')
      expect(drawer.attributes('inert')).toBeDefined()
      expect(trigger.attributes('aria-expanded')).toBe('false')
      expect(document.activeElement).toBe(triggerEl)
    } finally {
      wrapper.unmount()
    }
  })

  it('does not steal focus back to topbar-mobile-menu when closing the mobile drawer to open ThemeEditorPanel or AuthDialog', async () => {
    const wrapper = mount(AppShell, {
      attachTo: document.body,
      global
    })

    try {
      const trigger = wrapper.get('[data-testid="topbar-mobile-menu"]')
      const triggerEl = trigger.element as HTMLElement
      triggerEl.tabIndex = 0

      // Scenario 1: ThemeEditorPanel opens while mobile drawer is open.
      const themeEditor = useThemeEditor()
      triggerEl.focus()
      await trigger.trigger('click')
      await nextTick()
      await nextTick()
      expect(wrapper.get('[data-testid="mobile-sidebar-drawer"]').attributes('data-open')).toBe('true')

      themeEditor.open.value = true
      await nextTick()
      await nextTick()

      expect(wrapper.get('[data-testid="mobile-sidebar-drawer"]').attributes('data-open')).toBe('false')
      expect(document.activeElement).not.toBe(triggerEl)
      themeEditor.open.value = false
      await nextTick()

      // Scenario 2: AuthDialog opens while mobile drawer is open.
      const { openAuthDialog, closeAuthDialog } = useAuthDialog()
      triggerEl.focus()
      await trigger.trigger('click')
      await nextTick()
      await nextTick()
      expect(wrapper.get('[data-testid="mobile-sidebar-drawer"]').attributes('data-open')).toBe('true')

      openAuthDialog('login')
      await nextTick()
      await nextTick()

      expect(wrapper.get('[data-testid="mobile-sidebar-drawer"]').attributes('data-open')).toBe('false')
      expect(document.activeElement).not.toBe(triggerEl)
      closeAuthDialog()
    } finally {
      wrapper.unmount()
    }
  })

  it('adds a localized distinguishing aria-label to the sidebar navigation landmark', async () => {
    const i18n = useI18n()
    const wrapper = mount(AppSidebar, {
      props: { collapsed: false },
      global
    })

    expect(wrapper.get('nav').attributes('aria-label')).toBe('主导航')

    await i18n.setLocale('en-US')
    await nextTick()
    expect(wrapper.get('nav').attributes('aria-label')).toBe('Primary navigation')
    wrapper.unmount()
  })

  it('preserves SideSheet initial focus, Escape dismissal, and trigger focus restoration via the shared composable', async () => {
    const Host = defineComponent({
      setup() {
        const open = ref(false)
        return () => h('div', [
          h('button', { id: 'sheet-opener', onClick: () => { open.value = true } }, 'Open Sheet'),
          h(SideSheet, {
            'open': open.value,
            'title': '主题设置',
            'data-testid': 'test-sheet',
            'onClose': () => { open.value = false }
          }, {
            default: () => h('button', { id: 'sheet-action' }, 'Apply')
          })
        ])
      }
    })

    const wrapper = mount(Host, { attachTo: document.body, global })
    try {
      const opener = document.getElementById('sheet-opener') as HTMLButtonElement
      opener.focus()
      await wrapper.get('#sheet-opener').trigger('click')
      await nextTick()
      await nextTick()

      const sheet = document.querySelector<HTMLElement>('[data-testid="test-sheet"]')
      expect(sheet).not.toBeNull()
      expect(sheet?.getAttribute('role')).toBe('dialog')
      expect(sheet?.getAttribute('aria-modal')).toBe('true')
      expect(document.activeElement).toBe(sheet)

      sheet!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      await nextTick()
      await nextTick()

      expect(document.querySelector('[data-testid="test-sheet"]')).toBeNull()
      expect(document.activeElement).toBe(opener)
    } finally {
      wrapper.unmount()
    }
  })
})
