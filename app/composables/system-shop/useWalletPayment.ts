/**
 * 系统商城购买框里「用什么付」的那一块：钱包里有多少、每种付法够不够、默认选哪种、钱不够之后怎么说。
 *
 * - 钱包取自当前用户的资料（积分、余额）；还没取回来时先都当付得起，交给后端判断。
 * - 默认选第一种付得起的；钱包取回来之后再挑一次，已经手动选了且付得起的不动。
 * - 付款被钱包拒（钱刚被别处花了）之后标记 shortOfFunds，并重取钱包：购买框就地说清楚、给充值入口。
 */
import { computed, ref, toValue, watch, type ComputedRef, type MaybeRefOrGetter } from 'vue'
import { useCurrentUserProfile } from '../user/useCurrentUserProfile'
import {
  canAfford,
  confirmedPriceOf,
  paymentMethodsOf,
  type WalletFunds,
  type WalletPaymentMethod,
  type WalletPriced
} from '../../features/system-shop/model/wallet-price'
import { normalizeAmount } from '../../utils/amount'

export interface WalletPaymentOption {
  method: WalletPaymentMethod
  affordable: boolean
}

export function useWalletPayment(priced: MaybeRefOrGetter<WalletPriced | null>) {
  const currentProfile = useCurrentUserProfile()

  const funds: ComputedRef<WalletFunds | null> = computed(() => {
    const profile = currentProfile.profile.value
    if (!profile || profile.points === undefined || profile.balance === undefined) return null
    return { points: profile.points, balance: normalizeAmount(profile.balance) ?? '0' }
  })

  const options = computed<WalletPaymentOption[]>(() => {
    const target = toValue(priced)
    if (!target) return []
    return paymentMethodsOf(target).map(method => ({
      method,
      affordable: funds.value === null || canAfford(target, method, funds.value)
    }))
  })

  const method = ref<WalletPaymentMethod | null>(null)
  const shortOfFunds = ref(false)

  /** 选第一种付得起的；已经选了且付得起的不动。 */
  function pickDefault() {
    const list = options.value
    if (method.value && list.some(option => option.method === method.value && option.affordable)) return
    method.value = (list.find(option => option.affordable) ?? list[0])?.method ?? null
  }

  watch(options, pickDefault, { immediate: true })

  const selected = computed(() => options.value.find(option => option.method === method.value) ?? null)

  /** 打开购买框时调：清掉上一次的选择与提示，取一次最新的钱包。 */
  function reset() {
    method.value = null
    shortOfFunds.value = false
    pickDefault()
    void currentProfile.load().catch(() => undefined)
  }

  /** 用选中的付法要提交的确认价；还没选、或这件不收这种付法时为 null。 */
  function confirmedPrice(): string | null {
    const target = toValue(priced)
    return target && method.value ? confirmedPriceOf(target, method.value) : null
  }

  /** 扣过钱了：余额、积分都变了。 */
  function settled() {
    shortOfFunds.value = false
    void currentProfile.refresh().catch(() => undefined)
  }

  /** 钱包说钱不够：就地说清楚，并重取钱包。 */
  function ranShort() {
    shortOfFunds.value = true
    void currentProfile.refresh().catch(() => undefined)
  }

  return { funds, options, method, selected, shortOfFunds, reset, confirmedPrice, settled, ranShort }
}
