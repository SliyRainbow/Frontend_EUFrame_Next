/**
 * 用户中心「内容通行证」一页。
 *
 * 钉住：先骨架后内容；写出现在的通行证（分级、到期、来源）或「还没有」；每一档写明价格与买下的结果，
 * 能买的按钮按结果写「开通 / 续期 / 升级」、不能买的写原因；点买打开购买框；加载失败可重试；
 * 买完、页面过时都重新拿一遍。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import ContentPassPage from '../../app/pages/account/content-pass.vue'
import type { PassOverview, PassPlanOffer } from '../../app/features/content-pass/model/content-pass'

const api = vi.hoisted(() => ({ fetchPassOverview: vi.fn() }))
vi.mock('../../app/features/content-pass/api/content-pass', async importOriginal => ({
  ...(await importOriginal<typeof import('../../app/features/content-pass/api/content-pass')>()),
  ...api
}))

const dialogStub = {
  name: 'ContentPassPurchaseDialog',
  props: ['offer', 'current'],
  emits: ['close', 'purchased', 'stale'],
  template: '<div data-testid="purchase-dialog-stub" :data-offer="offer?.id ?? \'\'" />'
}

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    ContentPassPurchaseDialog: dialogStub
  }
}

function plan(overrides: Partial<PassPlanOffer> = {}): PassPlanOffer {
  return {
    id: '1', name: '成人月卡', description: null, rating: 'ADULT', durationDays: 30, pricePoints: 500, priceAmount: '6.00',
    ageAttestationRequired: true, change: 'GRANT', resultingExpiresAt: '2026-11-04T08:00:00Z', shortensCurrent: false,
    unavailableReason: null, ...overrides
  }
}

describe('account content pass page', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    api.fetchPassOverview.mockReset()
  })

  it('shows a skeleton first, then my pass and every plan with what buying it would do', async () => {
    const overview: PassOverview = {
      pass: { rating: 'MATURE', method: 'ADMIN_GRANT', grantedAt: '2026-09-01T00:00:00Z', expiresAt: '2026-12-01T00:00:00Z', active: true },
      plans: [
        plan({ id: '1', change: 'EXTEND', name: 'Premium', durationDays: 30 }),
        plan({ id: '2', change: 'EXTEND', name: 'Temporary', durationDays: 15 })
      ]
    }
    api.fetchPassOverview.mockResolvedValue(overview)
    const wrapper = mount(ContentPassPage, { global })
    expect(wrapper.find('[data-testid="content-pass-status"]').exists()).toBe(false)
    await flushPromises()

    expect(wrapper.get('[data-testid="content-pass-status"]').text()).toContain('高级通行证')
    expect(wrapper.get('[data-testid="content-pass-status-expiry"]').text()).toBe('有效期至 2026/12/01 · 管理员授予')
    const cards = wrapper.findAll('[data-testid="content-pass-plan"]')
    expect(cards).toHaveLength(2)
    expect(cards[0]!.get('[data-testid="content-pass-plan-price"]').text()).toBe('500 积分 / ¥6.00')
    expect(cards[0]!.get('[data-testid="content-pass-buy-1"]').text()).toBe('续期')
    expect(cards[0]!.get('[data-testid="content-pass-plan-outcome"]').text()).toBe('买下后：有效期至 2026/11/04')
    expect(cards[0]!.find('[data-testid="content-pass-plan-adult"]').exists()).toBe(true)
    expect(cards[1]!.get('[data-testid="content-pass-buy-2"]').text()).toBe('续期')
  })

  it('opens the purchase for the chosen plan and reloads after buying or when the offer went stale', async () => {
    api.fetchPassOverview.mockResolvedValue({ pass: null, plans: [plan()] })
    const wrapper = mount(ContentPassPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="content-pass-status"]').text()).toContain('还没有通行证')
    await wrapper.get('[data-testid="content-pass-buy-1"]').trigger('click')
    expect(wrapper.get('[data-testid="purchase-dialog-stub"]').attributes('data-offer')).toBe('1')

    wrapper.findComponent(dialogStub).vm.$emit('purchased')
    wrapper.findComponent(dialogStub).vm.$emit('stale')
    await flushPromises()
    expect(api.fetchPassOverview).toHaveBeenCalledTimes(3)
  })

  it('says so when nothing is on sale, and offers a retry when loading fails', async () => {
    api.fetchPassOverview.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ pass: null, plans: [] })
    const wrapper = mount(ContentPassPage, { global })
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain('通行证信息加载失败')
    await wrapper.get('[role="alert"] md-filled-button').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="content-pass-no-plans"]').text()).toContain('暂时没有在售的通行证套餐')
  })
})
