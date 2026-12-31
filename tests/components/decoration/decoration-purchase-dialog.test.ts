import { apiProblem } from '../../fixtures/api-problem'
/**
 * 买装扮的对话框。
 *
 * 钉住：列出这件收的付法与价，钱不够的置灰并给充值入口，默认选第一种付得起的；
 * 提交确认价与幂等键——失败后再点带同一个键（只成交一次），重新打开换新键；
 * 价格变了不弹错误、提示一句并通知商城重新上货；钱不够就地说清楚；买完可以直接穿上。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import DecorationPurchaseDialog from '../../../app/components/decoration/DecorationPurchaseDialog.vue'
import { ApiError } from '../../../app/services/http'
import type { DecorationItem } from '../../../app/features/decoration/model/decoration'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'

const api = vi.hoisted(() => ({ purchaseDecoration: vi.fn(), equipDecoration: vi.fn() }))
vi.mock('../../../app/features/decoration/api/decoration', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../app/features/decoration/api/decoration')>()),
  ...api
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const wallet = vi.hoisted(() => ({
  current: null as { points: number, balance: string, avatar: string | null, nickname: string } | null,
  load: vi.fn(async () => null),
  refresh: vi.fn(async () => null),
  setDecorations: vi.fn()
}))
vi.mock('../../../app/composables/user/useCurrentUserProfile', () => ({
  useCurrentUserProfile: () => ({
    profile: { get value() { return wallet.current } },
    load: wallet.load,
    refresh: wallet.refresh,
    setDecorations: wallet.setDecorations
  })
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

const FRAME: DecorationItem = {
  id: '7', kind: 'AVATAR_FRAME', name: '樱花', description: null, imageUrl: '/api/uploads/frames/sakura.png',
  titleText: null, color: null, pricePoints: 500, priceAmount: '6.00', durationDays: 30
}

const RECEIPT = {
  purchaseNo: 'D20261004080000abcd1234', itemId: '7', paymentMethod: 'BALANCE' as const,
  paidPoints: null, paidAmount: '6.00', expiresAt: null
}

function mountDialog(item: DecorationItem | null = FRAME) {
  return mount(DecorationPurchaseDialog, { props: { item, ownership: 'none' }, global })
}

function serverError(code: number, messageKey: string) {
  return new ApiError(code, messageKey, messageKey, apiProblem(code, messageKey, messageKey))
}

describe('DecorationPurchaseDialog', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    api.purchaseDecoration.mockReset()
    api.equipDecoration.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    wallet.current = { points: 300, balance: '10.00', avatar: null, nickname: '小马' }
    wallet.setDecorations.mockClear()
  })

  it('drops a purchase result after the same item has been closed and reopened', async () => {
    let resolve!: (receipt: typeof RECEIPT) => void
    api.purchaseDecoration.mockReturnValue(new Promise((res) => { resolve = res }))
    const wrapper = mountDialog()
    await wrapper.get('[data-testid="decoration-purchase-confirm"]').trigger('click')
    await wrapper.setProps({ item: null })
    await wrapper.setProps({ item: FRAME })
    resolve(RECEIPT)
    await flushPromises()
    expect(wrapper.emitted('purchased')).toBeUndefined()
    expect(feedback.success).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="decoration-purchase-receipt"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('never applies the previous account appearance after the session changes', async () => {
    api.purchaseDecoration.mockResolvedValue(RECEIPT)
    let resolve!: (appearance: { avatarFrame: null, title: null }) => void
    api.equipDecoration.mockReturnValue(new Promise((res) => { resolve = res }))
    const wrapper = mountDialog()
    await wrapper.get('[data-testid="decoration-purchase-confirm"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="decoration-purchase-wear"]').trigger('click')
    feedback.success.mockClear()
    useAuthSession().invalidateSession()
    expect(api.equipDecoration.mock.calls[0]![1].signal.aborted).toBe(true)
    resolve({ avatarFrame: null, title: null })
    await flushPromises()
    expect(wallet.setDecorations).not.toHaveBeenCalled()
    expect(feedback.success).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('lists each way to pay and picks the first one the wallet can cover', () => {
    const wrapper = mountDialog()

    const points = wrapper.get('[data-testid="wallet-pay-points"]')
    expect(points.text()).toContain('500 积分')
    expect(points.text()).toContain('积分不够')
    expect(points.get('input').attributes('disabled')).toBeDefined()
    const balance = wrapper.get('[data-testid="wallet-pay-balance"]')
    expect(balance.text()).toContain('¥6.00')
    expect(balance.text()).toContain('余额 ¥10.00')
    expect((balance.get('input').element as HTMLInputElement).checked).toBe(true)
    expect(wrapper.get('[data-testid="decoration-purchase-confirm"]').text()).toBe('确认支付 ¥6.00')
  })

  it('offers a top-up when the balance falls short and will not submit what nobody can pay', () => {
    wallet.current = { points: 0, balance: '1.00', avatar: null, nickname: '小马' }
    const wrapper = mountDialog()

    expect(wrapper.get('[data-testid="wallet-pay-recharge"] a').attributes('href')).toBe('/account/wallet')
    expect(wrapper.get('[data-testid="decoration-purchase-confirm"]').attributes('disabled')).toBeDefined()
  })

  it('directs points-only decoration shortfalls to /account/growth instead of /account/wallet', async () => {
    const pointsOnlyFrame: DecorationItem = { ...FRAME, priceAmount: null }
    wallet.current = { points: 100, balance: '99.00', avatar: null, nickname: '小马' }
    const wrapper = mountDialog(pointsOnlyFrame)

    expect(wrapper.find('[data-testid="wallet-pay-balance"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="wallet-pay-earn-points"] a').attributes('href')).toBe('/account/growth')
    expect(wrapper.find('[data-testid="wallet-pay-recharge"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="decoration-purchase-confirm"]').attributes('disabled')).toBeDefined()

    wallet.current = { points: 500, balance: '0.00', avatar: null, nickname: '小马' }
    const short = serverError(400, 'wallet.balance_insufficient')
    api.purchaseDecoration.mockRejectedValueOnce(short)
    const retryWrapper = mountDialog(pointsOnlyFrame)

    await retryWrapper.get('[data-testid="decoration-purchase-confirm"]').trigger('click')
    await flushPromises()

    expect(short.silent).toBe(true)
    expect(retryWrapper.get('[data-testid="wallet-pay-earn-points"]').text()).toContain('这次没有扣款')
    expect(retryWrapper.get('[data-testid="wallet-pay-earn-points"] a').attributes('href')).toBe('/account/growth')
    expect(retryWrapper.find('[data-testid="wallet-pay-recharge"]').exists()).toBe(false)
  })

  it('retries with the same idempotency key and uses a new one next time', async () => {
    api.purchaseDecoration.mockRejectedValueOnce(serverError(503, 'common.unavailable')).mockResolvedValueOnce(RECEIPT)
    const wrapper = mountDialog()

    await wrapper.get('[data-testid="decoration-purchase-confirm"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="decoration-purchase-confirm"]').trigger('click')
    await flushPromises()

    const [first, second] = api.purchaseDecoration.mock.calls.map(call => call[0])
    expect(first).toMatchObject({ itemId: '7', paymentMethod: 'BALANCE', confirmedPrice: '6.00' })
    expect(second.idempotencyKey).toBe(first.idempotencyKey)
    expect(wrapper.emitted('purchased')).toEqual([[RECEIPT]])

    await wrapper.setProps({ item: null })
    await wrapper.setProps({ item: FRAME })
    api.purchaseDecoration.mockResolvedValueOnce(RECEIPT)
    await wrapper.get('[data-testid="decoration-purchase-confirm"]').trigger('click')
    await flushPromises()
    expect(api.purchaseDecoration.mock.calls[2]?.[0].idempotencyKey).not.toBe(first.idempotencyKey)
  })

  it('asks the shop to restock when the price moved, without an error popup', async () => {
    const changed = serverError(409, 'decoration.price_changed')
    api.purchaseDecoration.mockRejectedValueOnce(changed)
    const wrapper = mountDialog()

    await wrapper.get('[data-testid="decoration-purchase-confirm"]').trigger('click')
    await flushPromises()

    expect(changed.silent).toBe(true)
    expect(feedback.warning).toHaveBeenCalledWith('价格刚刚有变动，这次没有扣款。已为你刷新，请看过新价格再买。')
    expect(wrapper.emitted('price-changed')).toHaveLength(1)
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('explains a wallet that just ran short instead of a generic error', async () => {
    const short = serverError(400, 'wallet.balance_insufficient')
    api.purchaseDecoration.mockRejectedValueOnce(short)
    const wrapper = mountDialog()

    await wrapper.get('[data-testid="decoration-purchase-confirm"]').trigger('click')
    await flushPromises()

    expect(short.silent).toBe(true)
    expect(wrapper.get('[data-testid="wallet-pay-recharge"]').text()).toContain('这次没有扣款')
    expect(wrapper.emitted('purchased')).toBeUndefined()
  })

  it('lets the buyer wear it right after buying', async () => {
    const appearance = { avatarFrame: { itemId: '7', name: '樱花', imageUrl: '/api/uploads/frames/sakura.png' }, title: null }
    api.purchaseDecoration.mockResolvedValueOnce(RECEIPT)
    api.equipDecoration.mockResolvedValueOnce(appearance)
    const wrapper = mountDialog()

    await wrapper.get('[data-testid="decoration-purchase-confirm"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="decoration-purchase-receipt"]').text()).toContain('永久有效。购买单号 D20261004080000abcd1234')
    await wrapper.get('[data-testid="decoration-purchase-wear"]').trigger('click')
    await flushPromises()

    expect(api.equipDecoration).toHaveBeenCalledWith('7', expect.anything())
    expect(wallet.setDecorations).toHaveBeenCalledWith(appearance)
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
