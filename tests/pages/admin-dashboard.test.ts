/**
 * 仪表盘上的商城待办（只给管理员）。
 *
 * 钉住：待平台裁定的售后、结果不明的退款、排队等打款的提现各用列表接口取 1 条拿总数；有几件写几件、没有就说没有；
 * 取不到就退回入口说明、不弹错误（增强信息不拖累仪表盘）；编辑看不到这三个入口，也不去查。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import { ref } from 'vue'
import DashboardPage from '../../app/pages/admin/index.vue'
import { ApiError } from '../../app/services/http'

const session = vi.hoisted(() => ({ administrator: true }))
const sessionKey = ref('admin:1')
vi.mock('../../app/composables/auth/useAuthSession', async () => {
  const { ref } = await import('vue')
  return { useAuthSession: () => ({ isAdministrator: ref(session.administrator), sessionKey }) }
})

const dashboard = vi.hoisted(() => ({ load: vi.fn() }))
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
      lastUpdated: ref(null),
      load: dashboard.load
    })
  }
})

const afterSaleApi = vi.hoisted(() => ({
  fetchAdminAfterSales: vi.fn(),
  fetchAdminAfterSale: vi.fn(),
  upholdAfterSale: vi.fn(),
  denyAfterSale: vi.fn(),
  retryAfterSaleRefund: vi.fn()
}))
vi.mock('../../app/features/commerce/api/after-sale-admin', () => afterSaleApi)

const refundApi = vi.hoisted(() => ({
  fetchAdminRefunds: vi.fn(),
  resolveRefund: vi.fn(),
  returnUnappliedPayment: vi.fn()
}))
vi.mock('../../app/features/commerce/api/refund-admin', () => refundApi)

const withdrawalApi = vi.hoisted(() => ({
  fetchAdminWithdrawals: vi.fn(),
  startWithdrawalPayout: vi.fn(),
  markWithdrawalPaid: vi.fn(),
  rejectWithdrawal: vi.fn(),
  isWithdrawalStale: vi.fn()
}))
vi.mock('../../app/features/commerce/api/withdrawal-admin', () => withdrawalApi)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

function total(count: number) {
  return { content: [], totalElements: count, totalPages: count, number: 0, size: 1 }
}

describe('AdminDashboardPage · shop to-dos', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    session.administrator = true
    sessionKey.value = 'admin:1'
    for (const mock of [...Object.values(afterSaleApi), ...Object.values(refundApi), ...Object.values(withdrawalApi), dashboard.load]) {
      mock.mockReset()
    }
    for (const spy of Object.values(feedback)) spy.mockClear()
    afterSaleApi.fetchAdminAfterSales.mockResolvedValue(total(3))
    refundApi.fetchAdminRefunds.mockResolvedValue(total(0))
    withdrawalApi.fetchAdminWithdrawals.mockResolvedValue(total(2))
  })

  it('counts the escalated after-sales, the unknown refunds and the queued withdrawals with one-row queries', async () => {
    const wrapper = mount(DashboardPage, { global })
    await flushPromises()

    expect(afterSaleApi.fetchAdminAfterSales).toHaveBeenCalledWith({ status: 'ESCALATED', page: 1, size: 1 }, expect.anything())
    expect(refundApi.fetchAdminRefunds).toHaveBeenCalledWith({ status: 'UNKNOWN', page: 1, size: 1 }, expect.anything())
    expect(withdrawalApi.fetchAdminWithdrawals).toHaveBeenCalledWith({ status: 'REQUESTED', page: 1, size: 1 }, expect.anything())
    expect(wrapper.get('a[href="/admin/commerce/after-sales"]').text()).toContain('3 件售后等平台裁定')
    expect(wrapper.get('a[href="/admin/commerce/refunds"]').text()).toContain('没有结果不明的退款')
    expect(wrapper.get('a[href="/admin/commerce/withdrawals"]').text()).toContain('提现打款')
    expect(wrapper.get('a[href="/admin/commerce/withdrawals"]').text()).toContain('2 笔提现排队等打款')
  })

  it('says so when no withdrawal is waiting, and falls back to the entry description without an error when the count fails', async () => {
    withdrawalApi.fetchAdminWithdrawals.mockResolvedValue(total(0))
    const clear = mount(DashboardPage, { global })
    await flushPromises()
    expect(clear.get('a[href="/admin/commerce/withdrawals"]').text()).toContain('没有排队等打款的提现')

    const failure = new ApiError(500, 'boom', null, 'api.commerce.fetchAdminWithdrawals')
    withdrawalApi.fetchAdminWithdrawals.mockRejectedValue(failure)
    const failed = mount(DashboardPage, { global })
    await flushPromises()

    expect(failed.get('a[href="/admin/commerce/withdrawals"]').text()).toContain('给店铺人工打款，登记流水号或驳回')
    expect(failure.silent).toBe(true)
    expect(feedback.error).not.toHaveBeenCalled()
  })

  it('falls back to the entry description without an error toast when a count cannot be loaded', async () => {
    const failure = new ApiError(500, 'boom', null, 'api.commerce.fetchAdminRefunds')
    refundApi.fetchAdminRefunds.mockRejectedValue(failure)
    const wrapper = mount(DashboardPage, { global })
    await flushPromises()

    expect(wrapper.get('a[href="/admin/commerce/refunds"]').text()).toContain('核对结果不明、没退成的退款')
    expect(failure.silent).toBe(true)
    expect(feedback.error).not.toHaveBeenCalled()
  })

  it('shows editors neither the entries nor the queries behind them', async () => {
    session.administrator = false
    const wrapper = mount(DashboardPage, { global })
    await flushPromises()

    expect(afterSaleApi.fetchAdminAfterSales).not.toHaveBeenCalled()
    expect(refundApi.fetchAdminRefunds).not.toHaveBeenCalled()
    expect(withdrawalApi.fetchAdminWithdrawals).not.toHaveBeenCalled()
    expect(wrapper.find('a[href="/admin/commerce/after-sales"]').exists()).toBe(false)
    expect(wrapper.find('a[href="/admin/commerce/refunds"]').exists()).toBe(false)
    expect(wrapper.find('a[href="/admin/commerce/withdrawals"]').exists()).toBe(false)
  })

  it('discards previous account commerce counts after a session change', async () => {
    let resolve!: (value: ReturnType<typeof total>) => void
    afterSaleApi.fetchAdminAfterSales.mockReturnValue(new Promise(res => { resolve = res }))
    const wrapper = mount(DashboardPage, { global })
    await flushPromises()
    sessionKey.value = 'admin:2'
    resolve(total(99))
    await flushPromises()
    expect(afterSaleApi.fetchAdminAfterSales.mock.calls[0]![1].signal.aborted).toBe(true)
    expect(wrapper.get('a[href="/admin/commerce/after-sales"]').text()).not.toContain('99')
    wrapper.unmount()
  })
})
