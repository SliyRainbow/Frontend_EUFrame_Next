import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { apiProblem } from '../fixtures/api-problem'
/**
 * 商户平台的资金页。
 *
 * 钉住：可提现最醒目，其次提现中、已提现、待结算（金额与积分），累计数与结算规则是次要信息；
 * 「申请提现」只按 model 的 withdrawalBlocker 置灰并就地说原因（没账户时给「去设置」）；
 * 收款账户只显示打码后的样子，没设时说清楚，表单里银行卡必须有开户行；提现金额按 model 的
 * withdrawalAmountProblem 就地提示、不合规时不能提交，交上去的是十进制字符串；只有排队中的能撤回、
 * 而且要二次确认，打款中的说明不能撤回；后端说页面过时（409）时关掉对话框、重拉；两个标签各自分页；
 * 店铺被暂停或关闭照常能看、能提现；取不到时给重试而不是把「查不到」说成「还没设」。
 */
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import MerchantFinancePage from '../../app/pages/merchant/finance.vue'
import { useMerchantWorkspace } from '../../app/composables/commerce/useMerchantWorkspace'
import { ApiError } from '../../app/services/http'
import type {
  MerchantFunds,
  PayoutAccount,
  Settlement,
  Withdrawal,
  WithdrawalPolicy
} from '../../app/features/commerce/model/settlement'
import type { MerchantWorkspace } from '../../app/features/commerce/model/merchantWorkspace'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'

