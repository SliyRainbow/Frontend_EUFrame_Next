/**
 * 装扮商城与「我的装扮」两页，都在用户中心「个性装扮」里。
 *
 * 商城钉住：按地址里的种类上货；按钮按与买家的关系写「购买 / 续费」，永久拥有的不再卖；点买打开购买框。
 * 衣柜钉住：按种类分组，标出穿戴中与已过期；穿上、卸下之后就地改标记并把新样子交给当前用户的资料；
 * 限时的给续费入口（去旁边商城标签里对应的种类）。
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import ShopPage from '../../app/pages/account/decoration-shop.vue'
import WardrobePage from '../../app/pages/account/decorations.vue'
import type { DecorationItem, WardrobeItem } from '../../app/features/decoration/model/decoration'

// 用户中心只对登录用户开放
vi.mock('../../app/composables/auth/useAuthSession', async () => {
  const { computed, ref } = await import('vue')
  const session = { isAuthenticated: ref(true), sessionKey: computed(() => '1:7:USER') }
  return { useAuthSession: () => session }
})

const me = vi.hoisted(() => ({ setDecorations: vi.fn(), load: vi.fn(async () => null), refresh: vi.fn(async () => null) }))
vi.mock('../../app/composables/user/useCurrentUserProfile', () => ({
  useCurrentUserProfile: () => ({
    profile: { value: { id: '7', nickname: '小马', avatar: null, points: 1000, balance: '50.00' } },
    ...me
  })
}))

const api = vi.hoisted(() => ({
  fetchShopItems: vi.fn(),
  fetchWardrobe: vi.fn(),
  equipDecoration: vi.fn(),
  unequipDecoration: vi.fn(),
  purchaseDecoration: vi.fn()
}))
vi.mock('../../app/features/decoration/api/decoration', async importOriginal => ({
  ...(await importOriginal<typeof import('../../app/features/decoration/api/decoration')>()),
  ...api
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

function decoration(overrides: Partial<DecorationItem> = {}): DecorationItem {
  return {
    id: '1', kind: 'AVATAR_FRAME', name: '樱花', description: null, imageUrl: '/api/uploads/frames/sakura.png',
    titleText: null, color: null, pricePoints: 500, durationDays: 30, ...overrides
  }
}

function owned(item: DecorationItem, overrides: Partial<WardrobeItem> = {}): WardrobeItem {
  return { item, acquiredAt: '2026-10-01T00:00:00Z', expiresAt: '2026-11-01T00:00:00Z', active: true, equipped: false, ...overrides }
}

function shelf(items: DecorationItem[]) {
  return { content: items, totalElements: items.length, totalPages: 1, number: 0, size: 24 }
}

describe('decoration shop page', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const spy of Object.values(api)) spy.mockReset()
    api.fetchWardrobe.mockResolvedValue([])
  })

  it('stocks the kind in the address and labels each item by what the buyer owns', async () => {
    setMockRoute({ query: { kind: 'USER_TITLE' } })
    const fresh = decoration({ id: '1', kind: 'USER_TITLE', imageUrl: null, titleText: '新人', color: '#1565c0' })
    const renewable = decoration({ id: '2', kind: 'USER_TITLE', imageUrl: null, titleText: '元老', color: '#c27c00' })
    const forever = decoration({ id: '3', kind: 'USER_TITLE', imageUrl: null, titleText: '传说', color: '#6750a4', durationDays: null })
    api.fetchShopItems.mockResolvedValue(shelf([fresh, renewable, forever]))
    api.fetchWardrobe.mockResolvedValue([owned(renewable), owned(forever, { expiresAt: null })])

    const wrapper = mount(ShopPage, { global })
    await flushPromises()

    expect(api.fetchShopItems).toHaveBeenCalledWith({ kind: 'USER_TITLE', page: 1, size: 24 }, expect.anything())
    expect(wrapper.get('[data-testid="decoration-buy-1"]').text()).toBe('购买')
    expect(wrapper.get('[data-testid="decoration-buy-2"]').text()).toBe('续费')
    expect(wrapper.find('[data-testid="decoration-buy-3"]').exists()).toBe(false)
    const freshCard = wrapper.findAll('[data-testid="decoration-card"]').find(node => node.attributes('data-item-id') === '1')!
    const timedCard = wrapper.findAll('[data-testid="decoration-card"]').find(node => node.attributes('data-item-id') === '2')!
    const card = wrapper.findAll('[data-testid="decoration-card"]').find(node => node.attributes('data-item-id') === '3')!
    expect(freshCard.find('[data-testid="decoration-card-badge"]').exists()).toBe(false)
    expect(timedCard.get('[data-testid="decoration-card-badge"]').text()).toBe('已拥有 · 可续费')
    expect(card.get('[data-testid="decoration-card-badge"]').text()).toBe('已拥有')
    expect(card.get('[data-testid="decoration-card-meta"]').text()).toBe('500 积分 · 永久')
  })

  it('defers mounting the purchase dialog until buy is clicked and updates ownership after purchase', async () => {
    const item = decoration()
    api.fetchShopItems.mockResolvedValue(shelf([item]))
    api.fetchWardrobe
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([owned(item, { expiresAt: '2026-12-01T00:00:00Z' })])
    api.purchaseDecoration.mockResolvedValue({
      purchaseNo: 'DEC-001',
      itemId: item.id,
      paymentMethod: 'POINTS',
      paidPoints: 500,
      paidAmount: null,
      expiresAt: '2026-12-01T00:00:00Z'
    })

    const wrapper = mount(ShopPage, { global })
    await flushPromises()

    expect(api.fetchWardrobe).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-testid="decoration-purchase-dialog"]').exists()).toBe(false)

    await wrapper.get('[data-testid="decoration-buy-1"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(wrapper.get('[data-testid="decoration-purchase-dialog"]').text()).toContain('购买装扮')

    await wrapper.get('[data-testid="decoration-purchase-confirm"]').trigger('click')
    await flushPromises()
    expect(api.purchaseDecoration).toHaveBeenCalledTimes(1)
    expect(api.fetchWardrobe).toHaveBeenCalledTimes(2)
    expect(wrapper.get('[data-testid="decoration-buy-1"]').text()).toBe('续费')
    expect(wrapper.get('[data-testid="decoration-card-badge"]').text()).toBe('已拥有 · 可续费')
  })

  it('lazy-loads DecorationPurchaseDialog via defineAsyncComponent and latches mounting with v-if', () => {
    const source = readFileSync(resolve(process.cwd(), 'app/pages/account/decoration-shop.vue'), 'utf8')
    expect(source).not.toMatch(/import\s+DecorationPurchaseDialog\s+from\s+['"]\.\.\/\.\.\/components\/decoration\/DecorationPurchaseDialog\.vue['"]/)
    expect(source).toContain('defineAsyncComponent(() => import(\'../../components/decoration/DecorationPurchaseDialog.vue\'))')
    expect(source).toContain('v-if="purchaseDialogMounted"')
  })

  it('switches kind through the address', async () => {
    api.fetchShopItems.mockResolvedValue(shelf([]))
    const wrapper = mount(ShopPage, { global })
    await flushPromises()

    // 只有头像框与头衔两种：主题是自己做的，不在商城里卖
    expect(wrapper.find('[data-testid="decoration-shop-kind-theme"]').exists()).toBe(false)
    await wrapper.get('[data-testid="decoration-shop-kind-user_title"]').trigger('click')
    expect(useRouter().replace).toHaveBeenCalledWith({ query: { kind: 'USER_TITLE' } })
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
  })

  it('shows LoadErrorState with pending guard on initial shop load failure and recovers on retry', async () => {
    let resolveRetry!: (value: ReturnType<typeof shelf>) => void
    api.fetchShopItems
      .mockRejectedValueOnce(new Error('shop down'))
      .mockImplementationOnce(() => new Promise((resolve) => { resolveRetry = resolve }))

    const wrapper = mount(ShopPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="decoration-shop-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(false)

    await wrapper.get('[data-testid="decoration-shop-retry"]').trigger('click')
    expect(api.fetchShopItems).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(false)

    resolveRetry(shelf([decoration()]))
    await flushPromises()

    expect(wrapper.find('[data-testid="decoration-shop-error"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="decoration-card"]')).toHaveLength(1)
  })

  it('preserves loaded shop items when loading more fails and retries pagination via compact LoadErrorState', async () => {
    const page1 = { content: [decoration({ id: '1' })], totalElements: 2, totalPages: 2, number: 0, size: 24 }
    const page2 = { content: [decoration({ id: '2', name: '星河' })], totalElements: 2, totalPages: 2, number: 1, size: 24 }
    api.fetchShopItems
      .mockResolvedValueOnce(page1)
      .mockRejectedValueOnce(new Error('page 2 failed'))
      .mockResolvedValueOnce(page2)

    const wrapper = mount(ShopPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="decoration-shop-more"]').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('[data-testid="decoration-card"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="decoration-shop-more-error"]').exists()).toBe(true)

    await wrapper.get('[data-testid="decoration-shop-more-retry"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="decoration-shop-more-error"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="decoration-card"]')).toHaveLength(2)
  })
})

describe('my decorations page', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const spy of Object.values(api)) spy.mockReset()
    me.setDecorations.mockClear()
  })

  it('groups by kind and marks what is worn and what has expired', async () => {
    const worn = decoration({ id: '1' })
    const spare = decoration({ id: '2', name: '星河' })
    const lapsed = decoration({ id: '3', kind: 'USER_TITLE', imageUrl: null, titleText: '元老', color: '#c27c00' })
    api.fetchWardrobe.mockResolvedValue([
      owned(worn, { equipped: true, expiresAt: null }),
      owned(spare),
      owned(lapsed, { active: false, equipped: true, expiresAt: '2026-09-01T00:00:00Z' })
    ])
    const wrapper = mount(WardrobePage, { global })
    await flushPromises()

    const frames = wrapper.get('[data-testid="account-decorations-avatar_frame"]')
    expect(frames.findAll('[data-testid="decoration-card"]')).toHaveLength(2)
    expect(wrapper.find('[data-testid="account-decorations-unequip-1"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="account-decorations-equip-2"]').exists()).toBe(true)
    const titles = wrapper.get('[data-testid="account-decorations-user_title"]')
    expect(titles.get('[data-testid="decoration-card-badge"]').text()).toBe('已过期')
    expect(titles.find('[data-testid="account-decorations-equip-3"]').exists()).toBe(false)
    await wrapper.get('[data-testid="account-decorations-renew-3"]').trigger('click')
    expect(useRouter().push).toHaveBeenCalledWith({ path: '/account/decoration-shop', query: { kind: 'USER_TITLE' } })
  })

  it('wears and takes off in place, and hands the new look to the current profile', async () => {
    const first = decoration({ id: '1' })
    const second = decoration({ id: '2', name: '星河' })
    api.fetchWardrobe.mockResolvedValue([owned(first, { equipped: true }), owned(second)])
    const wearingSecond = { avatarFrame: { itemId: '2', name: '星河', imageUrl: '/api/uploads/frames/sakura.png' }, title: null }
    api.equipDecoration.mockResolvedValue(wearingSecond)
    api.unequipDecoration.mockResolvedValue({ avatarFrame: null, title: null })
    const wrapper = mount(WardrobePage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="account-decorations-equip-2"]').trigger('click')
    await flushPromises()
    expect(api.equipDecoration).toHaveBeenCalledWith('2', expect.anything())
    expect(me.setDecorations).toHaveBeenCalledWith(wearingSecond)
    expect(wrapper.find('[data-testid="account-decorations-equip-1"]').exists()).toBe(true)

    await wrapper.get('[data-testid="account-decorations-unequip-2"]').trigger('click')
    await flushPromises()
    expect(api.unequipDecoration).toHaveBeenCalledWith('AVATAR_FRAME', expect.anything())
    expect(wrapper.find('[data-testid="account-decorations-equip-2"]').exists()).toBe(true)
  })

  it('points to the shop when the wardrobe is empty', async () => {
    api.fetchWardrobe.mockResolvedValue([])
    const wrapper = mount(WardrobePage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="account-decorations-empty"]').text()).toContain('去装扮商城看看')
  })

  it('shows LoadErrorState with pending guard when wardrobe fails to load and recovers on retry', async () => {
    let resolveRetry!: (value: WardrobeItem[]) => void
    api.fetchWardrobe
      .mockRejectedValueOnce(new Error('wardrobe down'))
      .mockImplementationOnce(() => new Promise((resolve) => { resolveRetry = resolve }))

    const wrapper = mount(WardrobePage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="account-decorations-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="account-decorations-empty"]').exists()).toBe(false)

    await wrapper.get('[data-testid="account-decorations-retry"]').trigger('click')
    expect(wrapper.get('[data-testid="account-decorations-retry"]').attributes('disabled')).toBeDefined()

    resolveRetry([owned(decoration({ id: '1' }))])
    await flushPromises()

    expect(wrapper.find('[data-testid="account-decorations-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="account-decorations-avatar_frame"]').exists()).toBe(true)
  })
})
