import { apiProblem } from '../../fixtures/api-problem'
/**
 * 申请售后对话框。
 *
 * 钉住：只列允许的类型（各带一句说明）、只有一种时直接选上、两种时不替买家选；原因必填且去掉首尾空白、
 * 有字数提示；退款说明按付款方式说（积分退积分、余额退余额、在线支付退回原账户）；
 * 提交成功清空草稿并交回售后单；后端说页面过时（409）时通知页面重拉；误关后再打开原因还在。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import AfterSaleRequestDialog from '../../../app/components/commerce/AfterSaleRequestDialog.vue'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'
import { ApiError } from '../../../app/services/http'
import type { AfterSaleType } from '../../../app/features/commerce/model/afterSale'
import type { Order } from '../../../app/features/commerce/model/order'

const afterSaleApi = vi.hoisted(() => ({ requestAfterSale: vi.fn() }))
vi.mock('../../../app/features/commerce/api/afterSale', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../app/features/commerce/api/afterSale')>()),
  ...afterSaleApi
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' }, Teleport: true } }

function order(overrides: Partial<Order> = {}): Order {
  return {
    id: '42', orderNo: 'EU20260920001', buyerUserId: '7', merchantId: '41', merchantName: '夜流的小铺',
    merchantAvatarUrl: null, status: 'SHIPPED', paymentMethod: 'CASH', totalAmount: '79.8', totalPoints: 0,
    shippingAmount: '0',
    shippingPoints: 0,
    discountAmount: '0',
    paidAt: '2026-09-20T09:00:00Z', cancelledAt: null, cancelReason: null, createdAt: '2026-09-20T08:00:00Z',
    lines: [], shipment: null, ...overrides
  }
}

function mountDialog(props: { types?: AfterSaleType[], order?: Order, remaining?: number, open?: boolean } = {}) {
  return mount(AfterSaleRequestDialog, {
    props: {
      open: props.open ?? true,
      order: props.order ?? order(),
      types: props.types ?? ['REFUND_ONLY', 'RETURN_AND_REFUND'],
      remaining: props.remaining ?? 2
    },
    global
  })
}

async function typeReason(wrapper: ReturnType<typeof mount>, value: string) {
  const field = wrapper.get('[data-testid="after-sale-request-reason"]')
  ;(field.element as HTMLInputElement).value = value
  await field.trigger('input')
}

function submitButton(wrapper: ReturnType<typeof mount>) {
  return wrapper.get('[data-testid="after-sale-request-submit"]')
}

describe('AfterSaleRequestDialog', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    afterSaleApi.requestAfterSale.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
  })

  it('lists only the allowed kinds, each with what it means', () => {
    const wrapper = mountDialog({ types: ['REFUND_ONLY'] })

    const refundOnly = wrapper.get('[data-testid="after-sale-request-type-refund_only"]')
    expect(refundOnly.text()).toContain('仅退款')
    expect(refundOnly.text()).toContain('不用寄回商品')
    expect(wrapper.find('[data-testid="after-sale-request-type-return_and_refund"]').exists()).toBe(false)
    // 只有一种：直接选上
    expect(refundOnly.get('md-radio').attributes('checked')).toBeDefined()
  })

  it('explains a return as sending the item back first', () => {
    const wrapper = mountDialog()
    expect(wrapper.get('[data-testid="after-sale-request-type-return_and_refund"]').text()).toContain('先把商品寄回给店主，店主确认收到后再退款')
    // 两种都能选：要不要寄回由买家自己点，不预选
    expect(wrapper.findAll('md-radio[checked]')).toHaveLength(0)
  })

  it('says how the money comes back for each way of paying', () => {
    expect(mountDialog().get('[data-testid="after-sale-request-refund"]').text())
      .toContain('原路退回 ¥79.80 到你付款时用的账户')
    expect(mountDialog({ order: order({ paymentMethod: 'BALANCE' }) }).get('[data-testid="after-sale-request-refund"]').text())
      .toContain('退回 ¥79.80 到你的余额')
    expect(mountDialog({ order: order({ paymentMethod: 'POINTS', totalAmount: '0', totalPoints: 600 }) })
      .get('[data-testid="after-sale-request-refund"]').text()).toContain('退回 600 积分到你的积分账户')
    expect(mountDialog({ remaining: 1 }).get('[data-testid="after-sale-request-remaining"]').text()).toContain('还能申请 1 次')
  })

  it('needs both a kind and a reason, trims the reason and counts it', async () => {
    afterSaleApi.requestAfterSale.mockResolvedValue({ id: '77' })
    const wrapper = mountDialog()

    await typeReason(wrapper, '   ')
    await wrapper.get('[data-testid="after-sale-request-type-return_and_refund"] md-radio').trigger('change')
    // 只有空白不算写了原因
    expect(submitButton(wrapper).attributes('disabled')).toBeDefined()

    await typeReason(wrapper, '  尺寸不合适  ')
    expect(wrapper.get('[data-testid="after-sale-request-reason-count"]').text()).toBe('5/500')
    expect(submitButton(wrapper).attributes('disabled')).toBeUndefined()

    await submitButton(wrapper).trigger('click')
    await flushPromises()

    expect(afterSaleApi.requestAfterSale).toHaveBeenCalledWith(
      { orderId: '42', type: 'RETURN_AND_REFUND', reason: '尺寸不合适' }, expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('售后申请已提交')
    expect(wrapper.emitted('submitted')).toEqual([[{ id: '77' }]])
  })

  it('asks the page to reload when the server says the order changed, keeping the draft', async () => {
    afterSaleApi.requestAfterSale.mockRejectedValue(new ApiError(409, '这张订单申请售后的次数已达上限', 'commerce.after_sale.too_many', apiProblem(409, 'commerce.after_sale.too_many', '这张订单申请售后的次数已达上限')))
    const wrapper = mountDialog({ types: ['REFUND_ONLY'] })

    await typeReason(wrapper, '拍错了')
    await submitButton(wrapper).trigger('click')
    await flushPromises()

    expect(wrapper.emitted('stale')).toHaveLength(1)
    expect(wrapper.emitted('submitted')).toBeUndefined()
    // 草稿留着：字数提示仍按写下的原因算
    expect(wrapper.get('[data-testid="after-sale-request-reason-count"]').text()).toBe('3/500')
  })

  it('does not ask for a reload on other failures', async () => {
    afterSaleApi.requestAfterSale.mockRejectedValue(new ApiError(400, '请写明申请售后的原因', 'api.invalid_request'))
    const wrapper = mountDialog({ types: ['REFUND_ONLY'] })

    await typeReason(wrapper, '拍错了')
    await submitButton(wrapper).trigger('click')
    await flushPromises()

    expect(wrapper.emitted('stale')).toBeUndefined()
  })

  it('keeps the half-written reason when closed by mistake and reopened', async () => {
    const wrapper = mountDialog({ types: ['REFUND_ONLY'] })
    await typeReason(wrapper, '还没写完')

    await wrapper.setProps({ open: false })
    expect(wrapper.find('[data-testid="after-sale-request-dialog"]').exists()).toBe(false)
    await wrapper.setProps({ open: true })

    expect(wrapper.get('[data-testid="after-sale-request-reason"]').attributes('value')).toBe('还没写完')
  })

  it.each(['logout', 'order', 'reopen', 'unmount'])('ignores an old submission after %s', async (change) => {
    let finish!: (result: unknown) => void
    afterSaleApi.requestAfterSale.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
    const wrapper = mountDialog({ types: ['REFUND_ONLY'] })
    await typeReason(wrapper, '旧订单的原因')
    await submitButton(wrapper).trigger('click')
    if (change === 'logout') useAuthSession().invalidateSession()
    else if (change === 'order') await wrapper.setProps({ order: order({ id: '43' }) })
    else if (change === 'reopen') {
      await wrapper.setProps({ open: false })
      await wrapper.setProps({ open: true })
    } else wrapper.unmount()
    finish({ id: '77' })
    await flushPromises()
    expect(wrapper.emitted('submitted')).toBeUndefined()
    expect(feedback.success).not.toHaveBeenCalled()
    expect(afterSaleApi.requestAfterSale.mock.calls[0]![1].signal.aborted).toBe(true)
    if (change === 'logout' || change === 'order') {
      expect(wrapper.get('[data-testid="after-sale-request-reason-count"]').text()).toBe('0/500')
    }
    if (change !== 'unmount') wrapper.unmount()
  })

  it('submits attached private evidence asset IDs alongside the claim request', async () => {
    afterSaleApi.requestAfterSale.mockResolvedValue({ id: '78' })
    const wrapper = mountDialog({ types: ['REFUND_ONLY'] })

    await typeReason(wrapper, '包装破损')
    const uploader = wrapper.findComponent({ name: 'AfterSaleEvidenceUploader' })
    uploader.vm.$emit('update:modelValue', ['501', '502'])
    await flushPromises()

    await submitButton(wrapper).trigger('click')
    await flushPromises()

    expect(afterSaleApi.requestAfterSale).toHaveBeenCalledWith(
      { orderId: '42', type: 'REFUND_ONLY', reason: '包装破损', evidenceAssetIds: ['501', '502'] },
      expect.anything()
    )
    expect(wrapper.emitted('submitted')).toEqual([[{ id: '78' }]])
  })
})
