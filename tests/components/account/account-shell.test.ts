/**
 * 账户中心外壳的导航：左栏高亮所在的一项；并成一项的几页在主区顶上用标签切换；移动端标题跟着左栏那一项。
 *
 * 钉住：只有并成一项的才有标签栏，内页高亮它所在的那一页；已经在这一项的某个标签页上时点左栏不跳走，
 * 点别的项去它的第一页。
 */
import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import AccountShell from '../../../app/components/account/AccountShell.vue'

vi.mock('../../../app/composables/user/useCurrentUserProfile', async () => {
  const { ref } = await import('vue')
  return { useCurrentUserProfile: () => ({ profile: ref(null) }) }
})

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    AccountHero: true,
    AccountStatsCard: true
  }
}

function menuButton(wrapper: ReturnType<typeof mount>, label: string) {
  const button = wrapper.findAll('[data-testid="account-menu"] button')
    .find(item => item.text() === label || item.attributes('aria-label') === label)
  if (!button) throw new Error(`no menu item ${label}`)
  return button
}

describe('AccountShell navigation', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('shows the tabs of a grouped item and marks the current page', () => {
    setMockRoute({ path: '/account/security' })
    const wrapper = mount(AccountShell, { global })

    expect(menuButton(wrapper, '账号设置').attributes('aria-current')).toBe('page')
    expect(wrapper.findAll('[data-testid="account-menu-grid"] button').map(btn => btn.text())).toEqual([
      '我的等级', '内容权限', '个性装扮', '订单售后'
    ])
    expect(wrapper.findAll('[data-testid="account-menu-list"] button').map(btn => btn.text())).toEqual([
      '浏览推荐', '账号设置', '商户入驻'
    ])
    const tabs = wrapper.findAll('[data-testid="account-section-tabs"] a')
    expect(tabs.map(tab => [tab.text(), tab.attributes('href')])).toEqual([
      ['个人资料', '/account/profile'],
      ['隐私设置', '/account/privacy'],
      ['账号安全', '/account/security'],
      ['开发者应用', '/account/applications'],
      ['举报与处罚', '/account/moderation'],
      ['收货地址', '/account/addresses']
    ])
    expect(wrapper.get('[data-testid="account-section-tab-security"]').attributes('aria-current')).toBe('page')
    expect(wrapper.get('[data-testid="account-section-tab-profile"]').attributes('aria-current')).toBeUndefined()
    // 移动端顶栏：标题是左栏那一项；返回按钮回用户中心首页，别和「账号设置」这一项同名
    expect(wrapper.find('main').exists()).toBe(false)
    expect(wrapper.get('[data-testid="account-shell-content"] h2').text()).toBe('账号设置')
    expect(wrapper.get('[data-testid="account-shell-content"] button').text()).toBe('用户中心')
  })

  it('marks the page an inner page belongs to, and has no tabs for a single page', async () => {
    setMockRoute({ path: '/account/recommendation/interests' })
    const wrapper = mount(AccountShell, { global })
    expect(wrapper.get('[data-testid="account-section-tab-recommendation"]').attributes('aria-current')).toBe('page')

    setMockRoute({ path: '/account/wallet' })
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="account-section-tabs"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="account-wallet-entry"]').attributes('aria-current')).toBe('page')
  })

  it('groups orders and after-sales under one item, marking the after-sale tab on a request detail', () => {
    setMockRoute({ path: '/account/after-sales/77' })
    const wrapper = mount(AccountShell, { global })

    expect(menuButton(wrapper, '订单与售后').attributes('aria-current')).toBe('page')
    expect(wrapper.findAll('[data-testid="account-section-tabs"] a').map(tab => [tab.text(), tab.attributes('href')])).toEqual([
      ['我的订单', '/account/orders'],
      ['退款售后', '/account/after-sales']
    ])
    expect(wrapper.get('[data-testid="account-section-tab-after-sales"]').attributes('aria-current')).toBe('page')
  })

  it('stays on the current tab when its item is clicked again and opens the first page of another item', async () => {
    setMockRoute({ path: '/account/security' })
    const wrapper = mount(AccountShell, { global })
    const router = useRouter()

    await menuButton(wrapper, '账号设置').trigger('click')
    expect(router.push).not.toHaveBeenCalled()

    await menuButton(wrapper, '浏览推荐').trigger('click')
    expect(router.push).toHaveBeenCalledWith('/account/history')

    await wrapper.get('[data-testid="account-wallet-entry"]').trigger('click')
    expect(router.push).toHaveBeenLastCalledWith('/account/wallet')
  })

  it.each(['balance', 'points'])('opens %s records from another account page without carrying its filters', async (asset) => {
    setMockRoute({ path: '/account/orders', query: { status: 'FULFILLED' } })
    const wrapper = mount(AccountShell, { global })

    await wrapper.get(`[data-testid="account-wallet-${asset}"]`).trigger('click')

    expect(useRouter().push).toHaveBeenCalledWith({
      path: '/account/wallet', query: asset === 'points' ? { tab: 'points' } : {}
    })
  })

  it('switches assets on the wallet page while preserving an unconfirmed recharge', async () => {
    setMockRoute({ path: '/account/wallet', query: { payNo: 'R42' } })
    const wrapper = mount(AccountShell, { global })

    await wrapper.get('[data-testid="account-wallet-points"]').trigger('click')
    expect(useRouter().push).toHaveBeenLastCalledWith(expect.objectContaining({
      path: '/account/wallet', query: { payNo: 'R42', tab: 'points' }
    }))

    setMockRoute({ query: { payNo: 'R42', tab: 'points' } })
    await wrapper.get('[data-testid="account-wallet-balance"]').trigger('click')
    expect(useRouter().push).toHaveBeenLastCalledWith(expect.objectContaining({
      path: '/account/wallet', query: { payNo: 'R42' }
    }))
  })
})
