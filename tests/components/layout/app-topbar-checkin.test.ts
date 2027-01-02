import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { vi } from 'vitest'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import AppTopbar from '../../../app/components/layout/AppTopbar.vue'
import CheckInPopover from '../../../app/components/layout/CheckInPopover.vue'
import AdminLayout from '../../../app/layouts/admin.vue'
import MerchantLayout from '../../../app/layouts/merchant.vue'
import { resolveAdminBreadcrumbs } from '../../../app/config/adminNavigation'
import { resolveMerchantBreadcrumbs } from '../../../app/config/merchantNavigation'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'
import { useAuthDialog } from '../../../app/composables/auth/useAuthDialog'
import { useMerchantWorkspace } from '../../../app/composables/commerce/useMerchantWorkspace'
import type { SignInCalendarVO } from '../../../app/features/user/api/growth'

const global = {
  stubs: {
    UIcon: {
      props: ['name'],
      template: '<span :name="name" />'
    }
  }
}

function makeCalendar(overrides: Partial<SignInCalendarVO> = {}): SignInCalendarVO {
  return {
    year: 2026,
    month: 5,
    daysInMonth: 31,
    firstDayOfWeekMonday: 5, // 2026-05-01 是周五
    firstDayOfWeekSunday: 6, // 周日 = 1，所以周五 = 6
    todayDay: 15,
    signedDays: [1, 2, 5, 12],
    signedToday: false,
    continueDays: 4,
    nextCycleDay: 5,
    nextRewardPoints: 30,
    nextRewardExp: 30,
    cycleRewards: [],
    ...overrides
  }
}

function stubFetcher(payload: unknown) {
  return vi.fn(async () => ({ data: payload }))
}

function isMdDisabled(element: Element) {
  const value = element.getAttribute('disabled')
  return value !== null && value !== 'false'
}