const api = vi.hoisted(() => ({
  fetchSettlementSummary: vi.fn(),
  fetchSettlements: vi.fn(),
  fetchPayoutAccount: vi.fn(),
  savePayoutAccount: vi.fn(),
  fetchWithdrawalPolicy: vi.fn(),
  fetchWithdrawals: vi.fn(),
  requestWithdrawal: vi.fn(),
  cancelWithdrawal: vi.fn()
}))
// 只替换发请求的函数；isWithdrawalStale 用真的，页面认「过时」的口径才算被测到
vi.mock('../../app/features/commerce/api/merchantFinance', async importOriginal => ({
  ...(await importOriginal<typeof import('../../app/features/commerce/api/merchantFinance')>()),
  ...api
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

// ModalDialog 内容是 Teleport 出去的；打桩后才能在 wrapper 里查到
const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

const ALIPAY: PayoutAccount = { method: 'ALIPAY', holderName: '张*', accountMask: '**** 6789', bankName: null }
const POLICY: WithdrawalPolicy = { minAmount: '100' }

function funds(overrides: Partial<MerchantFunds> = {}): MerchantFunds {
  return {
    settledNetAmount: '475', settledCommissionAmount: '25', settledPoints: 800, settledOrders: 3, pendingAmount: '79.8',
    pendingPoints: 600, withdrawingAmount: '0', withdrawnAmount: '200', availableAmount: '275', ...overrides
  }
}

function withdrawal(overrides: Partial<Withdrawal> = {}): Withdrawal {
  return {
    id: '5', withdrawalNo: 'WD20261003080000abcd1234', amount: '120.5', status: 'REQUESTED', payoutMethod: 'ALIPAY',
    accountMask: '**** 6789', bankName: null, requestedAt: '2026-10-03T08:00:00Z', processingAt: null, closedAt: null,
    paymentReference: null, rejectReason: null, ...overrides
  }
}

function settlement(overrides: Partial<Settlement> = {}): Settlement {
  return {
    id: '31', orderId: '9', orderNo: '202610010001', paymentMethod: 'BALANCE', grossAmount: '100', shippingAmount: '0',
    commissionRate: '0.05', commissionAmount: '5', netAmount: '95', points: null, settledAt: '2026-10-01T08:00:00Z',
    ...overrides
  }
}

function pageOf<T>(content: T[], overrides: { totalElements?: number, totalPages?: number, number?: number } = {}) {
  return { content, totalElements: content.length, totalPages: content.length ? 1 : 0, number: 0, size: 20, ...overrides }
}

function shop(overrides: Partial<MerchantWorkspace>): MerchantWorkspace {
  return {
    merchantId: '11', displayName: '周边小铺', summary: null, logoUrl: null, avatarUrl: null,
    status: 'ACTIVE', tierCode: 'STANDARD', active: true, canFulfilOrders: true, ...overrides
  }
}

function serve(options: {
  funds?: MerchantFunds
  account?: PayoutAccount | null
  withdrawals?: Withdrawal[]
  settlements?: Settlement[]
} = {}) {
  api.fetchSettlementSummary.mockResolvedValue(options.funds ?? funds())
  api.fetchPayoutAccount.mockResolvedValue(options.account === undefined ? ALIPAY : options.account)
  api.fetchWithdrawalPolicy.mockResolvedValue(POLICY)
  api.fetchWithdrawals.mockResolvedValue(pageOf(options.withdrawals ?? []))
  api.fetchSettlements.mockResolvedValue(pageOf(options.settlements ?? []))
}

async function mountPage() {
  const wrapper = mount(MerchantFinancePage, { global })
  await flushPromises()
  return wrapper
}

/** 首次打开懒加载弹窗：点击触发后等待异步组件解析完成。 */
async function openDialog(wrapper: VueWrapper, triggerTestId: string) {
  await wrapper.get(`[data-testid="${triggerTestId}"]`).trigger('click')
  await vi.dynamicImportSettled()
  await flushPromises()
}

/** 驱动 Material Web 文本框：与站内其它表单测试同一手法。 */
async function fill(wrapper: VueWrapper, testId: string, value: string) {
  const field = wrapper.get(`[data-testid="${testId}"]`)
  ;(field.element as HTMLElement & { value: string }).value = value
  await field.trigger('input')
}

/**
 * 文本框当前的值：测试往元素上写过 value 之后，Vue 改的是 DOM 属性而不是 HTML 特性，
 * 只读 attributes('value') 会读到旧值；没写过时退回特性（新建的元素上 Vue 写的是特性）。
 */
function fieldValue(wrapper: VueWrapper, testId: string): string | null {
  const element = wrapper.get(`[data-testid="${testId}"]`).element as HTMLElement & { value?: string }
  return element.value ?? element.getAttribute('value')
}

/** md-tabs 只在 change 事件的 target 上暴露新下标。 */
async function switchTab(wrapper: VueWrapper, index: number) {
  const tabs = wrapper.get('[data-testid="merchant-finance-tabs"]')
  ;(tabs.element as HTMLElement & { activeTabIndex: number }).activeTabIndex = index
  await tabs.trigger('change')
  await flushPromises()
}

/** PaginationBar 的「下一页」。 */
async function nextPage(wrapper: VueWrapper, testId: string) {
  const buttons = wrapper.get(`[data-testid="${testId}"]`).findAll('md-outlined-button')
  await buttons[buttons.length - 1]!.trigger('click')
  await flushPromises()
}

function conflict(messageKey: string, message: string) {
  return new ApiError(409, message, messageKey, apiProblem(409, messageKey, message))
}

describe('MerchantFinancePage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useMerchantWorkspace().reset()
    for (const mock of Object.values(api)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    serve()
  })

  it('clears financial data on logout and ignores a pending private overview', async () => {
    let resolve!: (value: MerchantFunds) => void
    api.fetchSettlementSummary.mockReturnValue(new Promise((res) => { resolve = res }))
    const wrapper = mount(MerchantFinancePage, { global })
    await flushPromises()
    useAuthSession().invalidateSession()
    resolve(funds())
    await flushPromises()
    expect(api.fetchSettlementSummary.mock.calls[0]![0].signal.aborted).toBe(true)
    expect(wrapper.find('[data-testid="merchant-finance-available"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="merchant-finance-account-details"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('does not send follow-up finance reads for the previous account after cancellation returns', async () => {
    serve({ withdrawals: [withdrawal()] })
    let resolve!: (value: Withdrawal) => void
    api.cancelWithdrawal.mockReturnValue(new Promise((res) => { resolve = res }))
    const wrapper = await mountPage()
    await wrapper.get('[data-testid="merchant-withdrawal-cancel-5"]').trigger('click')
    await wrapper.get('[data-testid="merchant-finance-cancel-confirm"]').trigger('click')
    useAuthSession().invalidateSession()
    resolve(withdrawal({ status: 'CANCELLED' }))
    await flushPromises()
    expect(feedback.success).not.toHaveBeenCalled()
    expect(api.fetchSettlementSummary).toHaveBeenCalledTimes(1)
    expect(api.fetchWithdrawals).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-testid="merchant-withdrawal-5"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('lazy-loads payout account form and withdrawal dialog via defineAsyncComponent with v-if latch guards', () => {
    const source = readFileSync(resolve(process.cwd(), 'app/pages/merchant/finance.vue'), 'utf8')
    expect(source).not.toMatch(/^\s*import\s+[^\n]*MerchantPayoutAccountForm\.vue/m)
    expect(source).not.toMatch(/^\s*import\s+[^\n]*MerchantWithdrawalDialog\.vue/m)
    expect(source).toContain('defineAsyncComponent(() => import(\'../../components/merchant/MerchantPayoutAccountForm.vue\'))')
    expect(source).toContain('defineAsyncComponent(() => import(\'../../components/merchant/MerchantWithdrawalDialog.vue\'))')
    expect(source).toMatch(/<MerchantPayoutAccountForm\b[^>]*\bv-if="accountFormMounted"/)
    expect(source).toMatch(/<MerchantWithdrawalDialog\b[^>]*\bv-if="withdrawalDialogMounted && account && funds && policy"/)
  })

  it('defers mounting both finance dialogs until first open and keeps them mounted after close', async () => {
    const wrapper = await mountPage()
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.findComponent({ name: 'MerchantPayoutAccountForm' }).exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'MerchantWithdrawalDialog' }).exists()).toBe(false)

    // 打开收款账户弹窗：仅挂载收款账户弹窗，提现弹窗仍未挂载
    await openDialog(wrapper, 'merchant-finance-account-edit')
    expect(wrapper.findComponent({ name: 'MerchantPayoutAccountForm' }).exists()).toBe(true)
    expect(wrapper.find('[data-testid="merchant-payout-account-dialog"]').exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'MerchantWithdrawalDialog' }).exists()).toBe(false)

    // 关闭后保持挂载（锁存），弹窗内容收起
    await wrapper.get('[data-testid="merchant-payout-account-dialog"] button.ui-dialog-btn--text').trigger('click')
    expect(wrapper.find('[data-testid="merchant-payout-account-dialog"]').exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'MerchantPayoutAccountForm' }).exists()).toBe(true)

    // 打开提现弹窗：解析并挂载，关闭后同样保持挂载以保留未提交金额
    await openDialog(wrapper, 'merchant-finance-apply')
    expect(wrapper.findComponent({ name: 'MerchantWithdrawalDialog' }).exists()).toBe(true)
    expect(wrapper.find('[data-testid="merchant-withdrawal-dialog"]').exists()).toBe(true)
    await fill(wrapper, 'merchant-withdrawal-amount', '120')
    await wrapper.get('[data-testid="merchant-withdrawal-dialog"] button.ui-dialog-btn--text').trigger('click')
    expect(wrapper.find('[data-testid="merchant-withdrawal-dialog"]').exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'MerchantWithdrawalDialog' }).exists()).toBe(true)

    // 再次打开时草稿金额仍在
    await wrapper.get('[data-testid="merchant-finance-apply"]').trigger('click')
    expect(fieldValue(wrapper, 'merchant-withdrawal-amount')).toBe('120')
    wrapper.unmount()
  })

  it('clears a payout form on logout and ignores the previous save result', async () => {
    let resolve!: (value: PayoutAccount) => void
    api.savePayoutAccount.mockReturnValue(new Promise((res) => { resolve = res }))
    const wrapper = await mountPage()
    await openDialog(wrapper, 'merchant-finance-account-edit')
    await fill(wrapper, 'merchant-payout-account-holder', '旧账户')
    await fill(wrapper, 'merchant-payout-account-no', 'old@example.test')
    await fill(wrapper, 'merchant-payout-account-password', 'FixturePassword1234')
    await wrapper.get('[data-testid="merchant-payout-account-save"]').trigger('click')
    useAuthSession().invalidateSession()
    resolve(ALIPAY)
    await flushPromises()
    expect(api.savePayoutAccount.mock.calls[0]![1].signal.aborted).toBe(true)
    expect(feedback.success).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="merchant-finance-account-details"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('leads with what can be withdrawn, then what is on its way, with the totals and the rule as secondary', async () => {
    const wrapper = await mountPage()

    expect(wrapper.get('[data-testid="merchant-finance-available"]').text()).toBe('¥275.00')
    expect(wrapper.get('[data-testid="merchant-finance-apply"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.find('[data-testid="merchant-finance-blocker"]').exists()).toBe(false)

    expect(wrapper.get('[data-testid="merchant-finance-withdrawing"]').text()).toContain('¥0.00')
    expect(wrapper.get('[data-testid="merchant-finance-withdrawn"]').text()).toContain('¥200.00')
    const pending = wrapper.get('[data-testid="merchant-finance-pending"]').text()
    expect(pending).toContain('¥79.80')
    expect(pending).toContain('另有 600 积分')

    const settled = wrapper.get('[data-testid="merchant-finance-settled"]').text()
    expect(settled).toContain('累计结算所得¥475.00')
    expect(settled).toContain('累计抽成¥25.00')
    expect(settled).toContain('累计记给你的积分800 积分')
    expect(settled).toContain('3 单')
    const rule = wrapper.get('[data-testid="merchant-finance-rule"]').text()
    expect(rule).toContain('确认收货 7 天后')
    expect(rule).toContain('没有进行中的售后')
    expect(rule).toContain('积分付款的订单不抽成，积分已直接记入你的钱包')

    // 收款账户只有打码后的样子
    const account = wrapper.get('[data-testid="merchant-finance-account-details"]').text()
    expect(account).toContain('支付宝')
    expect(account).toContain('张*')
    expect(account).toContain('**** 6789')
    expect(account).not.toContain('开户行')
    expect(wrapper.get('[data-testid="merchant-finance-account-edit"]').text()).toBe('修改')

    // 提现记录先取，结算记录点开才取
    expect(api.fetchWithdrawals).toHaveBeenCalledWith({ page: 1, size: 20 }, expect.anything())
    expect(api.fetchSettlements).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="merchant-finance-withdrawals-empty"]').text()).toContain('还没有提现记录')
  })

  it('without a payout account it says so, greys out withdrawing and leads to setting one up', async () => {
    serve({ account: null })
    api.savePayoutAccount.mockResolvedValue({ method: 'BANK_CARD', holderName: '张*', accountMask: '**** 1234', bankName: '招商银行' })
    const wrapper = await mountPage()

    expect(wrapper.get('[data-testid="merchant-finance-account-empty"]').text()).toContain('还没设置收款账户')
    expect(wrapper.get('[data-testid="merchant-finance-account-edit"]').text()).toBe('设置')
    expect(wrapper.get('[data-testid="merchant-finance-apply"]').attributes('disabled')).toBeDefined()
    const blocker = wrapper.get('[data-testid="merchant-finance-blocker"]')
    expect(blocker.attributes('data-blocker')).toBe('accountMissing')
    expect(blocker.text()).toContain('还没有设置收款账户')

    await openDialog(wrapper, 'merchant-finance-blocker-account')
    const dialog = wrapper.get('[data-testid="merchant-payout-account-dialog"]')
    expect(dialog.attributes('aria-label')).toBe('设置收款账户')
    expect(dialog.text()).toContain('保存后不再显示完整账号；修改不影响已经申请的提现')

    // 银行卡必须有开户行与当前登录密码
    await wrapper.get('[data-testid="merchant-payout-account-method-bank_card"] md-radio').trigger('change')
    await fill(wrapper, 'merchant-payout-account-holder', ' 张三 ')
    await fill(wrapper, 'merchant-payout-account-no', '6225 8888 1234')
    await fill(wrapper, 'merchant-payout-account-password', 'FixturePassword1234')
    expect(wrapper.get('[data-testid="merchant-payout-account-bank-required"]').text()).toBe('银行卡需要填写开户行。')
    expect(wrapper.get('[data-testid="merchant-payout-account-save"]').attributes('disabled')).toBeDefined()

    await fill(wrapper, 'merchant-payout-account-bank', '招商银行 ')
    expect(wrapper.find('[data-testid="merchant-payout-account-bank-required"]').exists()).toBe(false)
    await wrapper.get('[data-testid="merchant-payout-account-save"]').trigger('click')
    await flushPromises()

    expect(api.savePayoutAccount).toHaveBeenCalledWith(
      { method: 'BANK_CARD', holderName: '张三', accountNo: '6225 8888 1234', bankName: '招商银行', currentPassword: 'FixturePassword1234' },
      expect.anything()
    )
    expect(feedback.success).toHaveBeenCalledWith('收款账户已保存')
    expect(wrapper.find('[data-testid="merchant-payout-account-dialog"]').exists()).toBe(false)
    // 卡片换成打码后的新账户，置灰原因跟着消失
    const account = wrapper.get('[data-testid="merchant-finance-account-details"]').text()
    expect(account).toContain('银行卡')
    expect(account).toContain('**** 1234')
    expect(account).toContain('招商银行')
    expect(wrapper.find('[data-testid="merchant-finance-blocker"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="merchant-finance-apply"]').attributes('disabled')).toBeUndefined()
  })

  it('explains why withdrawing is greyed out while one is pending or the balance is below the minimum', async () => {
    serve({ funds: funds({ withdrawingAmount: '120', availableAmount: '155' }) })
    const pending = await mountPage()
    expect(pending.get('[data-testid="merchant-finance-apply"]').attributes('disabled')).toBeDefined()
    expect(pending.get('[data-testid="merchant-finance-blocker"]').text()).toContain('已有一笔提现在等平台处理，办结后才能再申请')
    expect(pending.find('[data-testid="merchant-finance-blocker-account"]').exists()).toBe(false)

    serve({ funds: funds({ availableAmount: '99.99' }) })
    const below = await mountPage()
    expect(below.get('[data-testid="merchant-finance-apply"]').attributes('disabled')).toBeDefined()
    expect(below.get('[data-testid="merchant-finance-blocker"]').attributes('data-blocker')).toBe('belowMinimum')
    expect(below.get('[data-testid="merchant-finance-blocker"]').text()).toContain('可提现金额还不到单笔下限 ¥100.00')
  })

  it('checks the amount on the spot and sends it as a decimal string', async () => {
    const created = withdrawal({ id: '6', amount: '120.5' })
    api.requestWithdrawal.mockResolvedValue(created)
    const wrapper = await mountPage()

    await openDialog(wrapper, 'merchant-finance-apply')
    const dialog = wrapper.get('[data-testid="merchant-withdrawal-dialog"]')
    expect(dialog.get('[data-testid="merchant-withdrawal-account"]').text()).toContain('支付宝 **** 6789')
    expect(dialog.get('[data-testid="merchant-withdrawal-available"]').text()).toContain('¥275.00')
    expect(dialog.get('[data-testid="merchant-withdrawal-minimum"]').text()).toContain('¥100.00')

    const submit = () => wrapper.get('[data-testid="merchant-withdrawal-submit"]')
    // 还没填：不能提交，但也不报错
    expect(submit().attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="merchant-withdrawal-problem"]').exists()).toBe(false)

    await fill(wrapper, 'merchant-withdrawal-amount', '12.345')
    expect(wrapper.get('[data-testid="merchant-withdrawal-problem"]').text()).toBe('请输入大于 0、最多两位小数的金额。')
    expect(submit().attributes('disabled')).toBeDefined()
    await fill(wrapper, 'merchant-withdrawal-amount', '99')
    expect(wrapper.get('[data-testid="merchant-withdrawal-problem"]').text()).toBe('单笔提现不能少于 ¥100.00。')
    expect(submit().attributes('disabled')).toBeDefined()
    await fill(wrapper, 'merchant-withdrawal-amount', '275.01')
    expect(wrapper.get('[data-testid="merchant-withdrawal-problem"]').text()).toBe('不能超过可提现金额 ¥275.00。')
    expect(submit().attributes('disabled')).toBeDefined()

    await fill(wrapper, 'merchant-withdrawal-amount', ' 120.50 ')
    expect(wrapper.find('[data-testid="merchant-withdrawal-problem"]').exists()).toBe(false)
    expect(submit().attributes('disabled')).toBeUndefined()

    api.fetchSettlementSummary.mockResolvedValue(funds({ withdrawingAmount: '120.5', availableAmount: '154.5' }))
    api.fetchWithdrawals.mockResolvedValue(pageOf([created]))
    await submit().trigger('click')
    await flushPromises()

    expect(api.requestWithdrawal).toHaveBeenCalledWith('120.50', expect.anything())
    expect(typeof api.requestWithdrawal.mock.calls[0]![0]).toBe('string')
    expect(feedback.success).toHaveBeenCalledWith('提现申请已提交，等平台打款')
    expect(wrapper.find('[data-testid="merchant-withdrawal-dialog"]').exists()).toBe(false)
    // 概况与提现记录跟着刷新：新的一笔排在最上面，「申请提现」因为已有一笔在处理而置灰
    expect(api.fetchSettlementSummary).toHaveBeenCalledTimes(2)
    expect(api.fetchWithdrawals).toHaveBeenLastCalledWith({ page: 1, size: 20 }, expect.anything())
    expect(wrapper.get('[data-testid="merchant-finance-available"]').text()).toBe('¥154.50')
    expect(wrapper.get('[data-testid="merchant-withdrawal-status-6"]').text()).toBe('排队中')
    expect(wrapper.get('[data-testid="merchant-finance-blocker"]').attributes('data-blocker')).toBe('pendingExists')
  })

  it('fills in the whole available amount in one tap', async () => {
    const wrapper = await mountPage()

    await openDialog(wrapper, 'merchant-finance-apply')
    await wrapper.get('[data-testid="merchant-withdrawal-all"]').trigger('click')

    expect(fieldValue(wrapper, 'merchant-withdrawal-amount')).toBe('275.00')
    expect(wrapper.get('[data-testid="merchant-withdrawal-submit"]').attributes('disabled')).toBeUndefined()
  })

  it('closes the dialog and reloads when the server says the numbers changed', async () => {
    api.requestWithdrawal.mockRejectedValue(conflict('commerce.withdrawal.pending_exists', '已有一笔提现在等平台处理，处理完再申请'))
    const wrapper = await mountPage()

    await openDialog(wrapper, 'merchant-finance-apply')
    await fill(wrapper, 'merchant-withdrawal-amount', '150')
    api.fetchSettlementSummary.mockResolvedValue(funds({ withdrawingAmount: '150', availableAmount: '125' }))
    api.fetchWithdrawals.mockResolvedValue(pageOf([withdrawal({ id: '7', amount: '150' })]))
    await wrapper.get('[data-testid="merchant-withdrawal-submit"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="merchant-withdrawal-dialog"]').exists()).toBe(false)
    // 三样与提现记录一起重拉
    expect(api.fetchSettlementSummary).toHaveBeenCalledTimes(2)
    expect(api.fetchPayoutAccount).toHaveBeenCalledTimes(2)
    expect(api.fetchWithdrawalPolicy).toHaveBeenCalledTimes(2)
    expect(api.fetchWithdrawals).toHaveBeenCalledTimes(2)
    expect(wrapper.get('[data-testid="merchant-finance-blocker"]').attributes('data-blocker')).toBe('pendingExists')
    expect(wrapper.find('[data-testid="merchant-withdrawal-7"]').exists()).toBe(true)
  })

  it('offers to cancel only a queued withdrawal, and only after confirming', async () => {
    serve({
      funds: funds({ withdrawingAmount: '120.5', availableAmount: '154.5' }),
      withdrawals: [
        withdrawal({ id: '5' }),
        withdrawal({ id: '6', status: 'PROCESSING', processingAt: '2026-10-03T09:00:00Z' }),
        withdrawal({ id: '7', status: 'PAID', payoutMethod: 'BANK_CARD', bankName: '招商银行', accountMask: '**** 1234',
          processingAt: '2026-10-02T09:00:00Z', closedAt: '2026-10-02T10:00:00Z', paymentReference: 'CMB202610020001' }),
        withdrawal({ id: '8', status: 'REJECTED', closedAt: '2026-10-01T10:00:00Z', rejectReason: '户名与实名不符' }),
        withdrawal({ id: '9', status: 'CANCELLED', closedAt: '2026-09-30T10:00:00Z' })
      ]
    })
    api.cancelWithdrawal.mockResolvedValue(withdrawal({ id: '5', status: 'CANCELLED', closedAt: '2026-10-03T08:30:00Z' }))
    const wrapper = await mountPage()

    expect(wrapper.find('[data-testid="merchant-withdrawal-cancel-5"]').exists()).toBe(true)
    for (const id of ['6', '7', '8', '9']) {
      expect(wrapper.find(`[data-testid="merchant-withdrawal-cancel-${id}"]`).exists()).toBe(false)
    }
    // 打款中：说清楚为什么不能撤回
    expect(wrapper.get('[data-testid="merchant-withdrawal-processing-note-6"]').text()).toBe('平台正在打款，不能撤回。')
    expect(wrapper.get('[data-testid="merchant-withdrawal-moment-6-processing"]').text()).toContain('开始打款于')
    // 已打款给流水号，驳回给原因并说明钱回到了可提现
    const paid = wrapper.get('[data-testid="merchant-withdrawal-7"]').text()
    expect(paid).toContain('已打款')
    expect(paid).toContain('打到 银行卡 · 招商银行 **** 1234')
    expect(paid).toContain('打款流水号：CMB202610020001')
    expect(wrapper.get('[data-testid="merchant-withdrawal-moment-7-paid"]').text()).toContain('打款于')
    const rejected = wrapper.get('[data-testid="merchant-withdrawal-rejected-8"]').text()
    expect(rejected).toContain('驳回原因：户名与实名不符')
    expect(rejected).toContain('这笔钱已回到可提现')
    expect(wrapper.get('[data-testid="merchant-withdrawal-status-9"]').text()).toBe('已撤回')

    await wrapper.get('[data-testid="merchant-withdrawal-cancel-5"]').trigger('click')
    expect(api.cancelWithdrawal).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="merchant-finance-cancel-dialog"]').text())
      .toContain('撤回这笔 ¥120.50 的提现？钱会回到可提现，之后可以重新申请。')

    api.fetchSettlementSummary.mockResolvedValue(funds())
    api.fetchWithdrawals.mockResolvedValue(pageOf([withdrawal({ id: '5', status: 'CANCELLED', closedAt: '2026-10-03T08:30:00Z' })]))
    await wrapper.get('[data-testid="merchant-finance-cancel-confirm"]').trigger('click')
    await flushPromises()

    expect(api.cancelWithdrawal).toHaveBeenCalledWith('5', expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('已撤回这笔提现')
    expect(wrapper.find('[data-testid="merchant-finance-cancel-dialog"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="merchant-withdrawal-status-5"]').text()).toBe('已撤回')
    expect(wrapper.get('[data-testid="merchant-finance-available"]').text()).toBe('¥275.00')
  })

  it('reloads instead of cancelling when the platform has already started paying (409)', async () => {
    serve({ funds: funds({ withdrawingAmount: '120.5', availableAmount: '154.5' }), withdrawals: [withdrawal({ id: '5' })] })
    api.cancelWithdrawal.mockRejectedValue(conflict('commerce.withdrawal.processing', '平台已经开始打款，不能撤回'))
    const wrapper = await mountPage()

    await wrapper.get('[data-testid="merchant-withdrawal-cancel-5"]').trigger('click')
    api.fetchWithdrawals.mockResolvedValue(pageOf([withdrawal({ id: '5', status: 'PROCESSING', processingAt: '2026-10-03T09:00:00Z' })]))
    await wrapper.get('[data-testid="merchant-finance-cancel-confirm"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="merchant-finance-cancel-dialog"]').exists()).toBe(false)
    expect(feedback.success).not.toHaveBeenCalled()
    expect(api.fetchSettlementSummary).toHaveBeenCalledTimes(2)
    expect(api.fetchWithdrawals).toHaveBeenCalledTimes(2)
    expect(wrapper.get('[data-testid="merchant-withdrawal-status-5"]').text()).toBe('打款中')
    expect(wrapper.find('[data-testid="merchant-withdrawal-cancel-5"]').exists()).toBe(false)
  })

  it('pages the withdrawals and the settlements separately', async () => {
    api.fetchWithdrawals.mockImplementation(async ({ page }: { page: number }) =>
      pageOf([withdrawal({ id: `w${page}`, status: 'PAID', closedAt: '2026-10-01T10:00:00Z' })],
        { totalElements: 21, totalPages: 2, number: page - 1 }))
    api.fetchSettlements.mockImplementation(async ({ page }: { page: number }) => pageOf(page === 1
      ? [settlement(), settlement({ id: '32', orderId: '10', orderNo: '202610010002', paymentMethod: 'POINTS', grossAmount: null,
          commissionRate: null, commissionAmount: null, netAmount: null, points: 600 })]
      : [settlement({ id: '33', orderId: '11', orderNo: '202609010003' })], { totalElements: 22, totalPages: 2, number: page - 1 }))
    const wrapper = await mountPage()

    expect(wrapper.find('[data-testid="merchant-withdrawal-w1"]').exists()).toBe(true)
    await nextPage(wrapper, 'merchant-finance-withdrawals-pagination')
    expect(api.fetchWithdrawals).toHaveBeenLastCalledWith({ page: 2, size: 20 }, expect.anything())
    expect(wrapper.find('[data-testid="merchant-withdrawal-w2"]').exists()).toBe(true)

    await switchTab(wrapper, 1)
    expect(api.fetchSettlements).toHaveBeenCalledWith({ page: 1, size: 20 }, expect.anything())
    expect(wrapper.find('[data-testid="merchant-finance-withdrawals"]').exists()).toBe(false)

    // 余额单：成交额、抽成比例与抽成、所得；订单号链到订单详情
    const order = wrapper.get('[data-testid="merchant-settlement-order-31"]')
    expect(order.text()).toBe('202610010001')
    expect(order.attributes('href')).toBe('/merchant/orders?orderId=9')
    expect(wrapper.get('[data-testid="merchant-settlement-31"]').text()).toContain('余额')
    const breakdown = wrapper.get('[data-testid="merchant-settlement-breakdown-31"]').text()
    expect(breakdown).toContain('成交额 ¥100.00')
    expect(breakdown).toContain('抽成 5% · ¥5.00')
    expect(wrapper.get('[data-testid="merchant-settlement-net-31"]').text()).toBe('¥95.00')
    expect(wrapper.get('[data-testid="merchant-settlement-31"]').text()).toContain('结算于')
    // 积分单只有积分
    expect(wrapper.find('[data-testid="merchant-settlement-breakdown-32"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="merchant-settlement-net-32"]').text()).toBe('600 积分')
    expect(wrapper.get('[data-testid="merchant-settlement-32"]').text()).toContain('积分')

    await nextPage(wrapper, 'merchant-finance-settlements-pagination')
    expect(api.fetchSettlements).toHaveBeenLastCalledWith({ page: 2, size: 20 }, expect.anything())
    expect(wrapper.find('[data-testid="merchant-settlement-33"]').exists()).toBe(true)

    // 切回提现记录：不重取，还停在刚才那一页
    await switchTab(wrapper, 0)
    expect(api.fetchWithdrawals).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="merchant-withdrawal-w2"]').exists()).toBe(true)
  })

  it('tells a shop with no settlements yet when orders settle', async () => {
    const wrapper = await mountPage()

    await switchTab(wrapper, 1)

    expect(wrapper.get('[data-testid="merchant-finance-settlements-empty"]').text()).toContain('确认收货 7 天后')
  })

  it('still lets a suspended or closed shop see its money and withdraw', async () => {
    useMerchantWorkspace().workspace.value = shop({ status: 'SUSPENDED', active: false, canFulfilOrders: true })
    const suspended = await mountPage()
    const notice = suspended.get('[data-testid="merchant-finance-shop-notice"]')
    expect(notice.attributes('data-restriction')).toBe('suspended')
    expect(notice.text()).toContain('不影响资金')
    // 通用停用提示说「只能查看」，这一页不用它
    expect(suspended.find('[data-testid="merchant-suspended-notice"]').exists()).toBe(false)
    expect(suspended.get('[data-testid="merchant-finance-apply"]').attributes('disabled')).toBeUndefined()

    useMerchantWorkspace().workspace.value = shop({ status: 'CLOSED', active: false, canFulfilOrders: false })
    const closed = await mountPage()
    expect(closed.get('[data-testid="merchant-finance-shop-notice"]').attributes('data-restriction')).toBe('closed')
    expect(closed.get('[data-testid="merchant-finance-shop-notice"]').text()).toContain('店铺已关闭')
    expect(closed.get('[data-testid="merchant-finance-apply"]').attributes('disabled')).toBeUndefined()
    expect(closed.find('[data-testid="merchant-finance-account-edit"]').exists()).toBe(true)
  })

  it('offers a retry instead of claiming there is no account when the overview cannot be loaded', async () => {
    api.fetchPayoutAccount.mockRejectedValueOnce(new Error('offline'))
    const wrapper = await mountPage()

    expect(wrapper.find('[data-testid="merchant-finance-overview-failed"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="merchant-finance-account-empty"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="merchant-finance-apply"]').exists()).toBe(false)

    await wrapper.get('[data-testid="merchant-finance-overview-retry"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="merchant-finance-overview-failed"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="merchant-finance-account-details"]').text()).toContain('**** 6789')
  })

  it('offers a retry when the records cannot be loaded', async () => {
    api.fetchWithdrawals.mockRejectedValueOnce(new Error('offline'))
    const wrapper = await mountPage()

    expect(wrapper.find('[data-testid="merchant-finance-withdrawals-failed"]').exists()).toBe(true)
    api.fetchWithdrawals.mockResolvedValue(pageOf([withdrawal()]))
    await wrapper.get('[data-testid="merchant-finance-withdrawals-retry"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="merchant-withdrawal-5"]').exists()).toBe(true)
  })
})
