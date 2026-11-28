import { apiProblem } from '../fixtures/api-problem'
/**
 * 提现打款台。
 *
 * 钉住：默认看排队中的，栏目与页码写进地址栏、也从地址栏恢复；每行只给 `withdrawalAdminState` 允许的操作——
 * 排队中的「开始打款 / 驳回」，我认领的「继续打款」，别人认领的只写谁在打款、没有操作；
 * 开始打款先二次确认（店主不能再撤回、只有你能登记或驳回），确认后才认领并显示完整账号（可复制）、核对店铺资金；
 * 完整账号只在弹窗里，关掉即清空、不进地址栏与本地存储；登记流水号与驳回原因都必填、去掉首尾空白再发；
 * 409（别人先认领、已经办结）提示后关掉弹窗并重拉，别的失败留在原处可以再试。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import WithdrawalsPage from '../../app/pages/admin/commerce/withdrawals.vue'
import type { AdminWithdrawal, MerchantFunds, WithdrawalPayout } from '../../app/features/commerce/model/settlement'
import { ApiError } from '../../app/services/http'
import { ref } from 'vue'

const sessionKey = ref('admin-1')

const withdrawalApi = vi.hoisted(() => ({
  fetchAdminWithdrawals: vi.fn(),
  startWithdrawalPayout: vi.fn(),
  markWithdrawalPaid: vi.fn(),
  rejectWithdrawal: vi.fn()
}))
// isWithdrawalStale 用真的：409 / 404 算不算「页面过时了」正是要钉住的行为
vi.mock('../../app/features/commerce/api/withdrawal-admin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../app/features/commerce/api/withdrawal-admin')>()),
  ...withdrawalApi
}))

const merchantApi = vi.hoisted(() => ({ fetchMerchantFunds: vi.fn() }))
vi.mock('../../app/features/commerce/api/merchant-admin', () => merchantApi)

const session = vi.hoisted(() => ({ userId: '1' as string | null }))
vi.mock('../../app/composables/auth/useAuthSession', async () => {
  const { ref } = await import('vue')
  return { useAuthSession: () => ({ sessionKey, currentUser: ref(session.userId === null ? null : { id: session.userId }) }) }
})

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

// Teleport 打桩后弹层内容渲染在 wrapper 内，才能用 data-testid 查询
const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

const ACCOUNT_NO = '13800006789'

function withdrawal(overrides: Partial<AdminWithdrawal> = {}): AdminWithdrawal {
  return {
    id: '7001',
    withdrawalNo: 'WD20261003080000abcd',
    merchantId: '11',
    merchantName: '夜流的小铺',
    amount: '275.5',
    status: 'REQUESTED',
    payoutMethod: 'ALIPAY',
    accountMask: '**** 6789',
    bankName: null,
    requestedAt: '2026-10-03T08:00:00Z',
    handledBy: null,
    processingAt: null,
    closedAt: null,
    paymentReference: null,
    rejectReason: null,
    ...overrides
  }
}

/** 我（管理员 1）认领的、正在打款。 */
function mine(overrides: Partial<AdminWithdrawal> = {}): AdminWithdrawal {
  return withdrawal({ status: 'PROCESSING', handledBy: '1', processingAt: '2026-10-03T09:00:00Z', ...overrides })
}

function payoutOf(target: AdminWithdrawal): WithdrawalPayout {
  return { withdrawal: target, holderName: '张三', accountNo: ACCOUNT_NO }
}

const FUNDS: MerchantFunds = {
  settledNetAmount: '475.5',
  settledCommissionAmount: '25',
  settledPoints: 800,
  settledOrders: 3,
  pendingAmount: '79.8',
  pendingPoints: 0,
  withdrawingAmount: '275.50',
  withdrawnAmount: '0',
  availableAmount: '200'
}

function pageOf(content: AdminWithdrawal[], extra: Record<string, number> = {}) {
  return { content, totalElements: content.length, totalPages: content.length ? 1 : 0, number: 0, size: 20, ...extra }
}

function conflict(messageKey: string, message: string, code = 409) {
  return new ApiError(code, message, messageKey, apiProblem(code, messageKey, message))
}