describe('AppTopbar', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    resetNuxtImportMocks()
    // 直接清空 useAuthSession 的内存状态，绕开 logout()（避免 logoutSession 调用桩 $fetch）
    const session = useAuthSession() as unknown as {
      authToken: { value: string | null }
      currentUser: { value: unknown }
    }
    session.authToken.value = null
    session.currentUser.value = null
  })

  it('renders search check-in notification and the submission entry', async () => {
    const wrapper = mount(AppTopbar, { global })
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.get('[data-testid="app-topbar"]').classes()).toEqual(expect.arrayContaining(['h-16', 'px-4', 'sm:px-5']))
    expect(wrapper.get('[data-testid="topbar-search-wrap"]').classes()).toContain('sm:max-w-2xl')
    expect(wrapper.get('[data-testid="topbar-search"]').classes()).toEqual(expect.arrayContaining(['h-10', 'rounded-full', 'pl-11', 'text-[0.9375rem]']))
    expect(wrapper.get('[data-testid="topbar-search"]').attributes('placeholder')).toBe('搜索资源、用户或内容...')
    expect(wrapper.get('[data-testid="checkin-trigger"]').element.tagName).toBe('BUTTON')
    expect(wrapper.get('[data-testid="checkin-trigger"]').attributes('aria-expanded')).toBe('false')
    expect(wrapper.get('[data-testid="checkin-trigger"]').text()).toContain('签到')
    expect(wrapper.get('[data-testid="notification-button"]').element.tagName).toBe('MD-ICON-BUTTON')
    expect(wrapper.get('[data-testid="notification-button"]').attributes('aria-label')).toBe('通知')
    expect(wrapper.get('[data-testid="upload-button"]').classes()).toEqual(['shrink-0'])
    expect(wrapper.get('[data-testid="upload-button"]').attributes('aria-label')).toBe('投稿')
    expect(wrapper.get('[data-testid="upload-button"]').get('[name="i-lucide-upload"]').attributes('slot')).toBe('icon')
    expect(wrapper.get('[data-testid="upload-button"]').text()).toContain('投稿')
  })

  it('opens the creator workspace from the submission entry for every session state', async () => {
    const wrapper = mount(AppTopbar, { global })
    const router = useRouter()

    await wrapper.get('[data-testid="upload-button"]').trigger('click')

    expect(router.push).toHaveBeenCalledWith('/creator')
  })

  it('admin mode separates left breadcrumbs from right-side command trigger and hides public actions', async () => {
    setMockRoute({ path: '/admin/system/site-basics' })
    useAuthSession().currentUser.value = { id: '1', username: 'admin', role: 'ADMIN' }
    const wrapper = mount(AppTopbar, {
      props: {
        mode: 'admin',
        breadcrumbs: resolveAdminBreadcrumbs('/admin/system/site-basics', true)
      },
      global
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-testid="checkin-trigger"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="upload-button"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="topbar-search"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="admin-topbar-breadcrumbs"]').text()).toContain('系统设置')
    expect(wrapper.get('[data-testid="admin-topbar-breadcrumbs"]').text()).toContain('站点基础')
    expect(wrapper.get('[data-testid="admin-command-trigger"]').text()).toContain('搜索页面或设置...')
    expect(wrapper.get('[data-testid="topbar-search-shortcut"]').text()).toBe('Ctrl K')
    expect(wrapper.get('[data-testid="notification-button"]')).toBeTruthy()
    useAuthSession().currentUser.value = null
  })

  it('merchant mode renders left breadcrumbs, right-side command trigger, and shop badge without public clutter', async () => {
    setMockRoute({ path: '/merchant/after-sales/42' })
    useMerchantWorkspace().workspace.value = {
      merchantId: '11',
      displayName: '夜流的小铺',
      summary: null,
      logoUrl: null,
      avatarUrl: null,
      status: 'ACTIVE',
      tierCode: 'STANDARD',
      active: true,
      canFulfilOrders: true
    }
    const wrapper = mount(AppTopbar, {
      props: {
        mode: 'merchant',
        breadcrumbs: resolveMerchantBreadcrumbs('/merchant/after-sales/42')
      },
      global,
      attachTo: document.body
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-testid="checkin-trigger"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="upload-button"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="topbar-search"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="topbar-cart"]').exists()).toBe(false)

    const breadcrumbs = wrapper.get('[data-testid="merchant-topbar-breadcrumbs"]')
    expect(breadcrumbs.text()).toContain('日常经营')
    expect(breadcrumbs.text()).toContain('售后')
    expect(breadcrumbs.text()).toContain('售后详情')

    expect(wrapper.get('[data-testid="merchant-command-trigger"]').text()).toContain('搜索经营功能或设置...')
    expect(wrapper.get('[data-testid="topbar-search-shortcut"]').text()).toBe('Ctrl K')
    expect(wrapper.get('[data-testid="merchant-shop-badge"]').text()).toContain('夜流的小铺')

    await wrapper.get('[data-testid="topbar-mobile-search"]').trigger('click')
    await flushPromises()
    expect(document.querySelector('[data-testid="merchant-command-dialog"]')).not.toBeNull()

    wrapper.unmount()
    useMerchantWorkspace().reset()
  })

  it('creator mode hides public and duplicated workspace actions', () => {
    const wrapper = mount(AppTopbar, { props: { mode: 'creator' }, global })

    expect(wrapper.find('[data-testid="topbar-search"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="topbar-mobile-search"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="checkin-trigger"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="upload-button"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="creator-return-home"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="creator-new-work"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="notification-button"]').exists()).toBe(true)
  })

  it('provides compact mobile controls and emits mobile sidebar toggle', async () => {
    const wrapper = mount(AppTopbar, { global })
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.get('[data-testid="topbar-mobile-menu"]').classes()).toEqual(expect.arrayContaining(['shrink-0', 'lg:hidden']))
    expect(wrapper.get('[data-testid="topbar-search-wrap"]').classes()).toEqual(expect.arrayContaining(['hidden', 'sm:block']))
    expect(wrapper.get('[data-testid="topbar-mobile-search"]').classes()).toEqual(expect.arrayContaining(['shrink-0', 'sm:hidden']))
    expect(wrapper.get('[data-testid="notification-button"]').classes()).toEqual(expect.arrayContaining(['inline-flex', 'shrink-0']))
    expect(wrapper.get('[data-testid="notification-button"]').classes()).not.toContain('hidden')
    expect(wrapper.get('[data-testid="upload-button-label"]').classes()).toEqual(expect.arrayContaining(['hidden', 'md:inline']))

    await wrapper.get('[data-testid="topbar-mobile-menu"]').trigger('click')

    expect(wrapper.emitted('toggleMobileSidebar')).toHaveLength(1)
  })

  it('opens the mobile search overlay when the mobile trigger is tapped', async () => {
    const wrapper = mount(AppTopbar, { global, attachTo: document.body })
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(document.querySelector('[data-testid="topbar-search-mobile-panel"]')).toBeNull()

    await wrapper.get('[data-testid="topbar-mobile-search"]').trigger('click')
    await flushPromises()

    const panel = document.querySelector('[data-testid="topbar-search-mobile-panel"]')
    expect(panel).not.toBeNull()
    expect(panel?.getAttribute('role')).toBe('dialog')

    const close = panel?.querySelector('[data-testid="topbar-search-mobile-close"]') as HTMLElement | null
    expect(close).not.toBeNull()
    close?.click()
    await flushPromises()

    expect(document.querySelector('[data-testid="topbar-search-mobile-panel"]')).toBeNull()

    wrapper.unmount()
  })

  it('wires admin layout breadcrumbs through AppShell into AppTopbar', async () => {
    ;(globalThis as Record<string, unknown>).$fetch = stubFetcher({})
    setMockRoute({ path: '/admin/system/site-basics' })
    useAuthSession().currentUser.value = { id: '1', username: 'admin', role: 'ADMIN' }

    const wrapper = mount(AdminLayout, {
      global: {
        stubs: {
          ...global.stubs,
          AppSidebar: { template: '<aside />' },
          AppFooter: { template: '<footer />' },
          GlobalAnnouncement: { template: '<div />' },
          ClientOnly: { template: '<div><slot /></div>' }
        }
      }
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    const breadcrumbs = wrapper.get('[data-testid="admin-topbar-breadcrumbs"]')
    expect(breadcrumbs.text()).toContain('系统设置')
    expect(breadcrumbs.text()).toContain('站点基础')

    wrapper.unmount()
    useAuthSession().currentUser.value = null
  })

  it('wires merchant layout breadcrumbs through AppShell into AppTopbar', async () => {
    ;(globalThis as Record<string, unknown>).$fetch = stubFetcher({})
    setMockRoute({ path: '/merchant/after-sales/42' })

    const wrapper = mount(MerchantLayout, {
      global: {
        stubs: {
          ...global.stubs,
          AppSidebar: { template: '<aside />' },
          AppFooter: { template: '<footer />' },
          GlobalAnnouncement: { template: '<div />' },
          ClientOnly: { template: '<div><slot /></div>' }
        }
      }
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    const breadcrumbs = wrapper.get('[data-testid="merchant-topbar-breadcrumbs"]')
    expect(breadcrumbs.text()).toContain('日常经营')
    expect(breadcrumbs.text()).toContain('售后')
    expect(breadcrumbs.text()).toContain('售后详情')

    wrapper.unmount()
    useMerchantWorkspace().reset()
  })
})

describe('CheckInPopover', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    resetNuxtImportMocks()
    // 直接清空内存状态，绕开 logout()（避免 logoutSession 调用桩 $fetch）
    const session = useAuthSession() as unknown as {
      authToken: { value: string | null }
      currentUser: { value: unknown }
    }
    session.authToken.value = null
    session.currentUser.value = null
  })

  it('shows guest button and opens the login dialog when clicked while signed out', async () => {
    const wrapper = mount(CheckInPopover, { global })
    const dialog = useAuthDialog()

    await wrapper.get('[data-testid="checkin-root"]').trigger('mouseenter')
    await vi.dynamicImportSettled()
    await flushPromises()

    const action = wrapper.get('[data-testid="checkin-action"]')
    expect(action.text()).toBe('登录后签到')
    expect(isMdDisabled(action.element)).toBe(false)
    // 未登录态没有日历数据，所以 progress / streak 都不渲染
    expect(wrapper.find('[data-testid="checkin-progress"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="checkin-day"], [data-testid="signin-day"]')).toHaveLength(0)

    await action.trigger('click')

    expect(dialog.authDialog.value.open).toBe(true)
    expect(dialog.authDialog.value.mode).toBe('login')
  })

  it('renders the real month grid for the signed-in user with today highlighted', async () => {
    const calendar = makeCalendar()
    const fetcher = stubFetcher(calendar)
    ;(globalThis as Record<string, unknown>).$fetch = fetcher

    const session = useAuthSession()
    ;(session as unknown as { authToken: { value: string | null } }).authToken.value = 'fake-token'
    ;(session as unknown as { currentUser: { value: unknown } }).currentUser.value = {
      id: '1',
      nickname: 'demo',
      email: 'demo@example.com',
      avatarGradient: 'from-blue-200 to-amber-100',
      avatarUrl: '',
      username: 'demo',
      role: 'USER'
    }

    const wrapper = mount(CheckInPopover, { global })
    await wrapper.get('[data-testid="checkin-root"]').trigger('mouseenter')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.get('[data-testid="checkin-month"]').text()).toBe('五月累计签到')
    expect(wrapper.get('[data-testid="checkin-progress"]').text()).toBe('4 / 31')
    expect(wrapper.get('[data-testid="checkin-streak"]').text()).toBe('已连续签到 4 天')

    const cells = wrapper.findAll('[data-testid="signin-day"]')
    // 5 个填充 (offset = firstDayOfWeekSunday - 1 = 5) + 31 天 = 36
    expect(cells).toHaveLength(36)

    const signedCells = cells.filter(c => c.classes().includes('is-checked'))
    expect(signedCells.map(c => c.attributes('data-day'))).toEqual(['1', '2', '5', '12'])

    const todayCell = cells.find(c => c.attributes('data-day') === '15')!
    // 今日未签 → 蓝色 ring 高亮
    expect(todayCell.classes()).toEqual(expect.arrayContaining(['ring-2', 'ring-blue-500']))

    const action = wrapper.get('[data-testid="checkin-action"]')
    expect(action.text()).toBe('签到 +30 积分 +30 经验')
    expect(isMdDisabled(action.element)).toBe(false)
  })

  it('marks the action disabled when already signed today', async () => {
    const calendar = makeCalendar({ signedToday: true, signedDays: [1, 2, 5, 12, 15], continueDays: 5 })
    ;(globalThis as Record<string, unknown>).$fetch = stubFetcher(calendar)

    const session = useAuthSession()
    ;(session as unknown as { authToken: { value: string | null } }).authToken.value = 'fake-token'
    ;(session as unknown as { currentUser: { value: unknown } }).currentUser.value = {
      id: '1',
      nickname: 'demo',
      email: 'demo@example.com',
      avatarGradient: 'from-blue-200 to-amber-100',
      avatarUrl: '',
      username: 'demo',
      role: 'USER'
    }

    const wrapper = mount(CheckInPopover, { global })
    await wrapper.get('[data-testid="checkin-root"]').trigger('mouseenter')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.get('[data-testid="checkin-progress"]').text()).toBe('5 / 31')
    expect(wrapper.get('[data-testid="checkin-streak"]').text()).toBe('已连续签到 5 天')
    const action = wrapper.get('[data-testid="checkin-action"]')
    expect(action.text()).toBe('已签到')
    expect(isMdDisabled(action.element)).toBe(true)

    // 今日已签的格子应该是实心蓝色 + 浅环
    const cells = wrapper.findAll('[data-testid="signin-day"]')
    const todayCell = cells.find(c => c.attributes('data-day') === '15')!
    expect(todayCell.classes()).toContain('is-checked')
    expect(todayCell.classes()).toEqual(expect.arrayContaining(['bg-blue-600', 'text-white']))
  })

  it('anchors the mobile check-in panel to the full-width topbar and supports touch toggle & outside dismiss', async () => {
    const wrapper = mount(CheckInPopover, { global, attachTo: document.body })
    const root = wrapper.get('[data-testid="checkin-root"]')
    const trigger = wrapper.get('[data-testid="checkin-trigger"]')

    expect(root.classes()).toContain('sm:relative')
    expect(root.classes()).not.toContain('relative')

    await trigger.trigger('pointerdown', { pointerType: 'touch' })
    await trigger.trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    const panel = wrapper.get('[data-testid="checkin-calendar"]')
    expect(panel.classes()).toEqual(expect.arrayContaining(['inset-x-3', 'mx-auto', 'sm:right-0', 'sm:w-72']))

    await trigger.trigger('pointerdown', { pointerType: 'touch' })
    await trigger.trigger('click')
    expect(wrapper.find('[data-testid="checkin-calendar"]').exists()).toBe(false)

    await trigger.trigger('click')
    expect(wrapper.find('[data-testid="checkin-calendar"]').exists()).toBe(true)
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await flushPromises()
    expect(wrapper.find('[data-testid="checkin-calendar"]').exists()).toBe(false)

    wrapper.unmount()
  })
})
