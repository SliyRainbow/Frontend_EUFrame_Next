/**
 * 店铺管理。
 *
 * 钉住：按钮按状态迁移规则出没（经营中可暂停、暂停的可恢复、二者都可关店与调分级、关了只剩查看）；
 * 暂停与关店必须写原因，恢复可空；关店除了原因还要勾选「不能恢复」才能点；调整分级只能换成别的分级；
 * 详情里有资金与处置记录：资金各项（金额与积分）都列出来、链到提现打款台，取不到只在资金区说明、
 * 不影响处置记录；处置记录把状态与分级代码翻成人话；地址栏带 id 直接打开那家店的详情（提现打款台就是这样链过来的）；
 * 抽成比例显示成百分比。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import MerchantsPage from '../../app/pages/admin/commerce/merchants.vue'
import type { AdminMerchant, MerchantEvent, MerchantTier } from '../../app/features/commerce/model/merchantAdmin'
import type { MerchantFunds } from '../../app/features/commerce/model/settlement'
import { ApiError } from '../../app/services/http'

const api = vi.hoisted(() => ({
  fetchAdminMerchants: vi.fn(),
  fetchMerchantTiers: vi.fn(),
  fetchAdminMerchant: vi.fn(),
  fetchMerchantEvents: vi.fn(),
  fetchMerchantFunds: vi.fn(),
  suspendMerchant: vi.fn(),
  reactivateMerchant: vi.fn(),
  closeMerchant: vi.fn(),
  changeMerchantTier: vi.fn()
}))
vi.mock('../../app/features/commerce/api/merchantAdmin', () => api)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

function merchant(overrides: Partial<AdminMerchant> = {}): AdminMerchant {
  return {
    id: '11',
    ownerUserId: '7',
    ownerName: '夜流',
    displayName: '夜流的小铺',
    summary: '手作立牌与徽章',
    avatarUrl: null,
    status: 'ACTIVE',
    tierCode: 'STANDARD',
    tierName: '标准',
    commissionRate: '0.0500',
    ...overrides
  }
}

const TIERS: MerchantTier[] = [
  { code: 'STANDARD', displayName: '标准', commissionRate: '0.0500', description: null },
  { code: 'PREMIUM', displayName: '优选', commissionRate: '0.08', description: '流量扶持' }
]

const FUNDS: MerchantFunds = {
  settledNetAmount: '475.5',
  settledCommissionAmount: '25',
  settledPoints: 800,
  settledOrders: 3,
  pendingAmount: '79.8',
  pendingPoints: 120,
  withdrawingAmount: '200',
  withdrawnAmount: '0',
  availableAmount: '275.5'
}

const EVENTS: MerchantEvent[] = [
  { id: '1', action: 'SUSPEND', fromValue: 'ACTIVE', toValue: 'SUSPENDED', actorUserId: '1', actorName: '管理员甲', reason: '售卖仿冒品', createdAt: '2026-09-29T08:00:00Z' },
  { id: '2', action: 'CHANGE_TIER', fromValue: 'STANDARD', toValue: 'PREMIUM', actorUserId: '2', actorName: null, reason: null, createdAt: '2026-09-30T08:00:00Z' }
]

function pageOf(content: AdminMerchant[]) {
  return { content, totalElements: content.length, totalPages: content.length ? 1 : 0, number: 0, size: 20 }
}

async function typeInto(wrapper: ReturnType<typeof mount>, testid: string, value: string) {
  const field = wrapper.get(`[data-testid="${testid}"]`)
  ;(field.element as HTMLInputElement).value = value
  await field.trigger('input')
}

async function settleAsyncDetail() {
  await vi.dynamicImportSettled()
  await flushPromises()
}

describe('AdminCommerceMerchantsPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of Object.values(api)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    api.fetchAdminMerchants.mockResolvedValue(pageOf([
      merchant(),
      merchant({ id: '12', displayName: '星屑工坊', ownerName: null, ownerUserId: '8', status: 'SUSPENDED' }),
      merchant({ id: '13', displayName: '旧书摊', status: 'CLOSED', tierName: null, tierCode: 'LEGACY', commissionRate: null })
    ]))
    api.fetchMerchantTiers.mockResolvedValue(TIERS)
    api.fetchMerchantFunds.mockResolvedValue(FUNDS)
    api.fetchMerchantEvents.mockResolvedValue(EVENTS)
  })

  it('lists every shop with its owner, status, tier and commission', async () => {
    const wrapper = mount(MerchantsPage, { global })
    await flushPromises()

    expect(api.fetchAdminMerchants).toHaveBeenCalledWith({ status: null, page: 1, size: 20 }, expect.anything())
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(3)
    expect(rows[0]!.text()).toContain('夜流的小铺')
    expect(rows[0]!.get('a[href="/admin/users/7"]').text()).toContain('夜流')
    expect(rows[0]!.get('a[href="/admin/users/7"]').text()).toContain('UID 7')
    expect(rows[0]!.text()).toContain('经营中')
    expect(rows[0]!.text()).toContain('标准')
    expect(rows[0]!.text()).toContain('抽成 5%')
    expect(rows[0]!.get('[data-testid="admin-merchants-orders-11"]').attributes('href')).toBe('/admin/commerce/orders?merchantId=11')
    expect(rows[1]!.text()).toContain('（账号已注销）')
    expect(rows[2]!.text()).toContain('抽成未知')
  })

  it('shows only the actions the status allows', async () => {
    const wrapper = mount(MerchantsPage, { global })
    await flushPromises()

    const has = (action: string, id: string) => wrapper.find(`[data-testid="admin-merchants-${action}-${id}"]`).exists()
    // 经营中：暂停、调分级、关店
    expect([has('suspend', '11'), has('reactivate', '11'), has('tier', '11'), has('close', '11')]).toEqual([true, false, true, true])
    // 暂停的：恢复、调分级、关店
    expect([has('suspend', '12'), has('reactivate', '12'), has('tier', '12'), has('close', '12')]).toEqual([false, true, true, true])
    // 关了：只剩查看
    expect([has('suspend', '13'), has('reactivate', '13'), has('tier', '13'), has('close', '13')]).toEqual([false, false, false, false])
    expect(has('detail', '13')).toBe(true)
  })

  it('suspends only with a reason the owner will read', async () => {
    api.suspendMerchant.mockResolvedValue(merchant({ status: 'SUSPENDED' }))
    const wrapper = mount(MerchantsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-merchants-suspend-11"]').trigger('click')
    expect(wrapper.get('[data-testid="admin-merchants-action-dialog"]').text()).toContain('已付款订单仍须正常发货')
    const confirm = () => wrapper.get('[data-testid="admin-merchants-action-confirm"]')
    expect(confirm().attributes('disabled')).toBeDefined()

    await typeInto(wrapper, 'admin-merchants-reason', '  售卖仿冒品  ')
    expect(confirm().attributes('disabled')).toBeUndefined()
    await confirm().trigger('click')
    await flushPromises()

    expect(api.suspendMerchant).toHaveBeenCalledWith('11', '售卖仿冒品', expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('已暂停「夜流的小铺」')
    expect(api.fetchAdminMerchants).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="admin-merchants-action-dialog"]').exists()).toBe(false)
  })

  it('reactivates without requiring a reason', async () => {
    api.reactivateMerchant.mockResolvedValue(merchant({ id: '12', status: 'ACTIVE' }))
    const wrapper = mount(MerchantsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-merchants-reactivate-12"]').trigger('click')
    expect(wrapper.get('[data-testid="admin-merchants-reason"]').attributes('required')).toBeUndefined()
    await wrapper.get('[data-testid="admin-merchants-action-confirm"]').trigger('click')
    await flushPromises()

    expect(api.reactivateMerchant).toHaveBeenCalledWith('12', null, expect.anything())
  })

  it('closes only with a reason and an explicit acknowledgement that it cannot be undone', async () => {
    api.closeMerchant.mockResolvedValue(merchant({ status: 'CLOSED' }))
    const wrapper = mount(MerchantsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-merchants-close-11"]').trigger('click')
    expect(wrapper.get('[data-testid="admin-merchants-close-warning"]').text()).toContain('关店为终态操作')
    const confirm = () => wrapper.get('[data-testid="admin-merchants-action-confirm"]')

    await typeInto(wrapper, 'admin-merchants-reason', '多次售假')
    // 有原因还不够：不勾「不能恢复」就点不了
    expect(confirm().attributes('disabled')).toBeDefined()

    const ack = wrapper.get('[data-testid="admin-merchants-close-ack"]')
    ;(ack.element as HTMLElement & { checked: boolean }).checked = true
    await ack.trigger('change')
    expect(confirm().attributes('disabled')).toBeUndefined()

    // 原因清空了又点不了
    await typeInto(wrapper, 'admin-merchants-reason', '  ')
    expect(confirm().attributes('disabled')).toBeDefined()
    await typeInto(wrapper, 'admin-merchants-reason', '多次售假')

    await confirm().trigger('click')
    await flushPromises()

    expect(api.closeMerchant).toHaveBeenCalledWith('11', '多次售假', expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('已关闭「夜流的小铺」')
  })

  it('starts the close confirmation unchecked every time it opens', async () => {
    const wrapper = mount(MerchantsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-merchants-close-11"]').trigger('click')
    const ack = wrapper.get('[data-testid="admin-merchants-close-ack"]')
    ;(ack.element as HTMLElement & { checked: boolean }).checked = true
    await ack.trigger('change')
    await wrapper.get('[data-testid="admin-merchants-action-cancel"]').trigger('click')

    await wrapper.get('[data-testid="admin-merchants-close-12"]').trigger('click')
    expect(wrapper.get('[data-testid="admin-merchants-close-ack"]').attributes('checked')).toBeUndefined()
  })

  it('changes the tier only to a different one', async () => {
    api.changeMerchantTier.mockResolvedValue(merchant({ tierCode: 'PREMIUM', tierName: '优选', commissionRate: '0.08' }))
    const wrapper = mount(MerchantsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-merchants-tier-11"]').trigger('click')
    // 当前分级不在选项里：后端对「已经是这个分级」回 400
    expect(wrapper.find('[data-testid="admin-merchants-tier-option-STANDARD"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="admin-merchants-tier-option-PREMIUM"]').text()).toContain('优选 · 抽成 8%')
    expect(wrapper.get('[data-testid="admin-merchants-tier-confirm"]').attributes('disabled')).toBeDefined()

    const select = wrapper.get('[data-testid="admin-merchants-tier-select"]')
    ;(select.element as HTMLElement & { value: string }).value = 'PREMIUM'
    await select.trigger('change')
    await wrapper.get('[data-testid="admin-merchants-tier-confirm"]').trigger('click')
    await flushPromises()

    expect(api.changeMerchantTier).toHaveBeenCalledWith('11', { tierCode: 'PREMIUM', reason: null }, expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('「夜流的小铺」已调整为优选')
  })

  it('shows the history with statuses and tiers in words', async () => {
    const wrapper = mount(MerchantsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-merchants-detail-12"]').trigger('click')
    await settleAsyncDetail()

    expect(api.fetchMerchantEvents).toHaveBeenCalledWith('12', expect.anything())
    const first = wrapper.get('[data-testid="admin-merchants-event-1"]').text()
    expect(first).toContain('暂停经营')
    expect(first).toContain('经营中 → 已暂停')
    expect(first).toContain('管理员甲')
    expect(first).toContain('售卖仿冒品')
    const second = wrapper.get('[data-testid="admin-merchants-event-2"]').text()
    expect(second).toContain('标准 → 优选')
    expect(second).toContain('UID 2')
  })

  it('shows the shop’s funds in the details and links to the payout desk', async () => {
    const wrapper = mount(MerchantsPage, { global })
    await flushPromises()

    expect(wrapper.findComponent({ name: 'AdminMerchantDetailDialog' }).exists()).toBe(false)
    expect(api.fetchMerchantFunds).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="admin-merchants-detail-11"]').trigger('click')
    await settleAsyncDetail()

    expect(wrapper.findComponent({ name: 'AdminMerchantDetailDialog' }).exists()).toBe(true)
    expect(api.fetchMerchantFunds).toHaveBeenCalledWith('11', expect.anything())
    // 列表里已经有这家店：详情不再取一遍
    expect(api.fetchAdminMerchant).not.toHaveBeenCalled()
    expect(useRouter().replace).toHaveBeenLastCalledWith({ query: { id: '11' } })
    const detail = wrapper.get('[data-testid="admin-merchant-detail"]')
    expect(detail.attributes('aria-label')).toBe('「夜流的小铺」')
    expect(wrapper.get('[data-testid="admin-merchant-funds-available"]').text()).toBe('¥275.50')
    expect(wrapper.get('[data-testid="admin-merchant-funds-withdrawing"]').text()).toBe('¥200.00')
    expect(wrapper.get('[data-testid="admin-merchant-funds-withdrawn"]').text()).toBe('¥0.00')
    expect(wrapper.get('[data-testid="admin-merchant-funds-settled"]').text()).toContain('¥475.50')
    expect(wrapper.get('[data-testid="admin-merchant-funds-settled"]').text()).toContain('共 3 单')
    expect(wrapper.get('[data-testid="admin-merchant-funds-commission"]').text()).toBe('¥25.00')
    expect(wrapper.get('[data-testid="admin-merchant-funds-pending"]').text()).toBe('¥79.80 · 120 积分')
    expect(wrapper.get('[data-testid="admin-merchant-funds-points"]').text()).toBe('800 积分')
    expect(wrapper.get('[data-testid="admin-merchant-funds-desk"]').attributes('href')).toBe('/admin/commerce/withdrawals')

    await wrapper.get('[data-testid="admin-merchant-detail-close"]').trigger('click')
    expect(wrapper.find('[data-testid="admin-merchant-detail"]').exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'AdminMerchantDetailDialog' }).exists()).toBe(true)
    expect(useRouter().replace).toHaveBeenLastCalledWith({ query: { id: undefined } })

    await wrapper.get('[data-testid="admin-merchants-detail-12"]').trigger('click')
    await flushPromises()
    expect(api.fetchMerchantFunds).toHaveBeenLastCalledWith('12', expect.anything())
    expect(wrapper.get('[data-testid="admin-merchant-detail"]').attributes('aria-label')).toBe('「星屑工坊」')
  })

  it('reports a funds failure only in the funds area and still shows the history', async () => {
    const failure = new ApiError(500, 'boom', 'api.commerce.fetchMerchantFunds')
    api.fetchMerchantFunds.mockRejectedValue(failure)
    const wrapper = mount(MerchantsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-merchants-detail-12"]').trigger('click')
    await settleAsyncDetail()

    expect(wrapper.get('[data-testid="admin-merchant-funds-failed"]').text()).toContain('资金加载失败')
    expect(failure.silent).toBe(true)
    expect(feedback.error).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="admin-merchants-event-1"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-merchant-history-failed"]').exists()).toBe(false)
  })

  it('opens a shop’s details straight from the address bar, fetching the shop it does not have', async () => {
    setMockRoute({ path: '/admin/commerce/merchants', query: { id: '99' } })
    api.fetchAdminMerchant.mockResolvedValue(merchant({ id: '99', displayName: '远方的店', status: 'SUSPENDED', ownerName: '阿远' }))
    const wrapper = mount(MerchantsPage, { global })
    await settleAsyncDetail()

    expect(api.fetchAdminMerchant).toHaveBeenCalledWith('99', expect.anything())
    expect(api.fetchMerchantFunds).toHaveBeenCalledWith('99', expect.anything())
    expect(api.fetchMerchantEvents).toHaveBeenCalledWith('99', expect.anything())
    expect(wrapper.get('[data-testid="admin-merchant-detail"]').attributes('aria-label')).toBe('「远方的店」')
    const summary = wrapper.get('[data-testid="admin-merchant-detail-summary"]').text()
    expect(summary).toContain('已暂停')
    expect(summary).toContain('店主 阿远')
    expect(wrapper.get('[data-testid="admin-merchant-funds-available"]').text()).toBe('¥275.50')
  })

  it('still shows the funds and history when the shop itself cannot be loaded', async () => {
    setMockRoute({ path: '/admin/commerce/merchants', query: { id: '99' } })
    api.fetchAdminMerchant.mockRejectedValue(new ApiError(404, '店铺不存在', 'api.commerce.fetchAdminMerchant'))
    const wrapper = mount(MerchantsPage, { global })
    await settleAsyncDetail()

    expect(wrapper.get('[data-testid="admin-merchant-detail"]').attributes('aria-label')).toBe('店铺 #99')
    expect(wrapper.find('[data-testid="admin-merchant-detail-shop-failed"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-merchant-funds-available"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-merchants-event-1"]').exists()).toBe(true)
  })

  it('ignores an id in the address bar that is not a shop id', async () => {
    setMockRoute({ path: '/admin/commerce/merchants', query: { id: 'abc' } })
    const wrapper = mount(MerchantsPage, { global })
    await flushPromises()

    expect(wrapper.findComponent({ name: 'AdminMerchantDetailDialog' }).exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-merchant-detail"]').exists()).toBe(false)
    expect(api.fetchMerchantFunds).not.toHaveBeenCalled()
  })

  it('filters by status from the first page', async () => {
    const wrapper = mount(MerchantsPage, { global })
    await flushPromises()

    await wrapper.findAll('[data-testid="admin-merchants-toolbar"] [role="tab"]')[2]!.trigger('click')
    await flushPromises()

    expect(api.fetchAdminMerchants).toHaveBeenLastCalledWith({ status: 'SUSPENDED', page: 1, size: 20 }, expect.anything())
  })
})