async function typeInto(wrapper: ReturnType<typeof mount>, testid: string, value: string) {
  const field = wrapper.get(`[data-testid="${testid}"]`)
  ;(field.element as HTMLInputElement).value = value
  await field.trigger('input')
}

async function click(wrapper: ReturnType<typeof mount>, testid: string) {
  await wrapper.get(`[data-testid="${testid}"]`).trigger('click')
  await flushPromises()
}

async function mountOn(status: string | null, rows: AdminWithdrawal[]) {
  if (status) setMockRoute({ path: '/admin/commerce/withdrawals', query: { status } })
  withdrawalApi.fetchAdminWithdrawals.mockResolvedValue(pageOf(rows))
  const wrapper = mount(WithdrawalsPage, { global })
  await flushPromises()
  return wrapper
}

function storedEverywhere(): string {
  const values: string[] = []
  for (const storage of [localStorage, sessionStorage]) {
    for (let index = 0; index < storage.length; index += 1) values.push(storage.getItem(storage.key(index)!) ?? '')
  }
  return values.join('\n')
}

describe('AdminCommerceWithdrawalsPage', () => {
  it('discards a full payout account arriving after the administrator session changes', async () => {
    let finish!: (value: WithdrawalPayout) => void
    withdrawalApi.startWithdrawalPayout.mockReturnValue(new Promise(resolve => { finish = resolve }))
    const wrapper = await mountOn('PROCESSING', [mine()])
    await click(wrapper, 'admin-withdrawals-continue-7001')
    const loads = withdrawalApi.fetchAdminWithdrawals.mock.calls.length
    sessionKey.value = `${sessionKey.value}-next`
    finish(payoutOf(mine()))
    await flushPromises()
    expect(wrapper.text()).not.toContain(ACCOUNT_NO)
    expect(withdrawalApi.fetchAdminWithdrawals).toHaveBeenCalledTimes(loads)
    expect(merchantApi.fetchMerchantFunds).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="admin-withdrawal-payout-dialog"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('does not reload withdrawals or announce an old rejection after logout', async () => {
    let finish!: (value: AdminWithdrawal) => void
    withdrawalApi.rejectWithdrawal.mockReturnValue(new Promise(resolve => { finish = resolve }))
    const wrapper = await mountOn(null, [withdrawal()])
    await click(wrapper, 'admin-withdrawals-reject-7001')
    await typeInto(wrapper, 'admin-withdrawals-reject-reason', '核对不符')
    await click(wrapper, 'admin-withdrawals-reject-confirm')
    sessionKey.value = `${sessionKey.value}-next`
    const loads = withdrawalApi.fetchAdminWithdrawals.mock.calls.length
    finish(withdrawal({ status: 'REJECTED' }))
    await flushPromises()
    expect(feedback.success).not.toHaveBeenCalled()
    expect(withdrawalApi.fetchAdminWithdrawals).toHaveBeenCalledTimes(loads)
    wrapper.unmount()
  })

  beforeEach(() => {
    resetNuxtImportMocks()
    session.userId = '1'
    for (const mock of [...Object.values(withdrawalApi), ...Object.values(merchantApi)]) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    withdrawalApi.fetchAdminWithdrawals.mockResolvedValue(pageOf([withdrawal()]))
    merchantApi.fetchMerchantFunds.mockResolvedValue(FUNDS)
  })

  it('opens on the queued withdrawals with the account masked and the shop linked to its details', async () => {
    const wrapper = await mountOn(null, [
      withdrawal(),
      withdrawal({ id: '7002', merchantId: '12', merchantName: null, payoutMethod: 'BANK_CARD', accountMask: '**** 1234', bankName: '招商银行深圳分行' })
    ])

    expect(withdrawalApi.fetchAdminWithdrawals).toHaveBeenCalledWith({ status: 'REQUESTED', page: 1, size: 20 }, expect.anything())
    const rows = wrapper.findAll('tbody tr')
    expect(rows[0]!.text()).toContain('WD20261003080000abcd')
    expect(rows[0]!.text()).toContain('¥275.50')
    expect(rows[0]!.text()).toContain('支付宝 · **** 6789')
    expect(rows[0]!.get('[data-testid="admin-withdrawals-merchant-7001"]').attributes('href')).toBe('/admin/commerce/merchants?id=11')
    expect(rows[1]!.text()).toContain('银行卡 · **** 1234')
    expect(rows[1]!.text()).toContain('招商银行深圳分行')
    expect(rows[1]!.get('[data-testid="admin-withdrawals-merchant-7002"]').text()).toBe('店铺 #12')
    // 还在排队的：没有经办人、没有办结时间，不摆空列
    const header = wrapper.get('thead').text()
    expect(header).not.toContain('经办人')
    expect(header).not.toContain('认领 / 办结时间')
    expect(wrapper.find('[data-testid="admin-withdrawals-start-7001"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-withdrawals-reject-7001"]').exists()).toBe(true)
  })

  it('switches status from the first page and keeps the status and page in the address bar', async () => {
    const wrapper = await mountOn(null, [withdrawal()])

    withdrawalApi.fetchAdminWithdrawals.mockResolvedValue(pageOf([mine()], { totalPages: 3, totalElements: 41 }))
    const tabs = wrapper.get('[data-testid="admin-withdrawals-toolbar"] md-tabs')
    ;(tabs.element as HTMLElement & { activeTabIndex: number }).activeTabIndex = 1
    await tabs.trigger('change')
    await flushPromises()

    expect(withdrawalApi.fetchAdminWithdrawals).toHaveBeenLastCalledWith({ status: 'PROCESSING', page: 1, size: 20 }, expect.anything())
    expect(useRouter().replace).toHaveBeenLastCalledWith({ query: { status: 'PROCESSING', page: undefined } })

    const next = wrapper.findAll('md-outlined-button').find((button) => button.text().includes('下一页'))!
    await next.trigger('click')
    await flushPromises()

    expect(withdrawalApi.fetchAdminWithdrawals).toHaveBeenLastCalledWith({ status: 'PROCESSING', page: 2, size: 20 }, expect.anything())
    expect(useRouter().replace).toHaveBeenLastCalledWith({ query: { status: 'PROCESSING', page: '2' } })
  })

  it('restores the status and page from the address bar and shows how finished withdrawals ended', async () => {
    setMockRoute({ path: '/admin/commerce/withdrawals', query: { status: 'paid', page: '2' } })
    withdrawalApi.fetchAdminWithdrawals.mockResolvedValue(pageOf([
      mine({ status: 'PAID', closedAt: '2026-10-03T10:00:00Z', paymentReference: '2026100322001' }),
      mine({ id: '7002', status: 'PAID', handledBy: '2', closedAt: '2026-10-03T10:00:00Z', paymentReference: 'NOTE-2' })
    ], { totalPages: 2, totalElements: 22 }))
    const wrapper = mount(WithdrawalsPage, { global })
    await flushPromises()

    expect(withdrawalApi.fetchAdminWithdrawals).toHaveBeenCalledWith({ status: 'PAID', page: 2, size: 20 }, expect.anything())
    const rows = wrapper.findAll('tbody tr')
    expect(rows[0]!.text()).toContain('开始打款 ')
    expect(rows[0]!.text()).toContain('已打款 ')
    // 经办人：自己的标出来
    expect(rows[0]!.get('[data-testid="admin-withdrawals-handler-7001"]').text()).toBe('UID 1（你）')
    expect(rows[0]!.get('[data-testid="admin-withdrawals-handler-7001"]').attributes('href')).toBe('/admin/users/1')
    expect(rows[1]!.get('[data-testid="admin-withdrawals-handler-7002"]').text()).toBe('UID 2')
    // 流水号是拿去核账的：可复制
    expect(rows[0]!.get('[data-testid="admin-withdrawals-reference-7001"]').text()).toContain('2026100322001')
    expect(rows[0]!.find('[data-testid="admin-withdrawals-reference-7001-copy"]').exists()).toBe(true)
    // 办结的没有操作
    expect(wrapper.get('thead').text()).not.toContain('操作')
    expect(wrapper.findAll('tbody md-text-button')).toHaveLength(0)
  })

  it('falls back to the last page when the page it was on has emptied, and to the first when the tab is empty', async () => {
    setMockRoute({ path: '/admin/commerce/withdrawals', query: { status: 'PROCESSING', page: '2' } })
    withdrawalApi.fetchAdminWithdrawals
      .mockResolvedValueOnce(pageOf([], { totalPages: 1, totalElements: 20 }))
      .mockResolvedValueOnce(pageOf([mine()], { totalPages: 1, totalElements: 20 }))
    const wrapper = mount(WithdrawalsPage, { global })
    await flushPromises()

    expect(withdrawalApi.fetchAdminWithdrawals).toHaveBeenNthCalledWith(1, { status: 'PROCESSING', page: 2, size: 20 }, expect.anything())
    expect(withdrawalApi.fetchAdminWithdrawals).toHaveBeenNthCalledWith(2, { status: 'PROCESSING', page: 1, size: 20 }, expect.anything())
    expect(useRouter().replace).toHaveBeenLastCalledWith({ query: { status: 'PROCESSING', page: undefined } })
    expect(wrapper.find('[data-testid="admin-withdrawals-continue-7001"]').exists()).toBe(true)

    resetNuxtImportMocks()
    setMockRoute({ path: '/admin/commerce/withdrawals', query: { page: '3' } })
    withdrawalApi.fetchAdminWithdrawals.mockReset().mockResolvedValue(pageOf([]))
    const empty = mount(WithdrawalsPage, { global })
    await flushPromises()

    // 整栏都空了：不再多查一次，地址栏回到第一页
    expect(withdrawalApi.fetchAdminWithdrawals).toHaveBeenCalledTimes(1)
    expect(useRouter().replace).toHaveBeenLastCalledWith({ query: { status: undefined, page: undefined } })
    expect(empty.get('[data-testid="admin-withdrawals-table"]').text()).toContain('暂无待打款的提现申请')
  })

  it('shows the reason of a rejected withdrawal', async () => {
    const wrapper = await mountOn('REJECTED', [
      withdrawal({ status: 'REJECTED', handledBy: '2', closedAt: '2026-10-03T10:00:00Z', rejectReason: '户名与实名不符' })
    ])

    expect(withdrawalApi.fetchAdminWithdrawals).toHaveBeenCalledWith({ status: 'REJECTED', page: 1, size: 20 }, expect.anything())
    expect(wrapper.get('thead').text()).toContain('驳回原因')
    expect(wrapper.get('[data-testid="admin-withdrawals-reject-reason-7001"]').text()).toBe('户名与实名不符')
    expect(wrapper.get('tbody tr').text()).toContain('已驳回 ')
  })

  it('offers continue only on my own claim and nothing on a withdrawal another admin is paying out', async () => {
    const wrapper = await mountOn('PROCESSING', [mine(), mine({ id: '7002', handledBy: '2' })])

    expect(wrapper.find('[data-testid="admin-withdrawals-continue-7001"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-withdrawals-start-7001"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-withdrawals-reject-7001"]').exists()).toBe(false)

    const theirs = wrapper.findAll('tbody tr')[1]!
    // 钱转没转只有经办人知道：别人认领的这里什么都不能做
    expect(theirs.findAll('md-text-button')).toHaveLength(0)
    expect(theirs.get('[data-testid="admin-withdrawals-taken-7002"]').text()).toContain('管理员 #2 正在打款（开始于 ')
  })

  it('treats every claim as someone else’s when no admin is signed in', async () => {
    session.userId = null
    const wrapper = await mountOn('PROCESSING', [mine()])

    expect(wrapper.find('[data-testid="admin-withdrawals-continue-7001"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="admin-withdrawals-taken-7001"]').text()).toContain('管理员 #1 正在打款')
  })

  it('confirms before claiming, then shows the full account to copy and checks the shop’s funds', async () => {
    withdrawalApi.startWithdrawalPayout.mockResolvedValue(payoutOf(mine()))
    const wrapper = await mountOn(null, [withdrawal()])

    await click(wrapper, 'admin-withdrawals-start-7001')
    // 二次确认：还没取账户，先说清这一步之后由你负责到底
    expect(withdrawalApi.startWithdrawalPayout).not.toHaveBeenCalled()
    const warning = wrapper.get('[data-testid="admin-withdrawal-payout-warning"]').text()
    expect(warning).toContain('店主无法撤回')
    expect(warning).toContain('仅限经办人本人登记打款结果或驳回')
    expect(wrapper.get('[data-testid="admin-withdrawal-payout-dialog"]').text()).not.toContain(ACCOUNT_NO)

    await click(wrapper, 'admin-withdrawal-payout-claim')

    expect(withdrawalApi.startWithdrawalPayout).toHaveBeenCalledWith('7001', expect.anything())
    expect(wrapper.get('[data-testid="admin-withdrawal-payout-holder"]').text()).toBe('张三')
    expect(wrapper.get('[data-testid="admin-withdrawal-payout-account"]').text()).toContain(ACCOUNT_NO)
    expect(wrapper.find('[data-testid="admin-withdrawal-payout-account-copy"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="admin-withdrawal-payout-amount"]').text()).toBe('¥275.50')
    expect(wrapper.get('[data-testid="admin-withdrawal-payout-details"]').text()).toContain('夜流的小铺')
    // 核对：同一家店的可提现与提现中，提现中正好是这一笔
    expect(merchantApi.fetchMerchantFunds).toHaveBeenCalledWith('11', expect.anything())
    expect(wrapper.get('[data-testid="admin-withdrawal-payout-available"]').text()).toBe('¥200.00')
    expect(wrapper.get('[data-testid="admin-withdrawal-payout-withdrawing"]').text()).toBe('¥275.50')
    expect(wrapper.find('[data-testid="admin-withdrawal-payout-funds-mismatch"]').exists()).toBe(false)
    // 认领已经生效：列表重拉（它离开了排队中）
    expect(withdrawalApi.fetchAdminWithdrawals).toHaveBeenCalledTimes(2)
    // 完整账号不进地址栏、不进本地存储
    expect(JSON.stringify(vi.mocked(useRouter().replace).mock.calls)).not.toContain(ACCOUNT_NO)
    expect(storedEverywhere()).not.toContain(ACCOUNT_NO)
  })

  it('copies the full account number', async () => {
    const writeText = vi.fn(async () => undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    withdrawalApi.startWithdrawalPayout.mockResolvedValue(payoutOf(mine()))
    const wrapper = await mountOn('PROCESSING', [mine()])

    await click(wrapper, 'admin-withdrawals-continue-7001')
    await click(wrapper, 'admin-withdrawal-payout-account-copy')

    expect(writeText).toHaveBeenCalledWith(ACCOUNT_NO)
    // 提示里只有「复制了什么」，不复述账号本身
    expect(feedback.success).toHaveBeenCalledWith('已复制完整账号')
  })

  it('goes back to the confirmation when the claim fails for a reason other than a stale page', async () => {
    const offline = new ApiError(0, 'Failed to fetch', 'api.commerce.startWithdrawalPayout')
    withdrawalApi.startWithdrawalPayout.mockRejectedValue(offline)
    const wrapper = await mountOn(null, [withdrawal()])

    await click(wrapper, 'admin-withdrawals-start-7001')
    await click(wrapper, 'admin-withdrawal-payout-claim')

    expect(feedback.error).toHaveBeenCalledWith(offline)
    expect(offline.silent).toBe(true)
    expect(wrapper.find('[data-testid="admin-withdrawal-payout-claim"]').exists()).toBe(true)
    expect(withdrawalApi.fetchAdminWithdrawals).toHaveBeenCalledTimes(1)
  })

  it('refreshes and closes the dialog when another admin claimed it first', async () => {
    const taken = conflict('commerce.withdrawal.taken_by_other', '这笔提现正由管理员 #2 打款，只有这位管理员能登记打款或驳回')
    withdrawalApi.startWithdrawalPayout.mockRejectedValue(taken)
    const wrapper = await mountOn(null, [withdrawal()])

    await click(wrapper, 'admin-withdrawals-start-7001')
    await click(wrapper, 'admin-withdrawal-payout-claim')

    expect(feedback.error).toHaveBeenCalledWith(taken)
    // 页面自己提示了，全局错误插件不再弹第二次
    expect(taken.silent).toBe(true)
    expect(wrapper.find('[data-testid="admin-withdrawal-payout-dialog"]').exists()).toBe(false)
    expect(withdrawalApi.fetchAdminWithdrawals).toHaveBeenCalledTimes(2)
  })

  it('fetches the account afresh on continue and forgets it when the dialog closes, still in payment', async () => {
    withdrawalApi.startWithdrawalPayout.mockResolvedValue(payoutOf(mine()))
    const wrapper = await mountOn('PROCESSING', [mine()])

    // 继续打款：已经是我的了，不再确认，直接再取一次账户
    await click(wrapper, 'admin-withdrawals-continue-7001')
    expect(withdrawalApi.startWithdrawalPayout).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-testid="admin-withdrawal-payout-warning"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="admin-withdrawal-payout-account"]').text()).toContain(ACCOUNT_NO)
    // 只是再取账户，状态没变：不必重拉列表
    expect(withdrawalApi.fetchAdminWithdrawals).toHaveBeenCalledTimes(1)

    await click(wrapper, 'admin-withdrawal-payout-close')

    expect(wrapper.find('[data-testid="admin-withdrawal-payout-dialog"]').exists()).toBe(false)
    expect(wrapper.html()).not.toContain(ACCOUNT_NO)
    // 关掉不改变状态：没有登记、没有驳回，那一行仍可继续打款
    expect(withdrawalApi.markWithdrawalPaid).not.toHaveBeenCalled()
    expect(withdrawalApi.rejectWithdrawal).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="admin-withdrawals-continue-7001"]').exists()).toBe(true)

    await click(wrapper, 'admin-withdrawals-continue-7001')
    expect(withdrawalApi.startWithdrawalPayout).toHaveBeenCalledTimes(2)
  })

  it('records the payment only with a reference and sends it trimmed', async () => {
    withdrawalApi.startWithdrawalPayout.mockResolvedValue(payoutOf(mine()))
    withdrawalApi.markWithdrawalPaid.mockResolvedValue(mine({ status: 'PAID', paymentReference: '2026100322001' }))
    const wrapper = await mountOn('PROCESSING', [mine()])

    await click(wrapper, 'admin-withdrawals-continue-7001')
    await click(wrapper, 'admin-withdrawal-payout-to-paid')

    expect(wrapper.get('[data-testid="admin-withdrawal-payout-consequence"]').text()).toContain('不可撤销')
    expect(wrapper.get('[data-testid="admin-withdrawal-payout-reference"]').attributes('maxlength')).toBe('100')
    const submit = () => wrapper.get('[data-testid="admin-withdrawal-payout-submit"]')
    expect(submit().attributes('disabled')).toBeDefined()
    await typeInto(wrapper, 'admin-withdrawal-payout-reference', '   ')
    expect(submit().attributes('disabled')).toBeDefined()
    await typeInto(wrapper, 'admin-withdrawal-payout-reference', '  2026100322001  ')
    expect(submit().attributes('disabled')).toBeUndefined()

    await submit().trigger('click')
    await flushPromises()

    expect(withdrawalApi.markWithdrawalPaid).toHaveBeenCalledWith('7001', '2026100322001', expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('已登记打款：WD20261003080000abcd')
    expect(withdrawalApi.fetchAdminWithdrawals).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="admin-withdrawal-payout-dialog"]').exists()).toBe(false)
  })

  it('refreshes after a 409 on recording the payment and closes the dialog', async () => {
    const closed = conflict('commerce.withdrawal.invalid_transition', '这笔提现已经办结，不能再登记打款')
    withdrawalApi.startWithdrawalPayout.mockResolvedValue(payoutOf(mine()))
    withdrawalApi.markWithdrawalPaid.mockRejectedValue(closed)
    const wrapper = await mountOn('PROCESSING', [mine()])

    await click(wrapper, 'admin-withdrawals-continue-7001')
    await click(wrapper, 'admin-withdrawal-payout-to-paid')
    await typeInto(wrapper, 'admin-withdrawal-payout-reference', '2026100322001')
    await click(wrapper, 'admin-withdrawal-payout-submit')

    expect(feedback.error).toHaveBeenCalledWith(closed)
    expect(closed.silent).toBe(true)
    expect(wrapper.find('[data-testid="admin-withdrawal-payout-dialog"]').exists()).toBe(false)
    expect(withdrawalApi.fetchAdminWithdrawals).toHaveBeenCalledTimes(2)
  })

  it('keeps the reference when recording fails for another reason', async () => {
    const offline = new ApiError(0, 'Failed to fetch', 'api.commerce.markWithdrawalPaid')
    withdrawalApi.startWithdrawalPayout.mockResolvedValue(payoutOf(mine()))
    withdrawalApi.markWithdrawalPaid.mockRejectedValue(offline)
    const wrapper = await mountOn('PROCESSING', [mine()])

    await click(wrapper, 'admin-withdrawals-continue-7001')
    await click(wrapper, 'admin-withdrawal-payout-to-paid')
    await typeInto(wrapper, 'admin-withdrawal-payout-reference', '2026100322001')
    await click(wrapper, 'admin-withdrawal-payout-submit')

    expect(feedback.error).toHaveBeenCalledWith(offline)
    expect(wrapper.find('[data-testid="admin-withdrawal-payout-step-paid"]').exists()).toBe(true)
    expect(withdrawalApi.fetchAdminWithdrawals).toHaveBeenCalledTimes(1)

    // 流水号还在：直接再点一次就能重试
    withdrawalApi.markWithdrawalPaid.mockResolvedValue(mine({ status: 'PAID', paymentReference: '2026100322001' }))
    await click(wrapper, 'admin-withdrawal-payout-submit')
    expect(withdrawalApi.markWithdrawalPaid).toHaveBeenLastCalledWith('7001', '2026100322001', expect.anything())
    expect(withdrawalApi.markWithdrawalPaid).toHaveBeenCalledTimes(2)
  })

  it('rejects from the payout dialog only with a reason, warning that the money must not have gone out', async () => {
    withdrawalApi.startWithdrawalPayout.mockResolvedValue(payoutOf(mine()))
    withdrawalApi.rejectWithdrawal.mockResolvedValue(mine({ status: 'REJECTED', rejectReason: '户名与实名不符' }))
    const wrapper = await mountOn('PROCESSING', [mine()])

    await click(wrapper, 'admin-withdrawals-continue-7001')
    await click(wrapper, 'admin-withdrawal-payout-to-reject')

    const consequence = wrapper.get('[data-testid="admin-withdrawal-payout-consequence"]').text()
    expect(consequence).toContain('确认尚未向对方实际转账')
    expect(consequence).toContain('退回店铺可提现余额')
    expect(consequence).toContain('驳回原因将展示给店主')
    expect(wrapper.get('[data-testid="admin-withdrawal-payout-reason"]').attributes('maxlength')).toBe('300')

    // 返回：账户还在，可以接着转账
    await click(wrapper, 'admin-withdrawal-payout-back')
    expect(wrapper.get('[data-testid="admin-withdrawal-payout-account"]').text()).toContain(ACCOUNT_NO)
    await click(wrapper, 'admin-withdrawal-payout-to-reject')

    const submit = () => wrapper.get('[data-testid="admin-withdrawal-payout-submit"]')
    expect(submit().attributes('disabled')).toBeDefined()
    await typeInto(wrapper, 'admin-withdrawal-payout-reason', '  户名与实名不符  ')
    await submit().trigger('click')
    await flushPromises()

    expect(withdrawalApi.rejectWithdrawal).toHaveBeenCalledWith('7001', '户名与实名不符', expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('已驳回提现 WD20261003080000abcd，金额已退回店铺可提现余额')
    expect(withdrawalApi.fetchAdminWithdrawals).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="admin-withdrawal-payout-dialog"]').exists()).toBe(false)
  })

  it('rejects a queued withdrawal directly, without revealing the account, only with a reason', async () => {
    withdrawalApi.rejectWithdrawal.mockResolvedValue(withdrawal({ status: 'REJECTED', handledBy: '1', rejectReason: '收款账户已注销' }))
    const wrapper = await mountOn(null, [withdrawal()])

    await click(wrapper, 'admin-withdrawals-reject-7001')

    const consequence = wrapper.get('[data-testid="admin-withdrawals-reject-consequence"]').text()
    expect(consequence).toContain('驳回原因将展示给店主')
    expect(consequence).toContain('退回店铺可提现余额')
    expect(wrapper.get('[data-testid="admin-withdrawals-reject-reason"]').attributes('maxlength')).toBe('300')
    const confirm = () => wrapper.get('[data-testid="admin-withdrawals-reject-confirm"]')
    expect(confirm().attributes('disabled')).toBeDefined()
    await typeInto(wrapper, 'admin-withdrawals-reject-reason', '   ')
    expect(confirm().attributes('disabled')).toBeDefined()
    await typeInto(wrapper, 'admin-withdrawals-reject-reason', ' 收款账户已注销 ')

    await confirm().trigger('click')
    await flushPromises()

    expect(withdrawalApi.rejectWithdrawal).toHaveBeenCalledWith('7001', '收款账户已注销', expect.anything())
    expect(withdrawalApi.startWithdrawalPayout).not.toHaveBeenCalled()
    expect(feedback.success).toHaveBeenCalledWith('已驳回提现 WD20261003080000abcd，金额已退回店铺可提现余额')
    expect(withdrawalApi.fetchAdminWithdrawals).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="admin-withdrawals-reject-dialog"]').exists()).toBe(false)
  })

  it('refreshes and closes the reject dialog when the withdrawal is no longer queued', async () => {
    const claimed = conflict('commerce.withdrawal.taken_by_other', '这笔提现正由管理员 #2 打款，只有这位管理员能登记打款或驳回')
    withdrawalApi.rejectWithdrawal.mockRejectedValue(claimed)
    const wrapper = await mountOn(null, [withdrawal()])

    await click(wrapper, 'admin-withdrawals-reject-7001')
    await typeInto(wrapper, 'admin-withdrawals-reject-reason', '收款账户已注销')
    await click(wrapper, 'admin-withdrawals-reject-confirm')

    expect(feedback.error).toHaveBeenCalledWith(claimed)
    expect(claimed.silent).toBe(true)
    expect(wrapper.find('[data-testid="admin-withdrawals-reject-dialog"]').exists()).toBe(false)
    expect(withdrawalApi.fetchAdminWithdrawals).toHaveBeenCalledTimes(2)
  })

  it('warns when the shop’s withdrawing amount does not match, and still lets the payout go on without the funds', async () => {
    withdrawalApi.startWithdrawalPayout.mockResolvedValue(payoutOf(mine()))
    merchantApi.fetchMerchantFunds.mockResolvedValue({ ...FUNDS, withdrawingAmount: '500' })
    const wrapper = await mountOn('PROCESSING', [mine()])

    await click(wrapper, 'admin-withdrawals-continue-7001')
    expect(wrapper.get('[data-testid="admin-withdrawal-payout-funds-mismatch"]').text()).toContain('不一致')
    await click(wrapper, 'admin-withdrawal-payout-close')

    const failure = new ApiError(500, 'boom', 'api.commerce.fetchMerchantFunds')
    merchantApi.fetchMerchantFunds.mockRejectedValue(failure)
    await click(wrapper, 'admin-withdrawals-continue-7001')

    // 核对是辅助信息：只在核对区说明，不弹全局错误，也不挡打款
    expect(wrapper.find('[data-testid="admin-withdrawal-payout-funds-failed"]').exists()).toBe(true)
    expect(failure.silent).toBe(true)
    expect(feedback.error).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="admin-withdrawal-payout-to-paid"]').attributes('disabled')).toBeUndefined()
  })
})
