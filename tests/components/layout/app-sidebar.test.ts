import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { nextTick } from 'vue'
import { resetNuxtAppMock, resetNuxtImportMocks, setMockRoute, useColorMode, useI18n, useState } from '#imports'
import AppSidebar from '../../../app/components/layout/AppSidebar.vue'
import { ADMIN_REPORTS_BADGE_KEY, adminNavigationGroups } from '../../../app/config/adminNavigation'
import { creatorNavigationGroups } from '../../../app/config/creatorNavigation'
import UserMenu from '../../../app/components/layout/UserMenu.vue'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'
import { useAuthDialog } from '../../../app/composables/auth/useAuthDialog'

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
    resetNuxtAppMock()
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
    // 未配置 logoUrl 时全站统一渲染文字品牌，不渲染图片节点
    expect(wrapper.find('[data-testid="sidebar-logo"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="sidebar-brand-name"]').classes()).toEqual(expect.arrayContaining(['min-w-0', 'flex-1', 'text-lg']))
    expect(wrapper.get('[data-testid="sidebar-brand-name"]').classes()).not.toContain('sr-only')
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

  it('gives every clickable row the MD3 ripple instead of the generic press scale', () => {
    const wrapper = mount(AppSidebar, { props: { collapsed: false }, global })

    for (const selector of [
      '[data-nav-key="home"]',
      '[data-nav-key="discussions"]',
      '[data-testid="user-menu-trigger"]'
    ]) {
      const control = wrapper.get(selector)
      expect(control.find('md-ripple').exists()).toBe(true)
      // md-ripple 必须是直接子元素：AttachableController 认的是 parentElement
      expect(control.element.firstElementChild?.tagName).toBe('MD-RIPPLE')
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
    useState<unknown>('site-settings').value = {
      site: { siteName: 'EUFrame', logoUrl: '/logo.svg' }
    }
    const wrapper = mount(AppSidebar, {
      props: {
        collapsed: true
      },
      global
    })

    expect(wrapper.get('[data-testid="app-sidebar"]').attributes('data-collapsed')).toBe('true')
    expect(wrapper.get('[data-testid="app-sidebar"]').classes()).toEqual(expect.arrayContaining(['relative', 'z-50', 'overflow-hidden', 'lg:overflow-visible']))
    // 折叠态靠内边距把按钮推到轨道中线（内边距能跟着宽度过渡，换 justify 会瞬移）
    expect(wrapper.get('[data-testid="sidebar-brand"]').classes()).toContain('sidebar-brand--rail')
    // logo 不再 v-show，而是把宽度收到 0：这样收/展时按钮是平移过去而不是跳过去
    expect(wrapper.get('[data-testid="sidebar-logo"]').attributes('data-rail')).toBe('true')
    expect(wrapper.get('[data-testid="sidebar-logo"]').attributes('aria-hidden')).toBe('true')
    expect(wrapper.get('[data-testid="sidebar-toggle"]').element.tagName).toBe('MD-FILLED-ICON-BUTTON')
    expect(wrapper.get('[data-testid="sidebar-toggle"]').classes()).toEqual(expect.arrayContaining(['sidebar-toggle', 'ml-auto']))
    // 折叠态：按钮说的是「展开」，箭头通过 180° 旋转指向右侧
    expect(wrapper.get('[data-testid="sidebar-toggle"]').attributes('aria-label')).toBe('展开侧边栏')
    expect(wrapper.get('[data-testid="sidebar-toggle"]').attributes('title')).toBe('展开侧边栏')
    expect(wrapper.get('[data-testid="sidebar-toggle"] .sidebar-toggle__icon').classes()).toContain('sidebar-toggle__icon--rail')
    expect(wrapper.find('[data-testid="sidebar-brand-name"]').exists()).toBe(false)
    expect(wrapper.get('[data-nav-key="home"]').attributes('aria-label')).toBe('首页')
    expect(wrapper.get('[data-nav-key="home"]').classes()).toEqual(expect.arrayContaining(['justify-center', 'px-0']))
    // 文字留在 DOM 里收宽度（不是 v-if 拔掉），因此读屏要跳过它
    expect(wrapper.get('[data-nav-key="home"] .sidebar-label').classes()).toContain('sidebar-label--rail')
    expect(wrapper.get('[data-nav-key="home"] .sidebar-label').attributes('aria-hidden')).toBe('true')
    expect(wrapper.get('[data-testid="user-menu-trigger"]').attributes('data-collapsed')).toBe('true')
  })

  it('emits toggleCollapse from the collapse button', async () => {
    const wrapper = mount(AppSidebar, {
      props: {
        collapsed: false
      },
      global
    })

    // 展开态：按钮说的是「收起」，箭头不做旋转
    expect(wrapper.get('[data-testid="sidebar-toggle"]').attributes('aria-label')).toBe('收起侧边栏')
    expect(wrapper.get('[data-testid="sidebar-toggle"] .sidebar-toggle__icon').classes()).not.toContain('sidebar-toggle__icon--rail')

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

  it('按高内聚业务域组织内容与社区、成长与权益、商城子分组，并在社区论坛下挂载版主申请', () => {
    const wrapper = mount(AppSidebar, {
      props: { collapsed: false, mode: 'admin', groups: adminNavigationGroups },
      global
    })

    expect(wrapper.find('[data-nav-key="admin-setting-announcement"]').exists()).toBe(false)
    expect(wrapper.get('[data-nav-key="admin-system-center"]').attributes('href')).toBe('/admin/system')
    expect(wrapper.get('[data-nav-submenu="admin-forum"] [data-nav-key="admin-moderator-applications"]')
      .attributes('href')).toBe('/admin/forum/moderators')
    expect(wrapper.get('[data-nav-submenu="admin-forum"] [data-nav-key="admin-forum-boards"]')
      .attributes('href')).toBe('/admin/forum/boards')
    expect(wrapper.get('[data-nav-submenu="admin-works"] [data-nav-key="admin-content-taxonomy"]')
      .attributes('href')).toBe('/admin/content/taxonomy')
    expect(wrapper.get('[data-nav-key="admin-commerce-finance"]').attributes('href')).toBe('/admin/commerce/orders')
    expect(wrapper.get('[data-nav-toggle="admin-commerce-finance"]').attributes('aria-expanded')).toBe('false')
    const withdrawals = wrapper.get('[data-nav-submenu="admin-commerce-finance"] [data-nav-key="admin-withdrawals"]')
    expect(withdrawals.element.tagName).toBe('A')
    expect(withdrawals.attributes('href')).toBe('/admin/commerce/withdrawals')
    expect(wrapper.get('[data-nav-submenu="admin-commerce-supply"] [data-nav-key="admin-product-categories"]')
      .attributes('href')).toBe('/admin/commerce/categories')
    expect(wrapper.find('[data-nav-submenu="admin-commerce-supply"] [data-nav-key="admin-evaluations"]').exists()).toBe(false)
    expect(wrapper.get('[data-nav-key="admin-forum"]').text()).toContain('社区论坛')
  })

  it('后台模式与前台保持统一的手动收展契约：切换父级栏目自动锁定首子项高亮且绝不异常自动展开其他分组', async () => {
    setMockRoute({ path: '/admin/content' })
    const wrapper = mount(AppSidebar, {
      props: { collapsed: false, mode: 'admin', groups: adminNavigationGroups },
      global
    })

    expect(wrapper.get('[data-nav-key="admin-works"]').attributes('data-active')).toBe('true')
    expect(wrapper.get('[data-nav-key="admin-content-list"]').attributes('data-active')).toBe('true')
    expect(wrapper.get('[data-nav-key="admin-content-taxonomy"]').attributes('data-active')).toBe('false')
    expect(wrapper.get('[data-nav-toggle="admin-works"]').attributes('aria-expanded')).toBe('false')
    expect(wrapper.get('[data-nav-toggle="admin-forum"]').attributes('aria-expanded')).toBe('false')

    // 从「作品管理」切换到「社区论坛」：作品管理与社区论坛均不会自动展开，且自动锁定「帖子管理」首子项
    setMockRoute({ path: '/admin/forum' })
    await nextTick()
    expect(wrapper.get('[data-nav-key="admin-works"]').attributes('data-active')).toBe('false')
    expect(wrapper.get('[data-nav-toggle="admin-works"]').attributes('aria-expanded')).toBe('false')
    expect(wrapper.get('[data-nav-key="admin-forum"]').attributes('data-active')).toBe('true')
    expect(wrapper.get('[data-nav-key="admin-forum-topics"]').attributes('data-active')).toBe('true')
    expect(wrapper.get('[data-nav-key="admin-forum-tags"]').attributes('data-active')).toBe('false')
    expect(wrapper.get('[data-nav-toggle="admin-forum"]').attributes('aria-expanded')).toBe('false')

    // 再切换到同共享 /admin/content 前缀的「用户文档」：作品管理绝不误亮、不自动展开
    setMockRoute({ path: '/admin/content/documents' })
    await nextTick()
    expect(wrapper.get('[data-nav-key="admin-works"]').attributes('data-active')).toBe('false')
    expect(wrapper.get('[data-nav-toggle="admin-works"]').attributes('aria-expanded')).toBe('false')
    expect(wrapper.get('[data-nav-key="admin-documentation"]').attributes('data-active')).toBe('true')
    expect(wrapper.get('[data-nav-key="admin-document-list"]').attributes('data-active')).toBe('true')
    expect(wrapper.get('[data-nav-toggle="admin-documentation"]').attributes('aria-expanded')).toBe('false')

    // 仅点击右侧箭头按钮时才手动展开/收起目标分组
    await wrapper.get('[data-nav-toggle="admin-forum"]').trigger('click')
    expect(wrapper.get('[data-nav-toggle="admin-forum"]').attributes('aria-expanded')).toBe('true')
    expect(wrapper.get('[data-nav-toggle="admin-works"]').attributes('aria-expanded')).toBe('false')

    setMockRoute({ path: '/admin/commerce/withdrawals' })
    await nextTick()
    expect(wrapper.get('[data-nav-key="admin-commerce-finance"]').attributes('data-active')).toBe('true')
    expect(wrapper.get('[data-nav-toggle="admin-commerce-finance"]').attributes('aria-expanded')).toBe('false')
    expect(wrapper.get('[data-nav-key="admin-withdrawals"]').attributes('data-active')).toBe('true')
    expect(wrapper.get('[data-nav-key="admin-orders"]').attributes('data-active')).toBe('false')
    expect(wrapper.get('[data-nav-key="admin-commerce-supply"]').attributes('data-active')).toBe('false')

    setMockRoute({ path: '/admin/forum/moderators' })
    await nextTick()
    expect(wrapper.get('[data-nav-key="admin-forum"]').attributes('data-active')).toBe('true')
    expect(wrapper.get('[data-nav-key="admin-moderator-applications"]').attributes('data-active')).toBe('true')
    expect(wrapper.get('[data-nav-key="admin-forum-topics"]').attributes('data-active')).toBe('false')
    expect(wrapper.get('[data-nav-key="admin-users"]').attributes('data-active')).toBe('false')

    setMockRoute({ path: '/admin/forum/boards' })
    await nextTick()
    expect(wrapper.get('[data-nav-key="admin-forum"]').attributes('data-active')).toBe('true')
    expect(wrapper.get('[data-nav-key="admin-forum-boards"]').attributes('data-active')).toBe('true')
    expect(wrapper.get('[data-nav-key="admin-forum-topics"]').attributes('data-active')).toBe('false')

    setMockRoute({ path: '/admin/system/announcement' })
    await nextTick()
    expect(wrapper.get('[data-nav-key="admin-system-center"]').attributes('data-active')).toBe('true')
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

  it('does not keep the /admin dashboard root active when viewing a child route like /admin/users', () => {
    setMockRoute({ path: '/admin/users' })
    const wrapper = mount(AppSidebar, {
      props: { collapsed: false, groups: adminNavigationGroups, brandLabelKey: 'admin.brand', mode: 'admin' },
      global
    })

    expect(wrapper.get('[data-nav-key="admin-dashboard"]').attributes('data-active')).toBe('false')
    expect(wrapper.get('[data-nav-key="admin-users"]').attributes('data-active')).toBe('true')
    // 未配置 logoUrl 时管理台与前台保持一致：无图片、展示站点名称并带上工作区无障碍描述
    expect(wrapper.find('[data-testid="sidebar-logo"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="sidebar-brand-name"]').classes()).not.toContain('sr-only')
    expect(wrapper.get('[data-testid="sidebar-brand-name"]').text()).toBe('EUFrame')
  })

  it('renders unified documentation and policy shortcuts in non-admin sidebars and collapses cleanly to an icon on rail', async () => {
    setMockRoute({ path: '/docs/publishing' })
    useState<unknown>('site-settings').value = {
      site: { siteName: 'EUFrame', contactEmail: 'support@example.test' }
    }

    const adminSidebar = mount(AppSidebar, {
      props: { collapsed: false, mode: 'admin', groups: adminNavigationGroups },
      global
    })
    expect(adminSidebar.find('[data-testid="sidebar-footer"]').exists()).toBe(false)

    const expanded = mount(AppSidebar, {
      props: { collapsed: false, mode: 'public' },
      global
    })
    expect(expanded.get('[data-testid="sidebar-docs"]').attributes('href')).toBe('/docs')
    expect(expanded.get('[data-testid="sidebar-docs"]').classes()).toContain('font-semibold')
    expect(expanded.get('[data-testid="sidebar-about"]').attributes('href')).toBe('/docs/about')
    expect(expanded.get('[data-testid="sidebar-privacy"]').attributes('href')).toBe('/docs/privacy')
    expect(expanded.get('[data-testid="sidebar-terms"]').attributes('href')).toBe('/docs/terms')
    expect(expanded.get('[data-testid="sidebar-contact"]').attributes('href')).toBe('mailto:support@example.test')

    await expanded.get('[data-testid="sidebar-docs"]').trigger('click')
    expect(expanded.emitted('navigate')).toHaveLength(1)

    const collapsedRail = mount(AppSidebar, {
      props: { collapsed: true, mode: 'public' },
      global
    })
    expect(collapsedRail.get('[data-testid="sidebar-docs"]').attributes('aria-label')).toBe('用户文档')
    expect(collapsedRail.find('[data-testid="sidebar-legal-links"]').exists()).toBe(false)
  })

  it('strips hash fragments and combined query+hash when matching active navigation routes', () => {
    setMockRoute({ path: '/merchant/settings' })
    const wrapper = mount(AppSidebar, {
      props: {
        collapsed: false,
        groups: [
          {
            key: 'merchant-shop',
            labelKey: 'merchant.nav.groups.shop',
            items: [
              {
                key: 'merchant-settings-hash',
                to: '/merchant/settings#return-address',
                icon: 'i-lucide-store',
                labelKey: 'merchant.nav.items.settings'
              },
              {
                key: 'merchant-settings-query-hash',
                to: '/merchant/settings?tab=shipping#return-address',
                icon: 'i-lucide-store',
                labelKey: 'merchant.nav.items.settings'
              }
            ]
          }
        ]
      },
      global
    })

    expect(wrapper.get('[data-nav-key="merchant-settings-hash"]').attributes('data-active')).toBe('true')
    expect(wrapper.get('[data-nav-key="merchant-settings-query-hash"]').attributes('data-active')).toBe('true')
  })
})

describe('UserMenu', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useAuthSession().logout()
  })

  it('renders role-based workspace entries (admin, review, merchant, return-home) according to permissions', async () => {
    const session = useAuthSession() as unknown as {
      authToken: { value: string | null }
      currentUser: { value: unknown }
      sessionKey: { value: string }
    }
    session.authToken.value = 'test-token'
    session.currentUser.value = {
      id: '1',
      nickname: 'AdminPony',
      username: 'adminpony',
      email: 'admin@example.com',
      role: 'ADMIN'
    }
    useState<string>('merchant-workspace-owner').value = session.sessionKey.value
    useState<boolean>('merchant-workspace-loaded').value = true
    useState<unknown>('merchant-workspace').value = {
      merchantId: '7',
      displayName: '小马商店',
      avatarUrl: null,
      summary: '',
      tierCode: 'STANDARD',
      status: 'ACTIVE',
      active: true,
      canFulfilOrders: true,
      version: 1
    }

    const publicMenu = mount(UserMenu, {
      props: { collapsed: false, locale: 'zh-CN', theme: 'light', mode: 'public' },
      global
    })
    await publicMenu.get('[data-testid="user-menu-trigger"]').trigger('click')
    expect(publicMenu.find('[data-testid="user-menu-admin"]').exists()).toBe(true)
    expect(publicMenu.find('[data-testid="user-menu-review"]').exists()).toBe(false)
    expect(publicMenu.find('[data-testid="user-menu-merchant"]').exists()).toBe(true)
    expect(publicMenu.find('[data-testid="user-menu-return-home"]').exists()).toBe(false)
    expect(publicMenu.find('[data-testid="user-menu-theme"]').exists()).toBe(true)

    const adminMenu = mount(UserMenu, {
      props: { collapsed: false, locale: 'zh-CN', theme: 'light', mode: 'admin' },
      global
    })
    await adminMenu.get('[data-testid="user-menu-trigger"]').trigger('click')
    expect(adminMenu.find('[data-testid="user-menu-return-home"]').exists()).toBe(true)
    expect(adminMenu.find('[data-testid="user-menu-admin"]').exists()).toBe(false)
    expect(adminMenu.find('[data-testid="user-menu-merchant"]').exists()).toBe(true)
    expect(adminMenu.find('[data-testid="user-menu-theme"]').exists()).toBe(false)

    session.currentUser.value = {
      id: '2',
      nickname: 'EditorPony',
      username: 'editorpony',
      email: 'editor@example.com',
      role: 'EDITOR'
    }
    const editorMenu = mount(UserMenu, {
      props: { collapsed: false, locale: 'zh-CN', theme: 'light', mode: 'public' },
      global
    })
    await editorMenu.get('[data-testid="user-menu-trigger"]').trigger('click')
    expect(editorMenu.find('[data-testid="user-menu-review"]').exists()).toBe(true)
    expect(editorMenu.find('[data-testid="user-menu-admin"]').exists()).toBe(false)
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
    const dialog = useAuthDialog()

    expect(wrapper.get('[data-testid="user-menu-trigger"]').text()).toContain('登录 / 注册')

    await wrapper.get('[data-testid="user-menu-trigger"]').trigger('click')
    expect(wrapper.find('[data-testid="user-menu-register"]').exists()).toBe(false)
    await wrapper.get('[data-testid="user-menu-login"]').trigger('click')

    expect(dialog.authDialog.value.open).toBe(true)
    expect(dialog.authDialog.value.mode).toBe('login')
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

  /**
   * 带二级菜单的一级项。
   *
   * 内容分区的子分类由 useContentTaxonomyNav 在运行期注入，一旦后端配了分类，
   * 「视频」等项就会带上 children。此前整行是一个 <button>，点击只展开子菜单、
   * 不再跳转 /video —— 而侧栏折叠时同一个项仍是直达链接，两种状态语义不一致。
   * 现在标签是链接、箭头是独立按钮，下面几条锁住这个契约。
   */
  describe('一级项带子分类时', () => {
    const groupsWithChildren = [{
      key: 'explore',
      labelKey: 'nav.groups.explore',
      items: [{
        key: 'video',
        to: '/video',
        icon: 'i-lucide-video',
        labelKey: 'nav.items.video',
        children: [
          { key: 'video-cat-all', to: '/video', absentQuery: ['category'], labelKey: 'taxonomy.allCategories' },
          { key: 'video-cat-anime', to: '/video?category=anime', activeQuery: { category: 'anime' }, label: '动画' }
        ]
      }]
    }]

    it('标签保持直达链接，点击进入分区首页（等价于「全部」）', async () => {
      const wrapper = mount(AppSidebar, {
        props: { collapsed: false, groups: groupsWithChildren },
        global
      })

      const parent = wrapper.get('[data-nav-key="video"]')
      expect(parent.element.tagName).toBe('A')
      expect(parent.attributes('href')).toBe('/video')

      await parent.trigger('click')
      // 移动端抽屉靠这个事件关闭，父项跳转时同样要发
      expect(wrapper.emitted('navigate')).toHaveLength(1)
    })

    it('箭头是独立按钮，只负责收展且不改变路由', async () => {
      const wrapper = mount(AppSidebar, {
        props: { collapsed: false, groups: groupsWithChildren },
        global
      })

      const toggle = wrapper.get('[data-nav-toggle="video"]')
      expect(toggle.element.tagName).toBe('BUTTON')
      expect(toggle.attributes('aria-expanded')).toBe('false')
      // aria-controls 必须指向真实存在的子菜单容器，否则读屏软件找不到被控制的区域
      expect(toggle.attributes('aria-controls')).toBe('sidebar-submenu-video')
      expect(toggle.attributes('aria-label')).toContain('视频')
      expect(wrapper.get('#sidebar-submenu-video').attributes('data-nav-submenu')).toBe('video')

      await toggle.trigger('click')
      expect(wrapper.get('[data-nav-toggle="video"]').attributes('aria-expanded')).toBe('true')

      await toggle.trigger('click')
      expect(wrapper.get('[data-nav-toggle="video"]').attributes('aria-expanded')).toBe('false')
      // 收展纯属视图状态，不应触发导航
      expect(wrapper.emitted('navigate')).toBeUndefined()
    })

    it('进入分区后保持收起，只有右侧按钮可以展开子菜单', async () => {
      setMockRoute({ path: '/video' })
      const wrapper = mount(AppSidebar, {
        props: { collapsed: false, groups: groupsWithChildren },
        global
      })

      expect(wrapper.get('[data-nav-toggle="video"]').attributes('aria-expanded')).toBe('false')
      expect(wrapper.get('[data-nav-key="video"]').attributes('data-active')).toBe('true')
      await wrapper.get('[data-nav-key="video"]').trigger('click')
      expect(wrapper.get('[data-nav-toggle="video"]').attributes('aria-expanded')).toBe('false')
      await wrapper.get('[data-nav-toggle="video"]').trigger('click')
      expect(wrapper.get('[data-nav-toggle="video"]').attributes('aria-expanded')).toBe('true')
      setMockRoute({ path: '/video/42' })
      await nextTick()
      expect(wrapper.get('[data-nav-toggle="video"]').attributes('aria-expanded')).toBe('true')
      await wrapper.get('[data-nav-toggle="video"]').trigger('click')
      setMockRoute({ path: '/video/43' })
      await nextTick()
      expect(wrapper.get('[data-nav-toggle="video"]').attributes('aria-expanded')).toBe('false')
    })

    it('折叠态退化为图标直达链接，不渲染子菜单与箭头', () => {
      const wrapper = mount(AppSidebar, {
        props: { collapsed: true, groups: groupsWithChildren },
        global
      })

      expect(wrapper.get('[data-nav-key="video"]').element.tagName).toBe('A')
      expect(wrapper.get('[data-nav-key="video"]').attributes('href')).toBe('/video')
      expect(wrapper.find('[data-nav-toggle="video"]').exists()).toBe(false)
      // 子菜单留在 DOM 里但收起（display:none）：直接 v-if 拔掉会让下面整列瞬间上移，
      // 收展动画里那一跳就是这么来的
      expect(wrapper.get('[data-nav-submenu="video"]').attributes('style')).toContain('display: none')
    })
  })

  describe('unified text vs SVG/image brand logo across all workspaces', () => {
    it('uniformly renders siteName text without image across public, creator, admin and merchant when logoUrl is empty', () => {
      useState<unknown>('site-settings').value = {
        site: { siteName: 'EUFrameNext', logoUrl: '' }
      }
      for (const workspace of [
        { mode: 'public' as const, brandLabelKey: undefined },
        { mode: 'creator' as const, brandLabelKey: 'creator.brand' },
        { mode: 'admin' as const, brandLabelKey: 'admin.brand' },
        { mode: 'merchant' as const, brandLabelKey: 'merchant.brand' }
      ]) {
        const wrapper = mount(AppSidebar, {
          props: { collapsed: false, mode: workspace.mode, brandLabelKey: workspace.brandLabelKey },
          global
        })
        expect(wrapper.find('[data-testid="sidebar-logo"]').exists()).toBe(false)
        expect(wrapper.get('[data-testid="sidebar-brand-name"]').text()).toBe('EUFrameNext')
        expect(wrapper.get('[data-testid="sidebar-brand-name"]').classes()).not.toContain('sr-only')
      }
    })

    it('renders configured logoUrl uniformly across all workspaces, upgrades legacy /logo.png, and falls back to text on image error', async () => {
      useState<unknown>('site-settings').value = {
        site: { siteName: 'EUFrameNext', logoUrl: '/logo.png' }
      }
      for (const workspace of [
        { mode: 'public' as const, brandLabelKey: undefined },
        { mode: 'admin' as const, brandLabelKey: 'admin.brand' }
      ]) {
        const wrapper = mount(AppSidebar, {
          props: { collapsed: false, mode: workspace.mode, brandLabelKey: workspace.brandLabelKey },
          global
        })
        expect(wrapper.get('[data-testid="sidebar-logo"] img').attributes('src')).toBe('/logo.svg')
        expect(wrapper.get('[data-testid="sidebar-brand-name"]').classes()).toContain('sr-only')
      }

      const brokenWrapper = mount(AppSidebar, {
        props: { collapsed: false, mode: 'public' },
        global
      })
      await brokenWrapper.get('[data-testid="sidebar-logo"] img').trigger('error')
      expect(brokenWrapper.find('[data-testid="sidebar-logo"]').exists()).toBe(false)
      expect(brokenWrapper.get('[data-testid="sidebar-brand-name"]').classes()).not.toContain('sr-only')
    })

    it('skips blob swap when reload already fetched a fresh SVG body, and swaps only on MemoryCache reuse', async () => {
      useState<unknown>('site-settings').value = {
        site: { siteName: 'EUFrameNext', logoUrl: '/logo.svg' }
      }
      const navSpy = vi.spyOn(performance, 'getEntriesByType').mockReturnValue([
        { type: 'reload' } as unknown as PerformanceEntry
      ])
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response('<svg></svg>', { status: 200, headers: { 'Content-Type': 'image/svg+xml' } })
      )
      const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:http://localhost/reloaded-logo')

      // 场景 1：硬刷新或禁用缓存（encodedBodySize > 0），浏览器已在首帧开始播放，不得中途打断重播
      const resSpy = vi.spyOn(performance, 'getEntriesByName').mockReturnValue([
        { encodedBodySize: 67628 } as unknown as PerformanceEntry
      ])
      const freshWrapper = mount(AppSidebar, {
        props: { collapsed: false },
        global
      })
      await nextTick()
      expect(freshWrapper.get('[data-testid="sidebar-logo"] img').attributes('src')).toBe('/logo.svg')
      expect(fetchSpy).not.toHaveBeenCalled()

      // 场景 2：软刷新命中 MemoryCache（encodedBodySize === 0），派生一次本地缓存 blob 重置时间轴
      resSpy.mockReturnValue([
        { encodedBodySize: 0 } as unknown as PerformanceEntry
      ])
      const cachedWrapper = mount(AppSidebar, {
        props: { collapsed: false },
        global
      })
      await vi.waitFor(() => {
        expect(cachedWrapper.get('[data-testid="sidebar-logo"] img').attributes('src')).toBe('blob:http://localhost/reloaded-logo')
      })
      expect(fetchSpy).toHaveBeenCalledWith('/logo.svg', { cache: 'force-cache' })

      resSpy.mockRestore()
      navSpy.mockRestore()
      fetchSpy.mockRestore()
      createUrlSpy.mockRestore()
    })
  })
})
