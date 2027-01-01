/**
 * 用户中心「内容通行证」一页。
 *
 * 钉住：先骨架后内容；写出现在的通行证（分级、到期、来源）或「还没有」；每一档写明价格与买下的结果，
 * 能买的按钮按结果写「开通 / 续期 / 升级」、不能买的写原因；点买打开购买框；加载失败可重试；
 * 买完、页面过时都重新拿一遍。
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import ContentPassPage from '../../app/pages/account/content-pass.vue'
import type { PassOverview, PassPlanOffer } from '../../app/features/content-pass/model/contentPass'

const api = vi.hoisted(() => ({ fetchPassOverview: vi.fn(), purchasePass: vi.fn() }))
vi.mock('../../app/features/content-pass/api/contentPass', async importOriginal => ({
  ...(await importOriginal<typeof import('../../app/features/content-pass/api/contentPass')>()),
  ...api
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const wallet = vi.hoisted(() => ({
  current: null as { points: number, balance: string } | null,
  load: vi.fn(async () => null),
  refresh: vi.fn(async () => null)
}))
vi.mock('../../app/composables/user/useCurrentUserProfile', () => ({
  useCurrentUserProfile: () => ({
    profile: { get value() { return wallet.current } },
    load: wallet.load,
    refresh: wallet.refresh
  })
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
    id: '1', name: '成人月卡', description: null, rating: 'ADULT', durationDays: 30, pricePoints: 500,
    ageAttestationRequired: true, change: 'GRANT', resultingExpiresAt: '2026-11-04T08:00:00Z', shortensCurrent: false,
    unavailableReason: null, ...overrides
  }
}

describe('account content pass page', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    api.fetchPassOverview.mockReset()
    api.purchasePass.mockReset()
    wallet.load.mockClear()
    wallet.refresh.mockClear()
    wallet.current = { points: 800, balance: '10.00' }
    for (const spy of Object.values(feedback)) spy.mockClear()
  })

  it('shows a skeleton first, then my pass and every plan with what buying it would do', async () => {
    const overview: PassOverview = {
      pass: { rating: 'ADULT', method: 'ADMIN_GRANT', grantedAt: '2026-09-01T00:00:00Z', expiresAt: '2026-12-01T00:00:00Z', active: true },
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
    expect(cards[0]!.get('[data-testid="content-pass-plan-price"]').text()).toBe('500 积分')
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

  it('keeps ContentPassPurchaseDialog unmounted while buying is null and mounts lazily to complete purchase', async () => {
    const offer = plan({ id: '1', ageAttestationRequired: false })
    api.fetchPassOverview
      .mockResolvedValueOnce({ pass: null, plans: [offer] })
      .mockResolvedValueOnce({
        pass: { rating: 'ADULT', method: 'POINTS', grantedAt: '2026-10-05T08:00:00Z', expiresAt: '2026-11-04T08:00:00Z', active: true },
        plans: [plan({ id: '1', change: 'EXTEND', ageAttestationRequired: false })]
      })
    api.purchasePass.mockResolvedValue({
      purchaseNo: 'P20261005080000abcd1234',
      planId: '1',
      rating: 'ADULT',
      change: 'GRANT',
      paymentMethod: 'POINTS',
      paidPoints: 500,
      paidAmount: null,
      expiresAt: '2026-11-04T08:00:00Z'
    })

    const wrapper = mount(ContentPassPage, {
      global: {
        stubs: {
          UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
          NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
          Teleport: true
        }
      }
    })
    await flushPromises()

    expect(wrapper.find('[data-testid="content-pass-purchase-dialog"]').exists()).toBe(false)
    expect(wallet.load).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="content-pass-buy-1"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-testid="content-pass-purchase-dialog"]').exists()).toBe(true)
    await wrapper.get('[data-testid="content-pass-purchase-confirm"]').trigger('click')
    await flushPromises()

    expect(api.purchasePass).toHaveBeenCalledTimes(1)
    expect(api.fetchPassOverview).toHaveBeenCalledTimes(2)
    expect(wrapper.get('[data-testid="content-pass-purchase-receipt"]').text()).toContain('P20261005080000abcd1234')

    await wrapper.get('[data-testid="content-pass-purchase-close"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="content-pass-purchase-dialog"]').exists()).toBe(false)
  })

  it('keeps the dialog stub unmounted initially and preserves it after close once opened', async () => {
    api.fetchPassOverview.mockResolvedValue({ pass: null, plans: [plan()] })
    const wrapper = mount(ContentPassPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="purchase-dialog-stub"]').exists()).toBe(false)

    await wrapper.get('[data-testid="content-pass-buy-1"]').trigger('click')
    expect(wrapper.get('[data-testid="purchase-dialog-stub"]').attributes('data-offer')).toBe('1')

    wrapper.findComponent(dialogStub).vm.$emit('close')
    await flushPromises()
    expect(wrapper.get('[data-testid="purchase-dialog-stub"]').attributes('data-offer')).toBe('')
  })

  it('lazy-loads ContentPassPurchaseDialog via defineAsyncComponent and latches mounting with v-if', () => {
    const source = readFileSync(resolve(process.cwd(), 'app/pages/account/content-pass.vue'), 'utf8')
    expect(source).not.toMatch(/import\s+ContentPassPurchaseDialog\s+from\s+['"]\.\.\/\.\.\/components\/content-pass\/ContentPassPurchaseDialog\.vue['"]/)
    expect(source).toContain('defineAsyncComponent(() => import(\'../../components/content-pass/ContentPassPurchaseDialog.vue\'))')
    expect(source).toContain('v-if="purchaseDialogMounted || buying !== null"')
  })
})
