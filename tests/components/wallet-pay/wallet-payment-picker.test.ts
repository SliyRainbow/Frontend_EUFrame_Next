/**
 * 系统商城付款方式选择器（WalletPaymentPicker）：
 * - 积分不足或仅支持积分（或当前选中积分）且刚被钱包拒（shortOfFunds）时，不显示现金充值入口（/account/wallet），
 *   而是引导去签到与成长任务赚积分（/account/growth）；
 * - 余额不足或余额扣款失败时，保留去钱包充值（/account/wallet）入口。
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
      priced: props.priced ?? { pricePoints: 500, priceAmount: null },
      options: props.options,
      modelValue: props.modelValue,
      funds: props.funds ?? { points: 100, balance: '0.00' },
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
      funds: { points: 500, balance: '0.00' },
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

  it('directs to /account/growth when POINTS is selected and shortOfFunds is true even on dual-currency items', () => {
    const wrapper = mountPicker({
      priced: { pricePoints: 500, priceAmount: '6.00' },
      options: [
        { method: 'POINTS', affordable: true },
        { method: 'BALANCE', affordable: true }
      ],
      modelValue: 'POINTS',
      funds: { points: 500, balance: '10.00' },
      shortOfFunds: true
    })

    expect(wrapper.get('[data-testid="wallet-pay-earn-points"] a').attributes('href')).toBe('/account/growth')
    expect(wrapper.find('[data-testid="wallet-pay-recharge"]').exists()).toBe(false)
  })

  it('preserves /account/wallet top-up link when cash balance falls short or runs short', () => {
    const unaffordable = mountPicker({
      priced: { pricePoints: 500, priceAmount: '6.00' },
      options: [
        { method: 'POINTS', affordable: false },
        { method: 'BALANCE', affordable: false }
      ],
      modelValue: 'POINTS',
      funds: { points: 0, balance: '1.00' },
      shortOfFunds: false
    })
    expect(unaffordable.get('[data-testid="wallet-pay-recharge"] a').attributes('href')).toBe('/account/wallet')
    expect(unaffordable.find('[data-testid="wallet-pay-earn-points"]').exists()).toBe(false)

    const ranShort = mountPicker({
      priced: { pricePoints: 500, priceAmount: '6.00' },
      options: [
        { method: 'POINTS', affordable: false },
        { method: 'BALANCE', affordable: true }
      ],
      modelValue: 'BALANCE',
      funds: { points: 0, balance: '10.00' },
      shortOfFunds: true
    })
    expect(ranShort.get('[data-testid="wallet-pay-recharge"]').text()).toContain('这次没有扣款')
    expect(ranShort.get('[data-testid="wallet-pay-recharge"] a').attributes('href')).toBe('/account/wallet')
    expect(ranShort.find('[data-testid="wallet-pay-earn-points"]').exists()).toBe(false)
  })
})
