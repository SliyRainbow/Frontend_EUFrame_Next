import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { nextTick } from 'vue'
import { resetNuxtImportMocks, setMockRoute, useColorMode, useI18n, useRouter, useState } from '#imports'
import AppSidebar from '../../../app/components/layout/AppSidebar.vue'
import { ADMIN_REPORTS_BADGE_KEY, adminNavigationGroups } from '../../../app/config/admin-navigation'
import { creatorNavigationGroups } from '../../../app/config/creator-navigation'
import UserMenu from '../../../app/components/layout/UserMenu.vue'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'

const emojiPattern = /\p{Extended_Pictographic}/u
const global = {
  stubs: {
    NuxtLink: {
      props: ['to'],
      template: '<a :href="to"><slot /></a>'
    },
    UIcon: {
      props: ['name'],
      template: '<span data-testid="sidebar-icon" :name="name" />'
    }
  }
}

describe('AppSidebar', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('renders brand navigation groups and normalized icons', () => {
    const wrapper = mount(AppSidebar, {
      props: {
        collapsed: false
      },
      global
    })

    expect(wrapper.text()).toContain('EUFrame')
    expect(wrapper.get('[data-testid="app-sidebar"]').classes()).toContain('overflow-hidden')
    expect(wrapper.get('[data-testid="app-sidebar"]').classes()).toContain('lg:overflow-visible')
    expect(wrapper.get('[data-testid="sidebar-brand"]').classes()).toEqual(expect.arrayContaining(['h-16', 'px-4']))
    expect(wrapper.get('[data-testid="sidebar-logo"]').classes()).toContain('size-9')
    expect(wrapper.get('[data-testid="sidebar-brand-name"]').classes()).toEqual(expect.arrayContaining(['min-w-0', 'flex-1', 'text-lg']))
    expect(wrapper.text()).toContain('探索')
    expect(wrapper.text()).toContain('首页')
    expect(wrapper.text()).toContain('视频')
    expect(wrapper.text()).toContain('社区讨论')
    expect(wrapper.get('[data-nav-key="home"]').classes()).toEqual(expect.arrayContaining(['h-11', 'gap-3', 'px-3', 'text-[0.9375rem]']))
    expect(wrapper.get('[data-nav-key="home"] [data-testid="sidebar-icon"]').classes()).toContain('size-5')
    expect(wrapper.get('[data-testid="user-menu-trigger"]').element.tagName).toBe('BUTTON')
    expect(wrapper.get('[data-testid="user-menu-trigger"]').classes()).toEqual(expect.arrayContaining(['user-menu-trigger', 'w-full']))
    expect(wrapper.get('[data-testid="user-menu-avatar"]').classes()).toContain('size-9')
    expect(wrapper.findAll('[data-testid="sidebar-icon"]').length).toBeGreaterThan(0)

    for (const icon of wrapper.findAll('[data-testid="sidebar-icon"]')) {
      expect(icon.attributes('name')).toMatch(/^i-lucide-/)
      expect(icon.attributes('name')).not.toMatch(emojiPattern)
    }
  })

  it('renders branding from normalized public settings', () => {
    useState<unknown>('site-settings').value = {
      site: { siteName: 'Configured Brand', logoUrl: '/configured-logo.png' }
    }
    const wrapper = mount(AppSidebar, {
      props: { collapsed: false },
      global
    })

    expect(wrapper.get('[data-testid="sidebar-brand-name"]').text()).toBe('Configured Brand')
    expect(wrapper.get('[data-testid="sidebar-logo"] img').attributes('src')).toBe('/configured-logo.png')
  })

  it('uses linear icons for inactive entries and filled icons for the active route', () => {
    setMockRoute({ path: '/video' })
    const wrapper = mount(AppSidebar, {
      props: { collapsed: false },
      global
    })

    const homeIcon = wrapper.get('[data-nav-key="home"] [data-testid="sidebar-icon"]')
    const videoIcon = wrapper.get('[data-nav-key="video"] [data-testid="sidebar-icon"]')

    expect(homeIcon.attributes('data-icon-variant')).toBe('linear')
    expect(homeIcon.attributes('name')).toBe('i-lucide-house-outline')
    expect(videoIcon.attributes('data-icon-variant')).toBe('filled')
    expect(videoIcon.attributes('name')).toBe('i-lucide-video-filled')
  })

  it('hides labels and keeps accessible names when collapsed', () => {
    const wrapper = mount(AppSidebar, {
      props: {
        collapsed: true
      },
      global
    })

    expect(wrapper.get('[data-testid="app-sidebar"]').attributes('data-collapsed')).toBe('true')
    expect(wrapper.get('[data-testid="app-sidebar"]').classes()).toEqual(expect.arrayContaining(['relative', 'z-50', 'overflow-hidden', 'lg:overflow-visible']))
    expect(wrapper.get('[data-testid="sidebar-brand"]').classes()).toEqual(expect.arrayContaining(['justify-center', 'gap-1', 'px-2']))
    expect(wrapper.get('[data-testid="sidebar-logo"]').attributes('style')).toContain('display: none')
    expect(wrapper.get('[data-testid="sidebar-toggle"]').element.tagName).toBe('MD-ICON-BUTTON')
    expect(wrapper.get('[data-testid="sidebar-toggle"]').classes()).toEqual(['ml-0'])
    expect(wrapper.find('[data-testid="sidebar-brand-name"]').exists()).toBe(false)
    expect(wrapper.get('[data-nav-key="home"]').attributes('aria-label')).toBe('首页')
    expect(wrapper.get('[data-nav-key="home"]').classes()).toEqual(expect.arrayContaining(['justify-center', 'px-0']))
    expect(wrapper.get('[data-testid="user-menu-trigger"]').attributes('data-collapsed')).toBe('true')
  })

  it('emits toggleCollapse from the collapse button', async () => {
    const wrapper = mount(AppSidebar, {
      props: {
        collapsed: false
      },
      global
    })

    await wrapper.get('[data-testid="sidebar-toggle"]').trigger('click')

    expect(wrapper.emitted('toggleCollapse')).toHaveLength(1)
  })

  it('changes visible navigation language from the user menu', async () => {
    const wrapper = mount(AppSidebar, {
      props: {
        collapsed: false
      },
      global
    })

    expect(wrapper.text()).toContain('首页')

    await wrapper.get('[data-testid="user-menu-trigger"]').trigger('click')
    expect(wrapper.get('[data-testid="user-menu-panel"]').classes()).toEqual(expect.arrayContaining(['left-3', 'right-3', 'rounded-[var(--md-sys-shape-large)]']))
    expect(wrapper.get('[data-testid="locale-en-US"]').element.tagName).toBe('BUTTON')
    await wrapper.get('[data-testid="locale-en-US"]').trigger('click')
    await nextTick()

    expect(wrapper.text()).toContain('Home')
  })

  it('changes color mode preference from the user menu', async () => {
    const wrapper = mount(AppSidebar, {
      props: {
        collapsed: false
      },
      global
    })
    const colorMode = useColorMode()

    colorMode.preference = 'light'

    await wrapper.get('[data-testid="user-menu-trigger"]').trigger('click')
    await wrapper.get('[data-testid="theme-dark"]').trigger('click')

    expect(colorMode.preference).toBe('dark')
  })

  it('rotates from dark to system when the theme entry is clicked', async () => {
    const wrapper = mount(AppSidebar, {
      props: {
        collapsed: false
      },
      global
    })
    const colorMode = useColorMode()

    colorMode.preference = 'dark'
    await nextTick()

    await wrapper.get('[data-testid="user-menu-trigger"]').trigger('click')
    await wrapper.get('[data-testid="theme-system"]').trigger('click')

    expect(colorMode.preference).toBe('system')
  })

  it('rotates from system back to light when the theme entry is clicked', async () => {
    const wrapper = mount(AppSidebar, {
      props: {
        collapsed: false
      },
      global
    })
    const colorMode = useColorMode()

    colorMode.preference = 'system'
    await nextTick()

    await wrapper.get('[data-testid="user-menu-trigger"]').trigger('click')
    await wrapper.get('[data-testid="theme-light"]').trigger('click')

    expect(colorMode.preference).toBe('light')
  })

  it('highlights only the creator child matching the active query and emits drawer close', async () => {
    setMockRoute({ path: '/creator/new', query: { type: 'VIDEO' } })
    const wrapper = mount(AppSidebar, {
      props: { collapsed: false, groups: creatorNavigationGroups },
      global
    })

    expect(wrapper.get('[data-nav-key="creator-new-video"]').attributes('data-active')).toBe('true')
    expect(wrapper.get('[data-nav-key="creator-new-music"]').attributes('data-active')).toBe('false')
    expect(wrapper.get('[data-nav-key="creator-new-video"]').classes()).toContain('font-semibold')
    expect(wrapper.get('[data-nav-key="creator-new-music"]').classes()).not.toContain('font-semibold')

    await wrapper.get('[data-nav-key="creator-new-music"]').trigger('click')
    expect(wrapper.emitted('navigate')).toHaveLength(1)
  })

  it('styles query-aware children from their explicit active state', () => {
    const css = readFileSync(resolve(process.cwd(), 'app/assets/css/main.css'), 'utf8')

    expect(css).toContain('nav a.router-link-active:not([data-active])')
    expect(css).toContain('nav a[data-active="true"]')
    expect(css).not.toMatch(/nav a\.router-link-active\s*\{/)
  })

  it('renders the approved admin groups as direct links', () => {
    const wrapper = mount(AppSidebar, {
      props: { collapsed: false, groups: adminNavigationGroups },
      global
    })

    expect(wrapper.get('[data-nav-key="admin-setting-site-basics"]').element.tagName).toBe('A')
    expect(wrapper.get('[data-nav-key="admin-setting-site-basics"]').attributes('href')).toBe('/admin/system/site-basics')
    expect(wrapper.get('[data-nav-key="admin-setting-announcement"]').attributes('href')).toBe('/admin/system/announcement')
    expect(wrapper.get('[data-nav-key="admin-setting-third-party-login"]').attributes('href')).toBe('/admin/system/third-party-login')
    expect(wrapper.get('[data-nav-key="admin-setting-maintenance"]').attributes('href')).toBe('/admin/system/maintenance')
    expect(wrapper.find('[data-nav-submenu]').exists()).toBe(false)
  })

  it('shows a pending-count badge on nav items that declare a badge key', () => {
    const wrapper = mount(AppSidebar, {
      props: {
        collapsed: false,
        groups: adminNavigationGroups,
        badges: { [ADMIN_REPORTS_BADGE_KEY]: 7 }
      },
      global
    })

    const badge = wrapper.get('[data-nav-badge="admin-reports"]')
    expect(badge.text()).toBe('7')
    // 没配 badgeKey 的项不应该凭空长出角标
    expect(wrapper.find('[data-nav-badge="admin-users"]').exists()).toBe(false)
  })

  it('caps the badge at 99+ and hides it at zero', () => {
    const many = mount(AppSidebar, {
      props: { collapsed: false, groups: adminNavigationGroups, badges: { [ADMIN_REPORTS_BADGE_KEY]: 128 } },
      global
    })
    expect(many.get('[data-nav-badge="admin-reports"]').text()).toBe('99+')

    const none = mount(AppSidebar, {
      props: { collapsed: false, groups: adminNavigationGroups, badges: { [ADMIN_REPORTS_BADGE_KEY]: 0 } },
      global
    })
    expect(none.find('[data-nav-badge="admin-reports"]').exists()).toBe(false)

    const missing = mount(AppSidebar, {
      props: { collapsed: false, groups: adminNavigationGroups },
      global
    })
    expect(missing.find('[data-nav-badge="admin-reports"]').exists()).toBe(false)
  })

  it('degrades the badge to a dot when the sidebar is collapsed', () => {
    const wrapper = mount(AppSidebar, {
      props: { collapsed: true, groups: adminNavigationGroups, badges: { [ADMIN_REPORTS_BADGE_KEY]: 7 } },
      global
    })

    const badge = wrapper.get('[data-nav-badge="admin-reports"]')
    // 折叠态放不下数字，只剩红点；数量仍要留在无障碍标签里
    expect(badge.text()).toBe('')
    expect(badge.classes()).toContain('rounded-full')
    expect(badge.attributes('aria-label')).toContain('7')
  })
})

