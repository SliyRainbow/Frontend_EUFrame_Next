/**
 * 买内容通行证的对话框。
 *
 * 钉住：写出买下之后到哪天；成人分级不勾「已满 18 周岁」不能提交；升级后更早到期的要写清两边的日期、
 * 不勾同意不能提交；提交的确认价、两项同意与幂等键（失败重试带同一个）；页面过时了不弹错误、提示并通知重拿；
 * 钱不够就地说清楚；买完写出单号。
 */
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import ContentPassPurchaseDialog from '../../../app/components/content-pass/ContentPassPurchaseDialog.vue'
import { ApiError } from '../../../app/services/http'
import type { MyPass, PassPlanOffer } from '../../../app/features/content-pass/model/content-pass'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'

const api = vi.hoisted(() => ({ purchasePass: vi.fn() }))
vi.mock('../../../app/features/content-pass/api/content-pass', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../app/features/content-pass/api/content-pass')>()),
  ...api
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const wallet = vi.hoisted(() => ({
  current: null as { points: number; balance: string } | null,
  load: vi.fn(async () => null),
  refresh: vi.fn(async () => null)
}))
vi.mock('../../../app/composables/user/useCurrentUserProfile', () => ({
  useCurrentUserProfile: () => ({
    profile: { get value() { return wallet.current } },
    load: wallet.load,
    refresh: wallet.refresh
  })
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

const TEEN_FOR_A_YEAR: MyPass = {
  rating: 'TEEN', method: 'PURCHASE', grantedAt: '2026-09-01T00:00:00Z', expiresAt: '2027-09-01T00:00:00Z', active: true
}

function offer(overrides: Partial<PassPlanOffer> = {}): PassPlanOffer {
  return {
    id: '3', name: '成人月卡', description: null, rating: 'ADULT', durationDays: 30, pricePoints: 500, priceAmount: '6.00',
    ageAttestationRequired: true, change: 'UPGRADE', resultingExpiresAt: '2026-11-04T08:00:00Z', shortensCurrent: true,
    unavailableReason: null, ...overrides
  }
}

const RECEIPT = {
  purchaseNo: 'P20261005080000abcd1234', planId: '3', rating: 'ADULT' as const, change: 'UPGRADE' as const,
  paymentMethod: 'POINTS' as const, paidPoints: 500, paidAmount: null, expiresAt: '2026-11-04T08:00:00Z'
}

function mountDialog(target: PassPlanOffer = offer()) {
  return mount(ContentPassPurchaseDialog, { props: { offer: target, current: TEEN_FOR_A_YEAR }, global })
}

async function check(wrapper: VueWrapper, testId: string) {
  const box = wrapper.get(`[data-testid="${testId}"]`)
  ;(box.element as HTMLInputElement & { checked: boolean }).checked = true
  await box.trigger('change')
}

function confirmButton(wrapper: VueWrapper) {
  return wrapper.get('[data-testid="content-pass-purchase-confirm"]')
}

describe('ContentPassPurchaseDialog', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    api.purchasePass.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    wallet.current = { points: 800, balance: '10.00' }
  })

  it('does not show a completed payment or refresh a new session after logout', async () => {
    let resolve!: (receipt: typeof RECEIPT) => void
    api.purchasePass.mockReturnValue(new Promise(res => { resolve = res }))
    const wrapper = mountDialog(offer({ ageAttestationRequired: false, shortensCurrent: false }))
    await confirmButton(wrapper).trigger('click')
    const signal = api.purchasePass.mock.calls[0]![1].signal as AbortSignal
    wallet.refresh.mockClear()
    useAuthSession().invalidateSession()
    expect(signal.aborted).toBe(true)
    resolve(RECEIPT)
    await flushPromises()
    expect(wrapper.emitted('purchased')).toBeUndefined()
    expect(feedback.success).not.toHaveBeenCalled()
    expect(wallet.refresh).not.toHaveBeenCalled()
    expect(wrapper.emitted('close')).toHaveLength(1)
    wrapper.unmount()
  })

  it('does not let an old receipt replace a reopened purchase', async () => {
    let resolve!: (receipt: typeof RECEIPT) => void
    api.purchasePass.mockReturnValue(new Promise(res => { resolve = res }))
    const target = offer({ ageAttestationRequired: false, shortensCurrent: false })
    const wrapper = mountDialog(target)
    await confirmButton(wrapper).trigger('click')
    await wrapper.setProps({ offer: null })
    await wrapper.setProps({ offer: target })
    resolve(RECEIPT)
    await flushPromises()
    expect(wrapper.emitted('purchased')).toBeUndefined()
    expect(wrapper.find('[data-testid="content-pass-purchase-receipt"]').exists()).toBe(false)
    expect(confirmButton(wrapper).attributes('disabled')).toBeUndefined()
    wrapper.unmount()
  })

  it('says how the upgrade ends sooner and waits for both consents', async () => {
    const wrapper = mountDialog()

    expect(wrapper.get('[data-testid="content-pass-purchase-result"]').text()).toBe('买下后：仅限成人通行证，有效期至 2026/11/04')
    expect(wrapper.get('[data-testid="content-pass-purchase-shorter"]').text())
      .toContain('你现在的青少年通行证有效期至 2027/09/01；升级后仅限成人通行证有效期至 2026/11/04')
    expect(confirmButton(wrapper).attributes('disabled')).toBeDefined()
    await check(wrapper, 'content-pass-age-attested')
    expect(confirmButton(wrapper).attributes('disabled')).toBeDefined()
    await check(wrapper, 'content-pass-accept-shorter')
    expect(confirmButton(wrapper).attributes('disabled')).toBeUndefined()
    expect(confirmButton(wrapper).text()).toBe('确认支付 500 积分')
  })

  it('asks for nothing extra when buying a teen pass that does not cut anything short', () => {
    const wrapper = mountDialog(offer({ rating: 'TEEN', ageAttestationRequired: false, change: 'GRANT', shortensCurrent: false }))

    expect(wrapper.find('[data-testid="content-pass-purchase-age"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="content-pass-purchase-shorter"]').exists()).toBe(false)
    expect(confirmButton(wrapper).attributes('disabled')).toBeUndefined()
  })

  it('submits the consents and retries with the same key', async () => {
    api.purchasePass.mockRejectedValueOnce(new ApiError(503, 'x', { code: 503, message: 'x', messageKey: 'common.unavailable', data: null }))
      .mockResolvedValueOnce(RECEIPT)
    const wrapper = mountDialog()
    await check(wrapper, 'content-pass-age-attested')
    await check(wrapper, 'content-pass-accept-shorter')

    await confirmButton(wrapper).trigger('click')
    await flushPromises()
    await confirmButton(wrapper).trigger('click')
    await flushPromises()

    const [first, second] = api.purchasePass.mock.calls.map(call => call[0])
    expect(first).toMatchObject({ planId: '3', paymentMethod: 'POINTS', confirmedPrice: '500', acceptShorterPass: true, ageAttested: true })
    expect(second.idempotencyKey).toBe(first.idempotencyKey)
    expect(wrapper.emitted('purchased')).toEqual([[RECEIPT]])
    expect(wrapper.get('[data-testid="content-pass-purchase-receipt"]').text()).toContain('购买单号 P20261005080000abcd1234')
  })

  it('asks the page to reload when the offer went stale, without an error popup', async () => {
    const stale = new ApiError(409, 'x', { code: 409, message: 'x', messageKey: 'content_pass.price_changed', data: null })
    api.purchasePass.mockRejectedValueOnce(stale)
    const wrapper = mountDialog(offer({ shortensCurrent: false }))
    await check(wrapper, 'content-pass-age-attested')

    await confirmButton(wrapper).trigger('click')
    await flushPromises()

    expect(stale.silent).toBe(true)
    expect(feedback.warning).toHaveBeenCalledWith('价格或你的通行证刚刚有变动，这次没有扣款。已为你刷新，请看过再买。')
    expect(wrapper.emitted('stale')).toHaveLength(1)
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('explains a wallet that just ran short', async () => {
    const short = new ApiError(400, 'x', { code: 400, message: 'x', messageKey: 'wallet.balance_insufficient', data: null })
    api.purchasePass.mockRejectedValueOnce(short)
    const wrapper = mountDialog(offer({ shortensCurrent: false }))
    await check(wrapper, 'content-pass-age-attested')

    await confirmButton(wrapper).trigger('click')
    await flushPromises()

    expect(short.silent).toBe(true)
    expect(wrapper.get('[data-testid="wallet-pay-recharge"]').text()).toContain('这次没有扣款')
    expect(wrapper.emitted('purchased')).toBeUndefined()
  })
})
