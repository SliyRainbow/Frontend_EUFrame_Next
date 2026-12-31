/**
 * 仪表盘全站待办调度与快捷入口测试。
 *
 * 钉住：通过单次聚合接口 `fetchAdminDashboardBadges` 获取全部待办计数（消除原先售后、退款、提现的独立列表扇出请求）；
 * 管理员可查看包含版主申请、入驻与商品待审、售后裁定、退款核对、提现打款在内的全部 9 张待办调度卡；
 * 审核员仅展示职责范围内的 4 张内容/社区/举报待办卡，不渲染任何商城与资金入口；
 * 聚合角标接口异常时静默回退且不弹出全局错误提示，账号切换时立即清空旧会话计数。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtAppMock } from '#imports'
import { computed, ref } from 'vue'
import DashboardPage from '../../app/pages/admin/index.vue'
import { ApiError } from '../../app/services/http'

const session = vi.hoisted(() => ({ administrator: true }))
const sessionKey = ref('admin:1')
vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => ({
    isAdministrator: computed(() => session.administrator),
    isBackoffice: ref(true),
    sessionKey
  })
}))

const dashboard = vi.hoisted(() => ({ load: vi.fn(async () => {}) }))
vi.mock('../../app/composables/admin/useAdminDashboard', async () => {
  const { ref } = await import('vue')
  return {
    useAdminDashboard: () => ({
      stats: ref({
        totalUsers: 10, totalContents: 4, pendingReviews: 1, publishedContents: 3,
        rejectedContents: 0, draftContents: 0, archivedContents: 0
      }),
      pendingContents: ref([]),
      recentUsers: ref([]),
      pending: ref(false),
      error: ref(null),
      queueFailed: ref(false),
      lastUpdated: ref(null),
      load: dashboard.load
    })
  }
})

const badgesApi = vi.hoisted(() => ({
  fetchAdminDashboardBadges: vi.fn(),
  fetchAdminDashboardStats: vi.fn()
}))
vi.mock('../../app/features/system/api/adminDashboard', () => badgesApi)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="typeof to === \'string\' ? to : to.path"><slot /></a>' }
  }
}

function badgesPayload(overrides: Record<string, number> = {}) {
  return {
    content: 1,
    forumTopics: 2,
    comments: 0,
    openReports: 1,
    moderatorApplications: 1,
    merchantApplications: 1,
    products: 2,
    afterSales: 3,
    refunds: 0,
    withdrawals: 2,
    ...overrides
  }
}

describe('AdminDashboardPage · aggregated domain to-dos', () => {
  beforeEach(() => {
    resetNuxtAppMock()
    session.administrator = true
    sessionKey.value = 'admin:1'
    dashboard.load.mockReset().mockResolvedValue(undefined)
    badgesApi.fetchAdminDashboardBadges.mockReset().mockResolvedValue(badgesPayload())
    for (const spy of Object.values(feedback)) spy.mockClear()
  })

  it('renders escalated after-sales, unknown refunds, and queued withdrawals from the single aggregated badges payload', async () => {
    const wrapper = mount(DashboardPage, { global })
    await flushPromises()

    expect(badgesApi.fetchAdminDashboardBadges).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-testid="admin-dashboard-todo-afterSales"]').text()).toContain('3 件售后待平台裁定')
    expect(wrapper.get('[data-testid="admin-dashboard-todo-refunds"]').text()).toContain('当前已全部处理完毕')
    expect(wrapper.get('[data-testid="admin-dashboard-todo-withdrawals"]').text()).toContain('2 笔提现申请待打款')
    expect(wrapper.get('[data-testid="admin-dashboard-todo-moderatorApps"]').attributes('href')).toBe('/admin/forum/moderators')
    wrapper.unmount()
  })

  it('falls back silently to zero counts without an error toast when the aggregated badges request fails', async () => {
    const failure = new ApiError(500, 'boom', 'api.admin.fetchDashboardStats')
    badgesApi.fetchAdminDashboardBadges.mockRejectedValueOnce(failure)
    const wrapper = mount(DashboardPage, { global })
    await flushPromises()

    expect(failure.silent).toBe(true)
    expect(feedback.error).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="admin-dashboard-todo-withdrawals"]').text()).toContain('0')
    wrapper.unmount()
  })

  it('shows editors only the four content/community/report todo cards and hides commerce entries', async () => {
    session.administrator = false
    const wrapper = mount(DashboardPage, { global })
    await flushPromises()

    expect(wrapper.find('a[href="/admin/commerce/after-sales"]').exists()).toBe(false)
    expect(wrapper.find('a[href="/admin/commerce/refunds"]').exists()).toBe(false)
    expect(wrapper.find('a[href="/admin/commerce/withdrawals"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid^="admin-dashboard-todo-"]').map(el => el.attributes('data-testid'))).toEqual([
      'admin-dashboard-todo-works',
      'admin-dashboard-todo-topics',
      'admin-dashboard-todo-comments',
      'admin-dashboard-todo-reports'
    ])
    wrapper.unmount()
  })

  it('exposes all nine domain todo dispatch cards to administrators', async () => {
    const wrapper = mount(DashboardPage, { global })
    await flushPromises()

    expect(wrapper.findAll('[data-testid^="admin-dashboard-todo-"]').map(el => el.attributes('data-testid'))).toEqual([
      'admin-dashboard-todo-works',
      'admin-dashboard-todo-topics',
      'admin-dashboard-todo-comments',
      'admin-dashboard-todo-reports',
      'admin-dashboard-todo-moderatorApps',
      'admin-dashboard-todo-commerceSupply',
      'admin-dashboard-todo-afterSales',
      'admin-dashboard-todo-refunds',
      'admin-dashboard-todo-withdrawals'
    ])
    wrapper.unmount()
  })

  it('discards previous account badge counts after a session change', async () => {
    let resolveBadges!: (value: ReturnType<typeof badgesPayload>) => void
    badgesApi.fetchAdminDashboardBadges.mockReturnValue(new Promise((res) => { resolveBadges = res }))
    const wrapper = mount(DashboardPage, { global })
    await flushPromises()

    sessionKey.value = 'admin:2'
    resolveBadges(badgesPayload({ afterSales: 99 }))
    await flushPromises()

    expect(badgesApi.fetchAdminDashboardBadges.mock.calls[0]![0].signal.aborted).toBe(true)
    expect(wrapper.get('[data-testid="admin-dashboard-todo-afterSales"]').text()).not.toContain('99')
    wrapper.unmount()
  })
})
