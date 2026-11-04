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
        plan({ id: '1', change: 'UPGRADE', name: '成人年卡', durationDays: 365, resultingExpiresAt: '2027-10-05T08:00:00Z' }),
        plan({ id: '2', name: '成人指导月卡', rating: 'MATURE', change: 'EXTEND', resultingExpiresAt: '2026-12-31T00:00:00Z' }),
        plan({ id: '3', name: '青少年月卡', rating: 'TEEN', ageAttestationRequired: false, change: null, resultingExpiresAt: null,
          unavailableReason: 'HIGHER_RATING_HELD' })
      ]
    }
    api.fetchPassOverview.mockResolvedValue(overview)
    const wrapper = mount(ContentPassPage, { global })
    expect(wrapper.find('[data-testid="content-pass-status"]').exists()).toBe(false)
    await flushPromises()

    expect(wrapper.get('[data-testid="content-pass-status"]').text()).toContain('成人指导通行证')
    expect(wrapper.get('[data-testid="content-pass-status-expiry"]').text()).toBe('有效期至 2026/12/01 · 管理员授予')
    const cards = wrapper.findAll('[data-testid="content-pass-plan"]')
    expect(cards).toHaveLength(3)
    expect(cards[0]!.get('[data-testid="content-pass-plan-price"]').text()).toBe('500 积分 / ¥6.00')
    expect(cards[0]!.get('[data-testid="content-pass-buy-1"]').text()).toBe('升级')
    expect(cards[0]!.get('[data-testid="content-pass-plan-outcome"]').text()).toBe('买下后：有效期至 2027/10/05')
    expect(cards[0]!.find('[data-testid="content-pass-plan-adult"]').exists()).toBe(true)
    expect(cards[1]!.get('[data-testid="content-pass-buy-2"]').text()).toBe('续期')
    expect(cards[2]!.get('[data-testid="content-pass-plan-unavailable"]').text()).toBe('你持有更高分级的通行证')
    expect(cards[2]!.find('[data-testid="content-pass-buy-3"]').exists()).toBe(false)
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
    await wrapper.get('[role="alert"] md-text-button').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="content-pass-no-plans"]').text()).toContain('暂时没有在售的通行证套餐')
  })
})
