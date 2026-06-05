import { mount } from '@vue/test-utils'
import AppShell from '../../../app/components/layout/AppShell.vue'

const global = {
  stubs: {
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

describe('AppShell', () => {
  it('renders sidebar topbar content region and footer', () => {
    const wrapper = mount(AppShell, {
      slots: {
        default: '<div data-testid="page-slot">Page content</div>'
      },
      global
    })

    expect(wrapper.find('[data-testid="app-shell"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="app-sidebar"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="app-topbar"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="app-content"]').text()).toContain('Page content')
    expect(wrapper.find('[data-testid="app-footer"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="auth-dialog-host"]').exists()).toBe(true)
  })

  it('changes shell columns when sidebar emits toggle', async () => {
    const wrapper = mount(AppShell, {
      global
    })

    expect(wrapper.get('[data-testid="app-shell"]').attributes('data-sidebar-collapsed')).toBe('false')
    expect(wrapper.get('[data-testid="app-shell"]').classes()).toContain('lg:grid-cols-[16.5rem_minmax(0,1fr)]')
    expect(wrapper.get('[data-testid="app-frame"]').classes()).toContain('grid-rows-[4rem_minmax(0,1fr)_2.75rem]')

    await wrapper.get('[data-testid="sidebar-toggle"]').trigger('click')

    expect(wrapper.get('[data-testid="app-shell"]').attributes('data-sidebar-collapsed')).toBe('true')
    expect(wrapper.get('[data-testid="app-shell"]').classes()).toContain('lg:grid-cols-[5.25rem_minmax(0,1fr)]')
  })

  it('locks shell to viewport height so long content scrolls inside main without pushing the sidebar user menu off-screen', () => {
    const wrapper = mount(AppShell, {
      slots: {
        default: '<div data-testid="page-slot" style="height: 4000px;">tall page</div>'
      },
      global
    })

    const shellClasses = wrapper.get('[data-testid="app-shell"]').classes()
    expect(shellClasses).toContain('h-screen')
    expect(shellClasses).not.toContain('min-h-screen')

    const mainClasses = wrapper.get('[data-testid="app-content"]').classes()
    expect(mainClasses).toContain('overflow-auto')
  })

  it('uses a single-column mobile and tablet shell before the desktop sidebar breakpoint', () => {
    const wrapper = mount(AppShell, { global })
    const shellClasses = wrapper.get('[data-testid="app-shell"]').classes()

    expect(shellClasses).toEqual(expect.arrayContaining(['relative', 'h-screen', 'overflow-hidden', 'lg:grid']))
    expect(shellClasses).not.toContain('grid')
    expect(wrapper.get('[data-testid="desktop-sidebar-region"]').classes()).toEqual(
      expect.arrayContaining(['hidden', 'lg:block', 'relative', 'z-50'])
    )
  })

  it('opens a mobile sidebar drawer from the topbar menu button', async () => {
    const wrapper = mount(AppShell, { global })

    expect(wrapper.get('[data-testid="mobile-sidebar-drawer"]').attributes('data-open')).toBe('false')
    expect(wrapper.get('[data-testid="mobile-sidebar-drawer"]').classes()).toContain('-translate-x-full')
    expect(wrapper.find('[data-testid="mobile-sidebar-backdrop"]').exists()).toBe(false)

    await wrapper.get('[data-testid="topbar-mobile-menu"]').trigger('click')

    expect(wrapper.get('[data-testid="mobile-sidebar-drawer"]').attributes('data-open')).toBe('true')
    expect(wrapper.get('[data-testid="mobile-sidebar-drawer"]').classes()).toContain('translate-x-0')
    expect(wrapper.find('[data-testid="mobile-sidebar-backdrop"]').exists()).toBe(true)
  })
})