describe('UserMenu', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useAuthSession().logout()
  })

  it('keeps creator access out of the signed-in account menu', async () => {
    const session = useAuthSession() as unknown as {
      authToken: { value: string | null }
      currentUser: { value: unknown }
    }
    session.authToken.value = 'test-token'
    session.currentUser.value = {
      id: '1',
      nickname: 'Creator',
      username: 'creator',
      email: 'creator@example.com',
      role: 'USER'
    }

    const wrapper = mount(UserMenu, {
      props: { collapsed: false, locale: 'zh-CN', theme: 'light' },
      global
    })

    await wrapper.get('[data-testid="user-menu-trigger"]').trigger('click')

    expect(wrapper.find('[data-testid="user-menu-account"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="user-menu-creator"]').exists()).toBe(false)
  })

  it('positions the panel for expanded and collapsed layouts', async () => {
    const wrapper = mount(UserMenu, {
      props: {
        collapsed: false,
        locale: 'zh-CN',
        theme: 'light'
      },
      global
    })

    const trigger = wrapper.get('[data-testid="user-menu-trigger"]')
    const arrow = trigger.get('[name="i-lucide-chevron-down"]')

    expect(arrow.classes()).not.toContain('rotate-180')
    await trigger.trigger('click')
    expect(arrow.classes()).toContain('rotate-180')
    expect(wrapper.get('[data-testid="user-menu-panel"]').classes()).toEqual(expect.arrayContaining(['bottom-[calc(100%+0.5rem)]', 'left-3', 'right-3', 'z-[70]']))
    expect(wrapper.get('[data-testid="user-menu-panel"]').classes()).not.toContain('left-full')
    expect(wrapper.get('[data-testid="user-menu-panel"]').classes()).not.toContain('w-60')

    await trigger.trigger('click')
    expect(arrow.classes()).not.toContain('rotate-180')
    await wrapper.setProps({ collapsed: true })
    await trigger.trigger('click')

    expect(wrapper.get('[data-testid="user-menu-panel"]').classes()).toEqual(expect.arrayContaining(['left-full', 'ml-2', 'w-60', 'z-[70]']))
  })

  it('exposes panel state and closes on Escape while restoring trigger focus', async () => {
    const wrapper = mount(UserMenu, {
      attachTo: document.body,
      props: {
        collapsed: false,
        locale: 'zh-CN',
        theme: 'light'
      },
      global
    })
    const trigger = wrapper.get('[data-testid="user-menu-trigger"]')

    expect(trigger.attributes('aria-expanded')).toBe('false')
    await trigger.trigger('click')

    const panel = wrapper.get('[data-testid="user-menu-panel"]')
    expect(trigger.attributes('aria-expanded')).toBe('true')
    expect(trigger.attributes('aria-controls')).toBe(panel.attributes('id'))

    panel.element.querySelector('button')?.focus()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()

    expect(wrapper.find('[data-testid="user-menu-panel"]').exists()).toBe(false)
    expect(trigger.attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(trigger.element)
    wrapper.unmount()
  })

  it('keeps inside interactions open and closes on outside pointerdown', async () => {
    const wrapper = mount(UserMenu, {
      attachTo: document.body,
      props: {
        collapsed: false,
        locale: 'zh-CN',
        theme: 'light'
      },
      global
    })

    await wrapper.get('[data-testid="user-menu-trigger"]').trigger('click')
    wrapper.get('[data-testid="user-menu-panel"]').element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await nextTick()
    expect(wrapper.find('[data-testid="user-menu-panel"]').exists()).toBe(true)

    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await nextTick()
    expect(wrapper.find('[data-testid="user-menu-panel"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('closes safely when collapsed changes', async () => {
    const wrapper = mount(UserMenu, {
      props: {
        collapsed: false,
        locale: 'zh-CN',
        theme: 'light'
      },
      global
    })

    await wrapper.get('[data-testid="user-menu-trigger"]').trigger('click')
    await wrapper.setProps({ collapsed: true })

    expect(wrapper.find('[data-testid="user-menu-panel"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="user-menu-trigger"]').attributes('aria-expanded')).toBe('false')
  })

  it('opens account menu and emits locale and theme changes', async () => {
    const wrapper = mount(UserMenu, {
      props: {
        collapsed: false,
        locale: 'zh-CN',
        theme: 'light'
      },
      global
    })

    expect(wrapper.find('[data-testid="user-menu-panel"]').exists()).toBe(false)

    await wrapper.get('[data-testid="user-menu-trigger"]').trigger('click')

    // 紧凑分段控件版（无 "语言"/"主题" 文字 label）：直接验证语言 / 主题分段控件按钮存在
    expect(wrapper.find('[data-testid="locale-zh-CN"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="locale-en-US"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="theme-light"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="theme-dark"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="theme-system"]').exists()).toBe(true)

    await wrapper.get('[data-testid="locale-en-US"]').trigger('click')
    await wrapper.get('[data-testid="theme-dark"]').trigger('click')

    expect(wrapper.emitted('changeLocale')?.[0]).toEqual(['en-US'])
    expect(wrapper.emitted('changeTheme')?.[0]).toEqual(['dark'])
  })

  it('shows a signed-out account entry and opens the auth dialog from the sidebar user area', async () => {
    const wrapper = mount(UserMenu, {
      props: {
        collapsed: false,
        locale: 'zh-CN',
        theme: 'light'
      },
      global
    })
    const router = useRouter()

    expect(wrapper.get('[data-testid="user-menu-trigger"]').text()).toContain('登录 / 注册')

    await wrapper.get('[data-testid="user-menu-trigger"]').trigger('click')
    expect(wrapper.find('[data-testid="user-menu-register"]').exists()).toBe(false)
    await wrapper.get('[data-testid="user-menu-login"]').trigger('click')

    expect(router.push).toHaveBeenCalledWith({ path: '/auth/login' })
  })

  it('renders the signed-out account entry from i18n messages', async () => {
    const i18n = useI18n()

    await i18n.setLocale('en-US')
    const wrapper = mount(UserMenu, {
      props: {
        collapsed: false,
        locale: 'en-US',
        theme: 'light'
      },
      global
    })

    expect(wrapper.get('[data-testid="user-menu-trigger"]').text()).toContain('Sign in / Register')
    expect(wrapper.get('[data-testid="user-menu-trigger"]').text()).toContain('Sync favorites and creator workspace')

    await wrapper.get('[data-testid="user-menu-trigger"]').trigger('click')

    expect(wrapper.get('[data-testid="user-menu-login"]').text()).toContain('Sign in / Register')
    expect(wrapper.find('[data-testid="user-menu-register"]').exists()).toBe(false)
  })
})
