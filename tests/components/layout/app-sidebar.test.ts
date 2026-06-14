import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { resetNuxtImportMocks, setMockRoute, useColorMode, useI18n } from '#imports'
import AppSidebar from '../../../app/components/layout/AppSidebar.vue'
import { adminNavigationGroups } from '../../../app/config/admin-navigation'
import UserMenu from '../../../app/components/layout/UserMenu.vue'
import { useAuthDialog } from '../../../app/composables/auth/useAuthDialog'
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

    expect(wrapper.text()).toContain('EUFrameNext')
    expect(wrapper.get('[data-testid="sidebar-brand"]').classes()).toEqual(expect.arrayContaining(['h-16', 'px-4']))
    expect(wrapper.get('[data-testid="sidebar-logo"]').classes()).toContain('size-9')
    expect(wrapper.get('[data-testid="sidebar-brand-name"]').classes()).toEqual(expect.arrayContaining(['min-w-0', 'flex-1', 'text-lg']))
    expect(wrapper.text()).toContain('探索')
    expect(wrapper.text()).toContain('首页')
    expect(wrapper.text()).toContain('视频')
    expect(wrapper.text()).toContain('社区讨论')
    expect(wrapper.get('[data-nav-key="home"]').classes()).toEqual(expect.arrayContaining(['h-11', 'gap-3', 'px-3', 'text-[0.9375rem]']))
    expect(wrapper.get('[data-nav-key="home"] [data-testid="sidebar-icon"]').classes()).toContain('size-5')
    expect(wrapper.get('[data-testid="user-menu-trigger"]').classes()).toEqual(expect.arrayContaining(['h-12', 'text-[0.9375rem]']))
    expect(wrapper.get('[data-testid="user-menu-avatar"]').classes()).toContain('size-9')
    expect(wrapper.findAll('[data-testid="sidebar-icon"]').length).toBeGreaterThan(0)

    for (const icon of wrapper.findAll('[data-testid="sidebar-icon"]')) {
      expect(icon.attributes('name')).toMatch(/^i-lucide-/)
      expect(icon.attributes('name')).not.toMatch(emojiPattern)
    }
  })

  it('hides labels and keeps accessible names when collapsed', () => {
    const wrapper = mount(AppSidebar, {
      props: {
        collapsed: true
      },
      global
    })

    expect(wrapper.get('[data-testid="app-sidebar"]').attributes('data-collapsed')).toBe('true')
    expect(wrapper.get('[data-testid="sidebar-brand"]').classes()).toEqual(expect.arrayContaining(['justify-center', 'gap-1', 'px-2']))
    expect(wrapper.get('[data-testid="sidebar-logo"]').classes()).toContain('size-8')
    expect(wrapper.get('[data-testid="sidebar-toggle"]').classes()).toEqual(expect.arrayContaining(['ml-0', 'size-7']))
    expect(wrapper.find('[data-testid="sidebar-brand-name"]').exists()).toBe(false)
    expect(wrapper.get('[data-nav-key="home"]').attributes('aria-label')).toBe('首页')
    expect(wrapper.get('[data-nav-key="home"]').classes()).toEqual(expect.arrayContaining(['justify-center', 'px-0']))
    expect(wrapper.get('[data-testid="user-menu-trigger"]').classes()).toEqual(expect.arrayContaining(['justify-center', 'px-0']))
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
    expect(wrapper.get('[data-testid="user-menu-panel"]').classes()).toEqual(expect.arrayContaining(['w-60', 'rounded-xl']))
    // UserMenu 紧凑分段控件，每个 locale 高度 h-7
    expect(wrapper.get('[data-testid="locale-en-US"]').classes()).toEqual(expect.arrayContaining(['h-7']))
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

  it('renders "system config" as a collapsed submenu and toggles its children', async () => {
    const wrapper = mount(AppSidebar, {
      props: { collapsed: false, groups: adminNavigationGroups },
      global
    })

    const parent = wrapper.get('[data-nav-key="admin-system-config"]')
    // 父项是可切换的折叠头（button），而非直达链接。
    expect(parent.element.tagName).toBe('BUTTON')
    expect(parent.attributes('aria-expanded')).toBe('false')

    const submenu = wrapper.get('[data-nav-submenu="admin-system-config"]')
    // v-show 折叠：内联 display:none。
    expect(submenu.attributes('style')).toContain('display: none')
    // 子项数量 = 设置分组数（schema 派生）。
    expect(submenu.findAll('[data-nav-key^="admin-system-"]').length).toBe(9)
    expect(wrapper.text()).toContain('站点基础')

    await parent.trigger('click')
    expect(parent.attributes('aria-expanded')).toBe('true')
    expect(submenu.attributes('style') ?? '').not.toContain('display: none')
    expect(wrapper.get('[data-nav-key="admin-system-site_basic"]').attributes('href')).toBe('/admin/system/site_basic')
  })

  it('auto-expands the submenu when the route is on a settings sub-page', () => {
    setMockRoute({ path: '/admin/system/mail_config' })
    const wrapper = mount(AppSidebar, {
      props: { collapsed: false, groups: adminNavigationGroups },
      global
    })

    expect(wrapper.get('[data-nav-key="admin-system-config"]').attributes('aria-expanded')).toBe('true')
    expect(wrapper.get('[data-nav-submenu="admin-system-config"]').attributes('style') ?? '').not.toContain('display: none')
  })

  it('degrades the submenu parent to a direct icon link when the sidebar is collapsed', () => {
    const wrapper = mount(AppSidebar, {
      props: { collapsed: true, groups: adminNavigationGroups },
      global
    })

    const parent = wrapper.get('[data-nav-key="admin-system-config"]')
    expect(parent.element.tagName).toBe('A')
    expect(parent.attributes('href')).toBe('/admin/system')
    // 折叠态不展开子项。
    expect(wrapper.find('[data-nav-submenu="admin-system-config"]').exists()).toBe(false)
    expect(wrapper.find('[data-nav-key="admin-system-site_basic"]').exists()).toBe(false)
  })
})

describe('UserMenu', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useAuthDialog().closeAuthDialog()
    useAuthSession().logout()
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
    const authDialog = useAuthDialog()

    expect(wrapper.get('[data-testid="user-menu-trigger"]').text()).toContain('登录 / 注册')
    expect(authDialog.isAuthDialogOpen.value).toBe(false)

    await wrapper.get('[data-testid="user-menu-trigger"]').trigger('click')
    expect(wrapper.find('[data-testid="user-menu-register"]').exists()).toBe(false)
    await wrapper.get('[data-testid="user-menu-login"]').trigger('click')

    expect(authDialog.isAuthDialogOpen.value).toBe(true)
    expect(authDialog.authDialogMode.value).toBe('login')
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
