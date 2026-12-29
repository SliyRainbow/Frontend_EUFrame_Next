/**
 * 售后时间线与退款记录（买家、店主两侧共用）。
 *
 * 钉住：每一步写明谁做的（买家/店主/平台/系统）、状态名按视角说；页面别处已经摆出来的话不重复；
 * 退款中途的留痕按进展类型说一句（重新发起、没退成、结果不明），不展示通道原话；退款记录写明单号、方式、金额或积分、状态，
 * 没退成与结果不明只说平台正在处理，不给通道的原因。
 */
import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import AfterSaleRefundList from '../../../app/components/commerce/AfterSaleRefundList.vue'
import AfterSaleTimeline from '../../../app/components/commerce/AfterSaleTimeline.vue'
import type { AfterSaleEvent, Refund } from '../../../app/features/commerce/model/afterSale'

function event(overrides: Partial<AfterSaleEvent>): AfterSaleEvent {
  return { from: null, to: 'REQUESTED', actor: 'BUYER', actorId: '21', note: null, refundProgress: null, createdAt: '2026-10-01T08:00:00Z', ...overrides }
}

function refund(overrides: Partial<Refund>): Refund {
  return {
    id: '3', refundNo: 'RF20261001080000a1b2', orderId: '9', orderNo: '202610010001', afterSaleId: '5',
    payNo: null, channelTradeNo: null, method: 'BALANCE', amount: '79.8', points: null, status: 'SUCCEEDED',
    failureReason: null, createdAt: '2026-10-01T08:00:00Z', finishedAt: '2026-10-01T08:00:01Z', ...overrides
  }
}

const TIMELINE: AfterSaleEvent[] = [
  event({}),
  event({ from: 'REQUESTED', to: 'REJECTED', actor: 'MERCHANT', actorId: '11', note: '商品已拆封' }),
  event({ from: 'REJECTED', to: 'ESCALATED', actor: 'BUYER' }),
  event({ from: 'ESCALATED', to: 'REFUNDING', actor: 'ADMIN', actorId: '1', note: '核实后支持买家' }),
  event({ from: 'REFUNDING', to: 'REFUNDING', actor: 'SYSTEM', actorId: null, refundProgress: 'FAILED',
    note: '退款单号 RF1：现金退款没有成功（通道余额不足）' }),
  event({ from: 'REFUNDING', to: 'REFUNDING', actor: 'ADMIN', actorId: '1', refundProgress: 'RETRIED',
    note: '平台重新发起退款' })
]

