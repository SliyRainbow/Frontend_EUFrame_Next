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
    expect(wrapper.find('[data-testid="auth-dialog-host"]').exists()).toBe(false)
  })

  it('passes creator mode into the shared topbar without changing shell regions', () => {
    const wrapper = mount(AppShell, { props: { mode: 'creator' }, global })

    expect(wrapper.find('[data-testid="creator-return-home"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="creator-new-work"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="checkin-trigger"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="app-sidebar"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="app-footer"]').exists()).toBe(true)
  })

  it('binds sidebar width to the collapsed state and handles rapid toggles', async () => {
    const wrapper = mount(AppShell, {
      global
    })
    const shell = wrapper.get('[data-testid="app-shell"]')

    expect(shell.attributes('data-sidebar-collapsed')).toBe('false')
    expect(shell.classes()).toContain('lg:grid-cols-[var(--sidebar-width)_minmax(0,1fr)]')
    expect(shell.attributes('style')).toContain('--sidebar-width: 16.5rem')
    expect(shell.classes()).not.toContain('lg:transition-[grid-template-columns]')
    expect(shell.classes()).not.toContain('lg:duration-200')
    expect(wrapper.get('[data-testid="app-frame"]').classes()).toEqual(
      expect.arrayContaining(['flex', 'h-screen', 'min-w-0', 'flex-col'])
    )

    await wrapper.get('[data-testid="desktop-sidebar-region"] [data-testid="sidebar-toggle"]').trigger('click')
    expect(shell.attributes('data-sidebar-collapsed')).toBe('true')
    // 宽度变量必须与折叠状态一致：静态 style 会在重渲染时把 GSAP 写入的
    // 折叠宽度覆盖回展开值（文章详情页侧栏异常展开的根因），所以必须走绑定。
    expect(shell.attributes('style')).toContain('--sidebar-width: 5.25rem')

    await wrapper.get('[data-testid="desktop-sidebar-region"] [data-testid="sidebar-toggle"]').trigger('click')
    expect(shell.attributes('style')).toContain('--sidebar-width: 16.5rem')
    await wrapper.get('[data-testid="desktop-sidebar-region"] [data-testid="sidebar-toggle"]').trigger('click')
    expect(shell.attributes('data-sidebar-collapsed')).toBe('true')
    expect(shell.attributes('style')).toContain('--sidebar-width: 5.25rem')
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
    expect(wrapper.get('[data-testid="mobile-sidebar-drawer"]').classes()).toEqual(
      expect.arrayContaining(['transition-transform', 'duration-200', '-translate-x-full'])
    )
    expect(wrapper.find('[data-testid="mobile-sidebar-backdrop"]').exists()).toBe(false)

    await wrapper.get('[data-testid="topbar-mobile-menu"]').trigger('click')

    expect(wrapper.get('[data-testid="mobile-sidebar-drawer"]').attributes('data-open')).toBe('true')
    expect(wrapper.get('[data-testid="mobile-sidebar-drawer"]').classes()).toContain('translate-x-0')
    expect(wrapper.get('[data-testid="mobile-sidebar-backdrop"]').classes()).toEqual(expect.arrayContaining(['bg-slate-950/40', 'dark:bg-black/60']))

    await wrapper.get('[data-testid="mobile-sidebar-drawer"] [data-nav-key="video"]').trigger('click')

    expect(wrapper.get('[data-testid="mobile-sidebar-drawer"]').attributes('data-open')).toBe('false')
    expect(wrapper.find('[data-testid="mobile-sidebar-backdrop"]').exists()).toBe(false)
  })
})
