/**
 * 主题落到页面外壳上：前台侧栏按主题排入口、加快捷入口（名字原样显示）、按主题决定进站时收不收起；
 * 前台顶栏按主题藏按钮，后台顶栏不跟主题走；用户菜单里能直接打开主题编辑器。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import { resetNuxtImportMocks, useState } from '#imports'
import AppShell from '../../../app/components/layout/AppShell.vue'
import AppSidebar from '../../../app/components/layout/AppSidebar.vue'
import AppTopbar from '../../../app/components/layout/AppTopbar.vue'
import UserMenu from '../../../app/components/layout/UserMenu.vue'
import DefaultLayout from '../../../app/layouts/default.vue'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'
import { useThemeEditor } from '../../../app/composables/theme/useThemeEditor'
import { normalizeThemeSettings } from '../../../app/features/theme/model/theme-settings'
import type { NavigationGroup } from '../../../app/types/layout'

const api = vi.hoisted(() => ({ fetchMyTheme: vi.fn(), saveMyTheme: vi.fn(), resetMyTheme: vi.fn() }))
vi.mock('../../../app/features/theme/api/theme', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../app/features/theme/api/theme')>()),
  ...api
}))

vi.mock('../../../app/composables/content/useContentTaxonomyNav', () => ({
  useContentTaxonomyNav: () => ({ childrenByNavKey: ref({}) })
}))

const global = {
  stubs: {
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' }
  }
}

/** 把主题放进当前用户的资料（资料接口带下来的「正在用的主题」）。 */
function useTheme(raw: Record<string, unknown> | null) {
  useState('current-user-profile').value = raw ? { id: '7', theme: normalizeThemeSettings(raw) } : null
}

describe('theme on the page shell', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useTheme(null)
    useState('theme-draft').value = null
    useState('theme-editor-open').value = false
    useState('theme-editor-busy').value = false
    api.fetchMyTheme.mockReset()
  })

  afterEach(() => {
    useTheme(null)
  })

  it('hides the public top bar buttons the theme hides, never the admin ones', () => {
    useTheme({ topbar: { hidden: ['upload', 'notifications', 'check-in'] } })

    const publicBar = mount(AppTopbar, { global })
    expect(publicBar.find('[data-testid="upload-button"]').exists()).toBe(false)
    expect(publicBar.find('[data-testid="notification-button"]').exists()).toBe(false)
    expect(publicBar.findComponent({ name: 'CheckInPopover' }).exists()).toBe(false)

    const adminBar = mount(AppTopbar, { props: { mode: 'admin' }, global })
    expect(adminBar.find('[data-testid="notification-button"]').exists()).toBe(true)
  })

  it('shows a shortcut under the name the user gave it', () => {
    const groups: NavigationGroup[] = [{
      key: 'theme-shortcuts',
      labelKey: 'theme.sidebar.shortcutsGroup',
      items: [{ key: 'theme-shortcuts-0', to: '/community?board=water', icon: 'i-lucide-star', labelKey: '', label: '水区' }]
    }]

    const sidebar = mount(AppSidebar, { props: { collapsed: false, groups }, global })

    const link = sidebar.get('[data-nav-key="theme-shortcuts-0"]')
    expect(link.attributes('href')).toBe('/community?board=water')
    expect(link.text()).toContain('水区')
    expect(link.attributes('aria-label')).toBe('水区')
    expect(sidebar.text()).toContain('我的快捷入口')
  })

  it('arranges the public sidebar by the theme', () => {
    useTheme({ sidebar: { order: ['music'], hidden: ['market'], shortcuts: [{ label: '水区', path: '/community?board=water', icon: 'star' }] } })
    const ShellStub = defineComponent({ props: ['navigationGroups'], template: '<div><slot /></div>' })

    const layout = mount(DefaultLayout, { global: { ...global, stubs: { ...global.stubs, AppShell: ShellStub } } })

    const groups = layout.getComponent(ShellStub).props('navigationGroups') as NavigationGroup[]
    expect(groups[0]!.items[0]!.key).toBe('music')
    expect(groups.flatMap(group => group.items.map(item => item.key))).not.toContain('market')
    expect(groups.at(-1)!.items[0]).toMatchObject({ to: '/community?board=water', label: '水区' })
  })

  it('starts with the sidebar collapsed when the theme says so', () => {
    useTheme({ sidebar: { collapsed: true } })

    const shell = mount(AppShell, { global })

    expect(shell.get('[data-testid="app-shell"]').attributes('data-sidebar-collapsed')).toBe('true')
  })

  it('folds the phone sidebar away when the theme editor opens', async () => {
    const shell = mount(AppShell, { global })
    await shell.get('[data-testid="topbar-mobile-menu"]').trigger('click')
    expect(shell.get('[data-testid="mobile-sidebar-drawer"]').attributes('data-open')).toBe('true')

    useThemeEditor().open.value = true
    await flushPromises()

    expect(shell.get('[data-testid="mobile-sidebar-drawer"]').attributes('data-open')).toBe('false')
    useThemeEditor().open.value = false
  })

  it('opens the theme editor from the user menu', async () => {
    api.fetchMyTheme.mockResolvedValue(null)
    const session = useAuthSession() as unknown as { authToken: { value: string | null }; currentUser: { value: unknown } }
    session.authToken.value = 'token'
    session.currentUser.value = { id: '7', nickname: '小马', username: 'pony', email: '', role: 'USER' }

    const menu = mount(UserMenu, { props: { collapsed: false, locale: 'zh-CN', theme: 'light' }, global })
    await menu.get('[data-testid="user-menu-trigger"]').trigger('click')
    await menu.get('[data-testid="user-menu-theme"]').trigger('click')
    await flushPromises()

    expect(menu.find('[data-testid="user-menu-panel"]').exists()).toBe(false)
    expect(useThemeEditor().open.value).toBe(true)
    session.authToken.value = null
    session.currentUser.value = null
  })
})
