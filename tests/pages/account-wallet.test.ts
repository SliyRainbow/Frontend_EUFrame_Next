import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { submitPaymentForm } from '../../app/features/commerce/api/paymentSubmit'
import { paymentForm } from '../fixtures/payment-form'
/**
 * 钱包页：余额充值。
 *
 * 钉住：充值对话框的金额校验（>0、最多两位小数）、创建充值单后跳易支付、
 * 回跳落地（?recharged=1&payNo=…）自动 sync 并按结果刷新余额与流水、清 query。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import WalletPage from '../../app/pages/account/wallet.vue'
import { WALLET_HISTORY_PAGE_SIZE } from '../../app/composables/user/useWalletHistory'

vi.mock('../../app/features/commerce/api/paymentSubmit', () => ({ submitPaymentForm: vi.fn() }))

const rechargeSettings = ref({ recharge: { presetAmounts: ['80', '0.01'], notice: 'First line\n<em>Second line</em>' } })
vi.mock('../../app/composables/system/useSiteSettings', () => ({
  useSiteSettings: () => ({ settings: rechargeSettings, ensureLoaded: vi.fn() })
}))

const walletApi = vi.hoisted(() => ({ fetchWalletHistory: vi.fn() }))
vi.mock('../../app/features/user/api/wallet', () => walletApi)

vi.mock('../../app/features/commerce/api/paymentChannels', () => ({ fetchPaymentChannels: vi.fn(async () => ['ALIPAY', 'WECHAT']) }))
const rechargeApi = vi.hoisted(() => ({
  createWalletRecharge: vi.fn(),
  syncWalletRecharge: vi.fn()
}))
vi.mock('../../app/features/commerce/api/walletRecharge', () => rechargeApi)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const authState = { isAuthenticated: ref(true), sessionKey: ref('session-1'), currentUser: ref<{ id: string } | null>({ id: '1' }) }
vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => authState
}))

const profileState = { profile: ref<{ balance: string } | null>(null), refresh: vi.fn(async () => null) }
vi.mock('../../app/composables/user/useCurrentUserProfile', () => ({
  useCurrentUserProfile: () => profileState
}))

// ModalDialog 内容是 Teleport 出去的；打桩后才能在 wrapper 里查到
const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

function emptyPage() {
  return { content: [], totalElements: 0, totalPages: 0, number: 0, size: WALLET_HISTORY_PAGE_SIZE, first: true, last: true, empty: true }
}

function setAmount(wrapper: ReturnType<typeof mount>, value: string) {
  const field = wrapper.get('[data-testid="account-wallet-recharge-amount"]')
  ;(field.element as HTMLElement & { value: string }).value = value
  return field.trigger('input')
}

describe('AccountWalletPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    authState.isAuthenticated.value = true
    authState.sessionKey.value = 'session-1'
    authState.currentUser.value = { id: '1' }
    walletApi.fetchWalletHistory.mockReset()
    walletApi.fetchWalletHistory.mockResolvedValue(emptyPage())
    rechargeApi.createWalletRecharge.mockReset()
    rechargeApi.syncWalletRecharge.mockReset()
    profileState.profile.value = { balance: '100.00' }
    profileState.refresh.mockReset().mockResolvedValue(null)
    for (const spy of Object.values(feedback)) spy.mockClear()
    setMockRoute({ path: '/account/wallet', query: {} })
  })

  it('shows administrator-defined shortcuts and plain text, then charges only the buyer-selected amount', async () => {
    const wrapper = mount(WalletPage, { global })
    await wrapper.get('[data-testid="account-wallet-recharge"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    const dialog = wrapper.get('[data-testid="account-wallet-recharge-dialog"]')
    const buttons = dialog.findAll('button[aria-pressed]')
    expect(buttons.map(button => button.text())).toEqual(['¥80', '¥0.01'])
    expect(dialog.get('aside p').text()).toBe('First line\n<em>Second line</em>')
    expect(dialog.find('aside em').exists()).toBe(false)
    await buttons[0]!.trigger('click')
    expect(buttons[0]!.attributes('aria-pressed')).toBe('true')
    await setAmount(wrapper, '50000.01')
    expect(dialog.get('[data-testid="account-wallet-recharge-confirm"]').attributes('disabled')).toBeDefined()
    await buttons[1]!.trigger('click')
    await dialog.get('[data-testid="payment-channel-wechat"]').trigger('change')
    rechargeApi.createWalletRecharge.mockResolvedValueOnce({ payment: paymentForm() })
    await dialog.get('[data-testid="account-wallet-recharge-confirm"]').trigger('click')
    await flushPromises()
    expect(rechargeApi.createWalletRecharge).toHaveBeenCalledWith('0.01', 'WECHAT', expect.anything())
    wrapper.unmount()
  })

  it('opens points directly and reuses loaded records when the route switches assets', async () => {
    setMockRoute({ query: { tab: 'points' } })
    const wrapper = mount(WalletPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="wallet-tab-points"]').attributes('aria-pressed')).toBe('true')
    expect(walletApi.fetchWalletHistory).toHaveBeenCalledOnce()
    expect(walletApi.fetchWalletHistory).toHaveBeenLastCalledWith({ page: 1, size: WALLET_HISTORY_PAGE_SIZE, type: 'POINTS' }, expect.anything())

    setMockRoute({ query: {} })
    await flushPromises()
    expect(wrapper.get('[data-testid="wallet-tab-balance"]').attributes('aria-pressed')).toBe('true')
    expect(walletApi.fetchWalletHistory).toHaveBeenLastCalledWith({ page: 1, size: WALLET_HISTORY_PAGE_SIZE, type: 'BALANCE' }, expect.anything())

    setMockRoute({ query: { tab: 'points' } })
    await flushPromises()
    expect(wrapper.get('[data-testid="wallet-tab-points"]').attributes('aria-pressed')).toBe('true')
    expect(walletApi.fetchWalletHistory).toHaveBeenCalledTimes(2)
  })

  it('tracks the selected asset when the query arrives before the page path during navigation', async () => {
    setMockRoute({ path: '/account/orders', query: {} })
    const wrapper = mount(WalletPage, { global })
    await flushPromises()

    setMockRoute({ query: { tab: 'points' } })
    await flushPromises()
    setMockRoute({ path: '/account/wallet' })
    await flushPromises()

    expect(wrapper.get('[data-testid="wallet-tab-points"]').attributes('aria-pressed')).toBe('true')
    expect(walletApi.fetchWalletHistory).toHaveBeenLastCalledWith({ page: 1, size: WALLET_HISTORY_PAGE_SIZE, type: 'POINTS' }, expect.anything())
  })

  it('preserves the recharge reference when selecting a record tab', async () => {
    setMockRoute({ query: { payNo: 'R42' } })
    rechargeApi.syncWalletRecharge.mockRejectedValueOnce(new Error('gateway unavailable'))
    const wrapper = mount(WalletPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="wallet-tab-points"]').trigger('click')

    expect(useRouter().push).toHaveBeenCalledWith(expect.objectContaining({
      path: '/account/wallet', query: { payNo: 'R42', tab: 'points' }
    }))
    expect(wrapper.find('[data-testid="account-wallet-recharge-retry"]').exists()).toBe(true)
    expect(rechargeApi.syncWalletRecharge).toHaveBeenCalledOnce()
  })

  it('keeps the selected points tab when a pending recharge is confirmed', async () => {
    setMockRoute({ query: { payNo: 'R42' } })
    let completeRecharge!: (value: unknown) => void
    rechargeApi.syncWalletRecharge.mockReturnValueOnce(new Promise((resolve) => { completeRecharge = resolve }))
    const wrapper = mount(WalletPage, { global })
    await flushPromises()

    setMockRoute({ query: { payNo: 'R42', tab: 'points' } })
    await flushPromises()
    completeRecharge({ payNo: 'R42', status: 'PAID', amount: '0.10', paidAt: null })
    await flushPromises()

    expect(useRouter().replace).toHaveBeenCalledWith({ query: { tab: 'points' } })
    expect(wrapper.get('[data-testid="wallet-tab-points"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-testid="recharge-receipt-amount"]').text()).toBe('+ ¥0.10')
    expect(walletApi.fetchWalletHistory).toHaveBeenLastCalledWith({ page: 1, size: WALLET_HISTORY_PAGE_SIZE, type: 'BALANCE' }, expect.anything())
  })

  it('renders the maximum balance and signed cent movements without numeric rounding', async () => {
    const maximum = '99999999999999999.99'
    profileState.profile.value = { balance: maximum }
    walletApi.fetchWalletHistory.mockResolvedValue({ ...emptyPage(), empty: false, totalElements: 2, totalPages: 1, content: [
      { id: '1', userId: '1', type: 'BALANCE', amount: maximum, description: 'large amount', createTime: '' },
      { id: '2', userId: '1', type: 'BALANCE', amount: '-0.01', description: 'one cent', createTime: '' }
    ] })
    const wrapper = mount(WalletPage, { global })
    await flushPromises()
    expect(wrapper.text()).toContain(maximum)
    expect(wrapper.findAll('li span.font-mono').map(row => row.text())).toEqual(['+' + maximum, '-0.01'])
    expect(wrapper.text()).not.toContain('100000000000000000.00')
  })

  it('validates the amount before creating the recharge, then redirects to epay', async () => {
    rechargeApi.createWalletRecharge.mockResolvedValue({
      payNo: 'P1001',
      payment: paymentForm(),
      amount: '0.10'
    })
    const submitSpy = vi.mocked(submitPaymentForm)
    const wrapper = mount(WalletPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="account-wallet-recharge"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    // 每次输入后重新查询按钮：对话框内容重渲染后，早先捕获的节点引用会过期
    const confirmDisabled = () => wrapper.get('[data-testid="account-wallet-recharge-confirm"]').attributes('disabled')
    // 空、0、三位小数都不给过（分是最小单位）
    expect(confirmDisabled()).toBeDefined()
    await setAmount(wrapper, '0')
    expect(confirmDisabled()).toBeDefined()
    await setAmount(wrapper, '1.005')
    expect(confirmDisabled()).toBeDefined()

    await setAmount(wrapper, '0.10')
    expect(confirmDisabled()).toBeUndefined()
    await wrapper.get('[data-testid="account-wallet-recharge-confirm"]').trigger('click')
    await flushPromises()

    // 金额字符串原样上送，不过 number
    expect(rechargeApi.createWalletRecharge).toHaveBeenCalledWith('0.10', 'ALIPAY', expect.anything())
    expect(submitSpy).toHaveBeenCalledWith(paymentForm())
    submitSpy.mockReset()
  })

  it('syncs the recharge on the return landing, refreshes balance and history, and cleans the query', async () => {
    setMockRoute({ path: '/account/wallet', query: { payNo: 'P1001' } })
    rechargeApi.syncWalletRecharge.mockResolvedValue({
      payNo: 'P1001',
      status: 'PAID',
      amount: '0.10',
      paidAt: '2026-09-21T08:05:00Z'
    })
    const router = useRouter()

    const wrapper = mount(WalletPage, { global })
    await flushPromises()

    expect(rechargeApi.syncWalletRecharge).toHaveBeenCalledWith('P1001', expect.anything())
    // 成功确认并刷新余额后才清理回跳参数。
    expect(router.replace).toHaveBeenCalledWith({ query: {} })
    expect(feedback.success).toHaveBeenCalledOnce()
    expect(wrapper.get('[data-testid="account-wallet-recharge-success"]').text()).toContain('充值成功')
    expect(wrapper.get('[data-testid="recharge-receipt-amount"]').text()).toBe('+ ¥0.10')
    expect(feedback.success).toHaveBeenCalledWith({ title: '充值成功', description: '¥0.10 已到账' })
    // 余额与流水都变了：强制刷新，别展示缓存里的旧余额
    expect(profileState.refresh).toHaveBeenCalledOnce()
    // 进页一次 + 充值成功后重拉一次
    expect(walletApi.fetchWalletHistory).toHaveBeenCalledTimes(2)
  })

  it('shows a pending toast when the recharge is still unconfirmed', async () => {
    setMockRoute({ path: '/account/wallet', query: { payNo: 'P1001' } })
    rechargeApi.syncWalletRecharge.mockResolvedValue({
      payNo: 'P1001',
      status: 'CREATED',
      amount: '0.10',
      paidAt: null
    })

    const wrapper = mount(WalletPage, { global })
    await flushPromises()

    expect(feedback.info).toHaveBeenCalledOnce()
    expect(profileState.refresh).not.toHaveBeenCalled()
    expect(useRouter().replace).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="account-wallet-recharge-retry"]').exists()).toBe(true)
  })

  it('keeps the payment reference after a query failure and retries the same recharge', async () => {
    setMockRoute({ path: '/account/wallet', query: { payNo: 'R1001' } })
    rechargeApi.syncWalletRecharge.mockRejectedValueOnce(new Error('gateway unavailable'))
      .mockResolvedValueOnce({ payNo: 'R1001', status: 'PAID', amount: '0.10', paidAt: '2026-09-21T08:05:00Z' })
    const wrapper = mount(WalletPage, { global })
    await flushPromises()

    expect(useRouter().replace).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="account-wallet-recharge-status"]').text()).toContain('暂时无法确认充值结果')
    await wrapper.get('[data-testid="account-wallet-recharge-retry"]').trigger('click')
    await flushPromises()

    expect(rechargeApi.syncWalletRecharge).toHaveBeenNthCalledWith(2, 'R1001', expect.anything())
    expect(profileState.refresh).toHaveBeenCalledOnce()
    expect(useRouter().replace).toHaveBeenCalledWith({ query: {} })
    expect(rechargeApi.createWalletRecharge).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="account-wallet-recharge-status"]').exists()).toBe(false)
  })

  it('discards a late recharge response after leaving the page', async () => {
    setMockRoute({ path: '/account/wallet', query: { payNo: 'R1001' } })
    let resolve!: (value: unknown) => void
    rechargeApi.syncWalletRecharge.mockReturnValue(new Promise((done) => { resolve = done }))
    const wrapper = mount(WalletPage, { global })
    await flushPromises()
    wrapper.unmount()
    resolve({ payNo: 'R1001', status: 'PAID', amount: '0.10', paidAt: '2026-09-21T08:05:00Z' })
    await flushPromises()

    expect(profileState.refresh).not.toHaveBeenCalled()
    expect(useRouter().replace).not.toHaveBeenCalled()
    expect(feedback.success).not.toHaveBeenCalled()
  })

  it('ignores the landing params when payNo is missing', async () => {
    setMockRoute({ path: '/account/wallet', query: { recharged: '1' } })

    mount(WalletPage, { global })
    await flushPromises()

    expect(rechargeApi.syncWalletRecharge).not.toHaveBeenCalled()
  })

  it.each([
    '?payNo=R20260921152304b026a3d4&out_trade_no=R20260921152304b026a3d4&trade_status=TRADE_SUCCESS&money=999',
    '?out_trade_no=R20260921152304b026a3d4&trade_status=TRADE_SUCCESS',
    '?payNo=R20260921152304b026a3d4'
  ])('confirms the recharge from the return reference in %s', async (query) => {
    setMockRoute({ path: '/account/wallet', query: Object.fromEntries(new URLSearchParams(query)) })
    rechargeApi.syncWalletRecharge.mockResolvedValue({ payNo: 'R20260921152304b026a3d4', status: 'PAID', amount: '0.01', paidAt: null })
    const wrapper = mount(WalletPage, { global })
    await flushPromises()

    expect(rechargeApi.syncWalletRecharge).toHaveBeenCalledOnce()
    expect(rechargeApi.syncWalletRecharge).toHaveBeenCalledWith('R20260921152304b026a3d4', expect.anything())
    expect(wrapper.get('[data-testid="recharge-receipt-amount"]').text()).toBe('+ ¥0.01')
    expect(useRouter().replace).toHaveBeenCalledWith({ query: {} })
    wrapper.unmount()
  })

  it('does not treat a successful return parameter as payment proof', async () => {
    setMockRoute({ path: '/account/wallet', query: { payNo: 'R1001', trade_status: 'TRADE_SUCCESS' } })
    rechargeApi.syncWalletRecharge.mockResolvedValue({ payNo: 'R1001', status: 'CREATED', amount: '0.10', paidAt: null })
    const wrapper = mount(WalletPage, { global })
    await flushPromises()
    expect(wrapper.find('[data-testid="account-wallet-recharge-success"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="account-wallet-recharge-retry"]').exists()).toBe(true)
    expect(feedback.success).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('confirms a delayed payment automatically and stops once paid', async () => {
    vi.useFakeTimers()
    setMockRoute({ path: '/account/wallet', query: { payNo: 'R1001' } })
    rechargeApi.syncWalletRecharge
      .mockResolvedValueOnce({ payNo: 'R1001', status: 'CREATED', amount: '0.01', paidAt: null })
      .mockResolvedValue({ payNo: 'R1001', status: 'PAID', amount: '0.01', paidAt: null })
    const wrapper = mount(WalletPage, { global })
    await flushPromises()
    await vi.advanceTimersByTimeAsync(1500)
    await flushPromises()
    expect(wrapper.find('[data-testid="account-wallet-recharge-success"]').exists()).toBe(true)
    await vi.advanceTimersByTimeAsync(30000)
    expect(rechargeApi.syncWalletRecharge).toHaveBeenCalledTimes(2)
  })

  it('bounds automatic queries and keeps manual confirmation available', async () => {
    vi.useFakeTimers()
    setMockRoute({ path: '/account/wallet', query: { payNo: 'R1001' } })
    rechargeApi.syncWalletRecharge.mockResolvedValue({ payNo: 'R1001', status: 'CREATED', amount: '0.01', paidAt: null })
    const wrapper = mount(WalletPage, { global })
    await flushPromises()
    await vi.advanceTimersByTimeAsync(30000)
    expect(rechargeApi.syncWalletRecharge).toHaveBeenCalledTimes(4)
    expect(wrapper.find('[data-testid="account-wallet-recharge-retry"]').exists()).toBe(true)
    expect(useRouter().replace).not.toHaveBeenCalled()
  })

  it('resumes return confirmation after session revalidation without showing a late response', async () => {
    setMockRoute({ path: '/account/wallet', query: { payNo: 'R1001' } })
    let finishOld!: (value: unknown) => void
    rechargeApi.syncWalletRecharge
      .mockReturnValueOnce(new Promise((resolve) => { finishOld = resolve }))
      .mockResolvedValueOnce({ payNo: 'R1001', status: 'PAID', amount: '0.01', paidAt: null })
    const wrapper = mount(WalletPage, { global })
    await flushPromises()
    authState.sessionKey.value = 'session-2'
    await flushPromises()
    expect(rechargeApi.syncWalletRecharge).toHaveBeenCalledTimes(2)
    finishOld({ payNo: 'R1001', status: 'CREATED', amount: '0.01', paidAt: null })
    await flushPromises()
    expect(wrapper.get('[data-testid="recharge-receipt-amount"]').text()).toBe('+ ¥0.01')
    expect(feedback.success).toHaveBeenCalledOnce()
  })

  it('clears the receipt when the account changes and cancels pending automatic queries on unmount', async () => {
    vi.useFakeTimers()
    setMockRoute({ path: '/account/wallet', query: { payNo: 'R1001' } })
    rechargeApi.syncWalletRecharge.mockResolvedValue({ payNo: 'R1001', status: 'CREATED', amount: '0.01', paidAt: null })
    const wrapper = mount(WalletPage, { global })
    await flushPromises()
    authState.isAuthenticated.value = false
    authState.currentUser.value = null
    authState.sessionKey.value = 'logged-out'
    await flushPromises()
    expect(wrapper.find('[data-testid="account-wallet-recharge-status"]').exists()).toBe(false)
    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(30000)
    expect(rechargeApi.syncWalletRecharge).toHaveBeenCalledOnce()
  })

  it('shows the confirmed receipt immediately while refreshing the balance', async () => {
    setMockRoute({ path: '/account/wallet', query: { payNo: 'R1001' } })
    rechargeApi.syncWalletRecharge.mockResolvedValue({ payNo: 'R1001', status: 'PAID', amount: '0.10', paidAt: null })
    let completeRefresh!: () => void
    profileState.refresh.mockImplementationOnce(() => new Promise((resolve) => { completeRefresh = () => resolve(null) }))
    const wrapper = mount(WalletPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="account-wallet-recharge-success"]').text()).toContain('正在更新余额')
    expect(wrapper.get('[data-testid="recharge-receipt-amount"]').text()).toBe('+ ¥0.10')
    expect(feedback.success).toHaveBeenCalledOnce()
    completeRefresh()
    await flushPromises()
    expect(wrapper.find('[data-testid="account-wallet-recharge-success"]').exists()).toBe(true)

    await wrapper.get('[data-testid="recharge-receipt-dismiss"]').trigger('click')
    expect(wrapper.find('[data-testid="account-wallet-recharge-success"]').exists()).toBe(false)
  })

  it('keeps a successful receipt when refreshing the profile fails, and retries only the refresh', async () => {
    setMockRoute({ path: '/account/wallet', query: { payNo: 'R1001' } })
    rechargeApi.syncWalletRecharge.mockResolvedValue({ payNo: 'R1001', status: 'PAID', amount: '0.10', paidAt: null })
    profileState.refresh.mockRejectedValueOnce(new Error('profile unavailable'))
    const wrapper = mount(WalletPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="recharge-receipt-refresh-error"]').text()).toContain('充值已到账')
    expect(wrapper.find('[data-testid="account-wallet-recharge-retry"]').exists()).toBe(false)
    expect(feedback.error).not.toHaveBeenCalled()
    await wrapper.get('[data-testid="recharge-receipt-refresh"]').trigger('click')
    await flushPromises()

    expect(profileState.refresh).toHaveBeenCalledTimes(2)
    expect(rechargeApi.syncWalletRecharge).toHaveBeenCalledOnce()
    expect(wrapper.find('[data-testid="recharge-receipt-refresh-error"]').exists()).toBe(false)
  })

  it('omits dead withdraw and buy-points actions and links the points card to growth tasks', async () => {
    const wrapper = mount(WalletPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="account-wallet-recharge"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('提现')
    expect(wrapper.text()).not.toContain('购买积分')
    expect(wrapper.text()).toContain('做任务赚积分')

    const earnPointsLink = wrapper.get('[data-testid="account-wallet-earn-points"]')
    expect(earnPointsLink.element.tagName).toBe('A')
    expect(earnPointsLink.attributes('href')).toBe('/account/growth')
    expect(earnPointsLink.text()).toBe('去赚积分')
  })

  it('lazy-loads WalletRechargeDialog via defineAsyncComponent and defers mounting until first open', async () => {
    const source = readFileSync(resolve(process.cwd(), 'app/pages/account/wallet.vue'), 'utf8')
    expect(source).not.toMatch(/^\s*import\s+[^\n]*WalletRechargeDialog\.vue/m)
    expect(source).toContain('defineAsyncComponent(() => import(\'../../components/commerce/WalletRechargeDialog.vue\'))')
    expect(source).toContain('v-if="rechargeDialogMounted || rechargeOpen"')

    const wrapper = mount(WalletPage, { global })
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(wrapper.findComponent({ name: 'WalletRechargeDialog' }).exists()).toBe(false)
    expect(wrapper.find('[data-testid="account-wallet-recharge-dialog"]').exists()).toBe(false)

    await wrapper.get('[data-testid="account-wallet-recharge"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(wrapper.findComponent({ name: 'WalletRechargeDialog' }).exists()).toBe(true)
    expect(wrapper.find('[data-testid="account-wallet-recharge-dialog"]').exists()).toBe(true)

    wrapper.findComponent({ name: 'WalletRechargeDialog' }).vm.$emit('close')
    await flushPromises()
    expect(wrapper.find('[data-testid="account-wallet-recharge-dialog"]').exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'WalletRechargeDialog' }).exists()).toBe(true)

    authState.sessionKey.value = 'session-2'
    await flushPromises()
    expect(wrapper.findComponent({ name: 'WalletRechargeDialog' }).exists()).toBe(false)
    wrapper.unmount()
  })
})