describe('AfterSaleTimeline', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('says who moved each step, in the buyer\'s words', () => {
    const wrapper = mount(AfterSaleTimeline, { props: { events: TIMELINE, perspective: 'buyer' } })
    const items = wrapper.findAll('[data-testid="after-sale-event"]')

    expect(items[0]!.text()).toContain('提交了售后申请')
    expect(items[1]!.text()).toContain('等待店主处理 → 店主已拒绝')
    expect(items.map(item => item.get('[data-testid="after-sale-event-actor"]').text())).toEqual(['买家', '店主', '买家', '平台', '系统', '平台'])
  })

  it('uses the shop\'s words on the merchant side', () => {
    const wrapper = mount(AfterSaleTimeline, { props: { events: TIMELINE, perspective: 'merchant' } })
    expect(wrapper.findAll('[data-testid="after-sale-event"]')[1]!.text()).toContain('待答复 → 已拒绝')
  })

  it('does not repeat notes shown elsewhere, nor the payment provider\'s words on a refund setback', () => {
    const wrapper = mount(AfterSaleTimeline, { props: { events: TIMELINE, perspective: 'buyer', hiddenNotes: ['商品已拆封'] } })
    const notes = wrapper.findAll('[data-testid="after-sale-event-note"]').map(note => note.text())

    expect(notes).toEqual(['核实后支持买家'])
    const events = wrapper.findAll('[data-testid="after-sale-event"]')
    expect(events[4]!.text()).toContain('这次退款没有成功，钱没有动')
    expect(events[4]!.text()).not.toContain('通道余额不足')
    expect(events[5]!.text()).toContain('平台重新发起了退款')
  })

  it('says so when there is nothing yet', () => {
    expect(mount(AfterSaleTimeline, { props: { events: [], perspective: 'buyer' } }).text()).toContain('暂无记录')
  })

  it('renders attached evidence thumbnails on timeline events and opens the lightbox when clicked', async () => {
    const withEvidence: AfterSaleEvent[] = [
      event({
        evidences: [
          { assetId: '701', url: '/api/v1/media/701/content', mimeType: 'image/jpeg', byteSize: 2048, width: 800, height: 600 },
          { assetId: '702', url: '/api/v1/media/702/content', mimeType: 'image/png', byteSize: 4096, width: 1024, height: 768 }
        ]
      })
    ]
    const wrapper = mount(AfterSaleTimeline, {
      props: { events: withEvidence, perspective: 'buyer' },
      global: { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' } } }
    })

    const grid = wrapper.get('[data-testid="after-sale-event-evidence-grid"]')
    const thumbs = grid.findAll('img')
    expect(thumbs).toHaveLength(2)
    expect(thumbs[0]!.attributes('src')).toBe('/api/v1/media/701/content')
    expect(thumbs[1]!.attributes('src')).toBe('/api/v1/media/702/content')

    await wrapper.get('[data-testid="after-sale-event-evidence-thumb-1"]').trigger('click')
    const { useImageLightbox } = await import('../../../app/composables/ui/useImageLightbox')
    expect(useImageLightbox().lightbox.value).toMatchObject({
      open: true,
      index: 1,
      images: [
        { id: '701', src: '/api/v1/media/701/content' },
        { id: '702', src: '/api/v1/media/702/content' }
      ]
    })
  })
})

describe('AfterSaleRefundList', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('shows each refund\'s number, method, amount or points and where it stands', () => {
    const wrapper = mount(AfterSaleRefundList, {
      props: { refunds: [refund({}), refund({ id: '4', method: 'POINTS', amount: null, points: 600, status: 'PROCESSING', finishedAt: null })] }
    })

    const balance = wrapper.get('[data-testid="after-sale-refund-3"]')
    expect(balance.text()).toContain('¥79.80')
    expect(balance.text()).toContain('RF20261001080000a1b2')
    expect(balance.text()).toContain('余额')
    expect(wrapper.get('[data-testid="after-sale-refund-status-3"]').text()).toBe('已退回')
    expect(wrapper.get('[data-testid="after-sale-refund-4"]').text()).toContain('600 积分')
    expect(wrapper.get('[data-testid="after-sale-refund-status-4"]').text()).toBe('处理中')
    expect(wrapper.find('[data-testid="after-sale-refund-problem-3"]').exists()).toBe(false)
  })

  it('says the platform is on it when a refund failed or its outcome is unknown, without the provider\'s reason', () => {
    const wrapper = mount(AfterSaleRefundList, {
      props: {
        refunds: [
          refund({ id: '5', method: 'CASH', status: 'FAILED', failureReason: '通道余额不足', finishedAt: null }),
          refund({ id: '6', method: 'CASH', status: 'UNKNOWN', failureReason: 'timeout', finishedAt: null })
        ]
      }
    })

    expect(wrapper.get('[data-testid="after-sale-refund-status-5"]').text()).toBe('没退成')
    expect(wrapper.get('[data-testid="after-sale-refund-status-6"]').text()).toBe('核对中')
    expect(wrapper.get('[data-testid="after-sale-refund-problem-5"]').text()).toContain('平台正在处理')
    expect(wrapper.text()).not.toContain('通道余额不足')
    expect(wrapper.text()).not.toContain('timeout')
  })
})
