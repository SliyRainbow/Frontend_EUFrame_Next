/**
 * 系统商城付款方式选择器（WalletPaymentPicker）：
 * - 仅支持积分支付；积分不足或刚被钱包拒（shortOfFunds）时，引导去签到与成长任务赚积分（/account/growth），
 *   不渲染现金充值入口（/account/wallet）。
 */
import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks, useI18n } from '#imports'
import WalletPaymentPicker from '../../../app/components/wallet-pay/WalletPaymentPicker.vue'
import type { WalletPaymentOption } from '../../../app/composables/wallet-pay/useWalletPayment'
import type { WalletFunds, WalletPaymentMethod, WalletPriced } from '../../../app/features/wallet-pay/model/walletPrice'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

function mountPicker(props: {
  priced?: WalletPriced
  options: WalletPaymentOption[]
  modelValue: WalletPaymentMethod | null
  funds?: WalletFunds | null
  shortOfFunds?: boolean
}) {
  return mount(WalletPaymentPicker, {
    props: {
      priced: props.priced ?? { pricePoints: 500 },
      options: props.options,
      modelValue: props.modelValue,
      funds: props.funds ?? { points: 100 },
      shortOfFunds: props.shortOfFunds ?? false
    },
    global
  })
}

describe('WalletPaymentPicker', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('directs points-only shortfall to /account/growth instead of /account/wallet', () => {
    const wrapper = mountPicker({
      options: [{ method: 'POINTS', affordable: false }],
      modelValue: 'POINTS',
      shortOfFunds: false
    })

    const earn = wrapper.get('[data-testid="wallet-pay-earn-points"]')
    expect(earn.text()).toContain('去签到赚积分')
    expect(earn.get('a').attributes('href')).toBe('/account/growth')
    expect(wrapper.find('[data-testid="wallet-pay-recharge"]').exists()).toBe(false)
    expect(wrapper.find('a[href="/account/wallet"]').exists()).toBe(false)
  })

  it('shows points shortOfFunds copy linking to /account/growth without wallet top-up link on points-only shops', () => {
    const wrapper = mountPicker({
      options: [{ method: 'POINTS', affordable: true }],
      modelValue: 'POINTS',
      funds: { points: 500 },
      shortOfFunds: true
    })

    const earn = wrapper.get('[data-testid="wallet-pay-earn-points"]')
    expect(earn.text()).toContain('这次没有扣款')
    expect(earn.get('a').attributes('href')).toBe('/account/growth')
    expect(earn.get('a').text()).toBe('去签到赚积分')
    expect(wrapper.find('[data-testid="wallet-pay-recharge"]').exists()).toBe(false)
  })

  it('renders en-US earn-points CTA linking to /account/growth on points shortfall', () => {
    useI18n().setLocale('en-US')
    const wrapper = mountPicker({
      options: [{ method: 'POINTS', affordable: false }],
      modelValue: 'POINTS',
      shortOfFunds: true
    })

    const earn = wrapper.get('[data-testid="wallet-pay-earn-points"]')
    expect(earn.text()).toContain('nothing was charged')
    expect(earn.get('a').attributes('href')).toBe('/account/growth')
    expect(earn.get('a').text()).toBe('Check in to earn points')
    expect(wrapper.find('[data-testid="wallet-pay-recharge"]').exists()).toBe(false)
  })

  it('hides the shortfall prompt when points cover the price and shortOfFunds is false', () => {
    const wrapper = mountPicker({
      options: [{ method: 'POINTS', affordable: true }],
      modelValue: 'POINTS',
      funds: { points: 800 },
      shortOfFunds: false
    })

    expect(wrapper.get('[data-testid="wallet-pay-points"]').text()).toContain('现有 800 积分')
    expect(wrapper.find('[data-testid="wallet-pay-earn-points"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="wallet-pay-recharge"]').exists()).toBe(false)
  })
})
