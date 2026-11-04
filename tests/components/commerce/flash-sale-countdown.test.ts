/**
 * 商品页的限时折扣条。
 *
 * 钉住：写出「限时几折」与剩余时间，每秒走一格；到点后不改价，只提示刷新并交给页面重取；
 * 卸载后计时器停掉。
 */
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import FlashSaleCountdown from '../../../app/components/commerce/FlashSaleCountdown.vue'

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' } } }
const NOW = new Date('2026-10-20T08:00:00Z')

describe('FlashSaleCountdown', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    vi.setSystemTime(NOW)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('counts down every second and asks for a refresh once the sale is over', async () => {
    const wrapper = mount(FlashSaleCountdown, {
      props: { sale: { rate: '0.85', endsAt: '2026-10-20T08:00:03Z' } },
      global
    })
    // 首屏只写截止时间（与服务端渲染一致），挂载之后才开始走秒
    expect(wrapper.find('[data-testid="flash-sale-ends-at"]').exists()).toBe(true)
    await nextTick()

    expect(wrapper.text()).toContain('限时 8.5 折')
    expect(wrapper.get('[data-testid="flash-sale-countdown"]').text()).toBe('距结束 00:00:03')
    await vi.advanceTimersByTimeAsync(1000)
    expect(wrapper.get('[data-testid="flash-sale-countdown"]').text()).toBe('距结束 00:00:02')

    await vi.advanceTimersByTimeAsync(2000)
    // 到点不在前端改价：说清楚，让页面去重取
    expect(wrapper.find('[data-testid="flash-sale-countdown"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="flash-sale-ended"]').text()).toContain('刷新查看最新价格')
    await wrapper.get('[data-testid="flash-sale-refresh"]').trigger('click')
    expect(wrapper.emitted('refresh')).toHaveLength(1)
  })

  it('writes days when more than a day is left and stops ticking when unmounted', async () => {
    const wrapper = mount(FlashSaleCountdown, {
      props: { sale: { rate: '0.8', endsAt: '2026-10-22T11:04:05Z' } },
      global
    })
    await nextTick()

    expect(wrapper.get('[data-testid="flash-sale-countdown"]').text()).toBe('距结束 2 天 03:04:05')
    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
