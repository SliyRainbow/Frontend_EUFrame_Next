<script setup lang="ts">
/**
 * 系统商城购买框里的付款方式：积分 / 余额，每一项写明价钱与钱包里还有多少；钱不够的照样列出来并置灰。
 * 余额不够（或刚被钱包拒了）时给去钱包充值的入口——充值走商城那条在线支付，系统商城与商户商城是同一个钱包。
 *
 * 选择与「够不够」由 useWalletPayment 算好传进来，这里只负责画。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { WalletPaymentOption } from '../../composables/wallet-pay/useWalletPayment'
import type { WalletFunds, WalletPaymentMethod, WalletPriced } from '../../features/wallet-pay/model/walletPrice'
import { fundsLabel, priceLabel } from '../../features/wallet-pay/presentation/walletPrice'

const props = defineProps<{
  priced: WalletPriced
  options: WalletPaymentOption[]
  modelValue: WalletPaymentMethod | null
  funds: WalletFunds | null
  /** 刚被钱包拒了：说清楚这次没扣钱 */
  shortOfFunds: boolean
}>()

const emit = defineEmits<{ 'update:modelValue': [method: WalletPaymentMethod] }>()

const { t } = useI18n()

const ICONS: Record<WalletPaymentMethod, string> = { POINTS: 'i-lucide-coins', BALANCE: 'i-lucide-wallet' }

const hasBalanceOption = computed(() => props.options.some(option => option.method === 'BALANCE'))
const hasPointsOption = computed(() => props.options.some(option => option.method === 'POINTS'))

/**
 * 区分当前缺口属于积分还是现金余额：
 * - 刚被钱包拒（shortOfFunds）时：优先看当前选中的付款方式；未选中时，若仅支持积分则按积分，否则按余额。
 * - 尚未提交时：余额选项不够 → 引导去钱包充值；仅支持积分且积分不够 → 引导去签到与成长任务赚积分。
 */
const shortfallKind = computed<WalletPaymentMethod | null>(() => {
  if (props.shortOfFunds) {
    if (props.modelValue === 'POINTS') return 'POINTS'
    if (props.modelValue === 'BALANCE') return 'BALANCE'
    return hasPointsOption.value && !hasBalanceOption.value ? 'POINTS' : 'BALANCE'
  }
  if (props.options.some(option => option.method === 'BALANCE' && !option.affordable)) {
    return 'BALANCE'
  }
  if (!hasBalanceOption.value && props.options.some(option => option.method === 'POINTS' && !option.affordable)) {
    return 'POINTS'
  }
  return null
})

function detailOf(option: WalletPaymentOption): string {
  if (!option.affordable) return t(`systemShop.insufficient.${option.method.toLowerCase()}`)
  return props.funds ? fundsLabel(props.funds, option.method, t) : ''
}
</script>

<template>
  <div class="space-y-3">
    <div role="radiogroup" :aria-label="t('systemShop.method')" class="space-y-1.5">
      <label
        v-for="option in options"
        :key="option.method"
        :data-testid="`wallet-pay-${option.method.toLowerCase()}`"
        :class="[
          'flex items-center gap-3 rounded-[var(--md-sys-shape-medium)] border px-3 py-2 transition-colors',
          option.method === modelValue
            ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-surface-container)]'
            : 'border-[var(--md-sys-color-outline-variant)]',
          option.affordable ? 'cursor-pointer hover:bg-[var(--md-sys-color-surface-container)]' : 'cursor-not-allowed opacity-60'
        ]"
      >
        <input
          type="radio"
          class="sr-only"
          name="wallet-pay-method"
          :value="option.method"
          :checked="option.method === modelValue"
          :disabled="!option.affordable || undefined"
          @change="emit('update:modelValue', option.method)"
        >
        <UIcon :name="ICONS[option.method]" class="size-5 shrink-0 text-[var(--md-sys-color-primary)]" />
        <span class="min-w-0 flex-1">
          <span class="block text-sm font-medium text-[var(--md-sys-color-on-surface)]">
            {{ t(`systemShop.methods.${option.method.toLowerCase()}`) }}
          </span>
          <span class="block text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ detailOf(option) }}</span>
        </span>
        <span class="text-sm font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">
          {{ priceLabel(priced, option.method, t) }}
        </span>
      </label>
    </div>

    <p v-if="shortfallKind === 'POINTS'" data-testid="wallet-pay-earn-points" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
      {{ shortOfFunds ? t('systemShop.shortOfPoints') : t('systemShop.earnPointsHint') }}
      <NuxtLink to="/account/growth" class="font-medium text-[var(--md-sys-color-primary)] underline underline-offset-2">
        {{ t('systemShop.earnPoints') }}
      </NuxtLink>
    </p>
    <p v-else-if="shortfallKind === 'BALANCE'" data-testid="wallet-pay-recharge" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
      {{ shortOfFunds ? t('systemShop.shortOfFunds') : t('systemShop.rechargeHint') }}
      <NuxtLink to="/account/wallet" class="font-medium text-[var(--md-sys-color-primary)] underline underline-offset-2">
        {{ t('systemShop.recharge') }}
      </NuxtLink>
    </p>
  </div>
</template>
