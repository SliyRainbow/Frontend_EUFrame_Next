<script setup lang="ts">
/**
 * 买一件装扮：选用积分还是余额付，确认之后从钱包里扣。买完可以直接穿上。
 *
 * - 扣多少由后端按标价定；这里提交的确认价只用来发现「看到的价已经变了」，变了后端一分不扣、回 409，
 *   这里提示一句并让商城重新上货，请买家看过新价再买。
 * - 每打开一次生成一个幂等键：网络重试、连点都带同一个键，只成交一次；买完再买（续费）是新的一次。
 * - 付款方式与钱够不够见 WalletPaymentPicker / useWalletPayment（与内容通行证共用）。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import DecorationPreview from './DecorationPreview.vue'
import WalletPaymentPicker from '../wallet-pay/WalletPaymentPicker.vue'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'
import { useWalletPayment } from '../../composables/wallet-pay/useWalletPayment'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { equipDecoration, isDecorationPriceChangedError, purchaseDecoration } from '../../features/decoration/api/decoration'
import { isInsufficientFundsError } from '../../features/wallet-pay/api/walletErrors'
import type { DecorationItem, Ownership, PurchaseReceipt } from '../../features/decoration/model/decoration'
import { kindLabel } from '../../features/decoration/presentation/decoration'
import { durationLabel, expiryLabel, priceLabel } from '../../features/wallet-pay/presentation/walletPrice'
import { ApiError } from '../../services/http'

const props = defineProps<{
  /** 要买的装扮；null 即关闭。 */
  item: DecorationItem | null
  ownership: Ownership
}>()

const emit = defineEmits<{
  'close': []
  'purchased': [receipt: PurchaseReceipt]
  /** 价格在打开之后被改过：商城该重新上货 */
  'price-changed': []
}>()

const { t, locale } = useI18n()
const feedback = useFeedback()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const currentProfile = useCurrentUserProfile()
const payment = useWalletPayment(() => props.item)
const { sessionKey } = useAuthSession()
const requests = useRequestScope(() => JSON.stringify([sessionKey.value, props.item?.id]))

const busy = ref(false)
const receipt = ref<PurchaseReceipt | null>(null)
let idempotencyKey = ''

const profile = computed(() => currentProfile.profile.value)
const canBuy = computed(() => !!props.item && props.ownership !== 'permanent'
  && !!payment.selected.value?.affordable && !busy.value)

watch(() => props.item, (item) => {
  requests.invalidate()
  busy.value = false
  receipt.value = null
  if (!item) return
  idempotencyKey = crypto.randomUUID()
  payment.reset()
}, { immediate: true, flush: 'sync' })
watch(sessionKey, () => {
  busy.value = false
  receipt.value = null
  emit('close')
}, { flush: 'sync' })

async function buy() {
  const item = props.item
  const method = payment.method.value
  const price = payment.confirmedPrice()
  if (!item || !method || price === null || !canBuy.value) return
  const request = requests.begin()
  if (!request.current()) return
  busy.value = true
  try {
    const result = await purchaseDecoration({ itemId: item.id, paymentMethod: method, confirmedPrice: price, idempotencyKey },
      { apiBase, signal: request.signal })
    if (!request.current()) return
    receipt.value = result
    feedback.success(t('decoration.purchase.done', { name: item.name }))
    emit('purchased', receipt.value)
    payment.settled()
  } catch (error) {
    if (!request.current()) {
      if (error instanceof ApiError) error.silent = true
      return
    }
    if (isDecorationPriceChangedError(error)) {
      (error as ApiError).silent = true
      feedback.warning(t('decoration.purchase.priceChanged'))
      emit('price-changed')
      emit('close')
    } else if (isInsufficientFundsError(error)) {
      // 钱包刚被别处花过：就地说清楚，并给充值入口
      (error as ApiError).silent = true
      payment.ranShort()
    }
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}

async function wearNow() {
  const item = props.item
  if (!item || busy.value) return
  const request = requests.begin()
  if (!request.current()) return
  busy.value = true
  try {
    const appearance = await equipDecoration(item.id, { apiBase, signal: request.signal })
    if (!request.current()) return
    currentProfile.setDecorations(appearance)
    feedback.success(t('decoration.wardrobe.equipped', { name: item.name }))
    emit('close')
  } catch (error) {
    // 全局错误钩子已提示
    if (!request.current() && error instanceof ApiError) error.silent = true
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}
</script>

<template>
  <ModalDialog
    :open="item !== null"
    :title="receipt ? t('decoration.purchase.successTitle') : (ownership === 'timed' ? t('decoration.purchase.renewTitle') : t('decoration.purchase.title'))"
    icon="i-lucide-sparkles"
    max-width="30rem"
    data-testid="decoration-purchase-dialog"
    @close="emit('close')"
  >
    <div v-if="item" class="space-y-4">
      <div class="flex items-center gap-4 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-low)] p-4">
        <div class="grid h-24 w-28 shrink-0 place-items-center">
          <DecorationPreview :item="item" :avatar-url="profile?.avatar" :nickname="profile?.nickname" />
        </div>
        <div class="min-w-0">
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ kindLabel(item.kind, t) }}
          </p>
          <p class="truncate font-semibold text-[var(--md-sys-color-on-surface)]">
            {{ item.name }}
          </p>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ durationLabel(item.durationDays, t) }}
          </p>
        </div>
      </div>

      <p v-if="receipt" data-testid="decoration-purchase-receipt" class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface)]">
        {{ t('systemShop.receipt', { expiry: expiryLabel(receipt.expiresAt, true, locale, t), purchaseNo: receipt.purchaseNo }) }}
      </p>

      <template v-else>
        <p v-if="ownership === 'timed'" class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('decoration.purchase.renewHint') }}
        </p>
        <WalletPaymentPicker
          v-model="payment.method.value"
          :priced="item"
          :options="payment.options.value"
          :funds="payment.funds.value"
          :short-of-funds="payment.shortOfFunds.value"
        />
      </template>
    </div>

    <template #actions>
      <template v-if="receipt">
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">
          {{ t('decoration.purchase.later') }}
        </button>
        <button type="button" data-testid="decoration-purchase-wear" :disabled="busy" class="ui-dialog-btn ui-dialog-btn--primary" @click="wearNow">
          {{ t('decoration.purchase.wearNow') }}
        </button>
      </template>
      <template v-else>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">
          {{ t('common.cancel') }}
        </button>
        <button type="button" data-testid="decoration-purchase-confirm" :disabled="!canBuy" class="ui-dialog-btn ui-dialog-btn--primary" @click="buy">
          {{ busy
            ? t('systemShop.paying')
            : t('systemShop.confirm', { price: item && payment.method.value ? priceLabel(item, payment.method.value, t) : '' }) }}
        </button>
      </template>
    </template>
  </ModalDialog>
</template>
