<script setup lang="ts">
/** Premium-pass purchase: server-priced, age-confirmed and idempotent; active access is extended. */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import WalletPaymentPicker from '../wallet-pay/WalletPaymentPicker.vue'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useMaterialWebGroups } from '../../composables/ui/useMaterialWebGroups'
import { useWalletPayment } from '../../composables/wallet-pay/useWalletPayment'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { isStalePassOfferError, purchasePass } from '../../features/content-pass/api/contentPass'
import type { PassPlanOffer, PassPurchaseReceipt } from '../../features/content-pass/model/contentPass'
import { ratingHint } from '../../features/content-pass/presentation/contentPass'
import { isInsufficientFundsError } from '../../features/wallet-pay/api/walletErrors'
import { durationLabel, expiryLabel, priceLabel } from '../../features/wallet-pay/presentation/walletPrice'
import { ApiError } from '../../services/http'

const props = defineProps<{
  /** 目标购买档位；为 null 时关闭弹窗。 */
  offer: PassPlanOffer | null
}>()

const emit = defineEmits<{
  close: []
  purchased: [receipt: PassPurchaseReceipt]
  /** 价格或手上的通行证在打开之后变了：页面该重新拿一遍 */
  stale: []
}>()

const { t, locale } = useI18n()
useMaterialWebGroups(['checkbox'], () => Boolean(props.offer))
const feedback = useFeedback()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const payment = useWalletPayment(() => props.offer)
const { sessionKey } = useAuthSession()
const requests = useRequestScope(() => JSON.stringify([sessionKey.value, props.offer?.id]))

const busy = ref(false)
const ageAttested = ref(false)
const shorterPassAccepted = ref(false)
const receipt = ref<PassPurchaseReceipt | null>(null)
let idempotencyKey = ''

watch(() => props.offer, (offer) => {
  requests.invalidate()
  busy.value = false
  receipt.value = null
  ageAttested.value = false
  shorterPassAccepted.value = false
  if (!offer) return
  idempotencyKey = crypto.randomUUID()
  payment.reset()
}, { immediate: true, flush: 'sync' })
watch(sessionKey, () => {
  busy.value = false
  receipt.value = null
  ageAttested.value = false
  shorterPassAccepted.value = false
  emit('close')
}, { flush: 'sync' })

const title = computed(() => {
  if (receipt.value) return t('contentPass.purchase.successTitle')
  if (props.offer?.change === 'EXTEND') return t('contentPass.purchase.renewTitle')
  return t('contentPass.purchase.title')
})

const resultLine = computed(() => {
  const offer = props.offer
  if (!offer) return ''
  return t('contentPass.purchase.result', {
    name: offer.name,
    expiry: expiryLabel(offer.resultingExpiresAt, true, locale.value, t)
  })
})

const canBuy = computed(() => {
  const offer = props.offer
  if (!offer || offer.change === null || busy.value || !payment.selected.value?.affordable) return false
  if (offer.ageAttestationRequired && !ageAttested.value) return false
  if (offer.shortensCurrent && !shorterPassAccepted.value) return false
  return true
})

function checkedOf(event: Event): boolean {
  return (event.target as HTMLInputElement).checked
}

async function buy() {
  const offer = props.offer
  const method = payment.method.value
  const price = payment.confirmedPrice()
  if (!offer || !method || price === null || !canBuy.value) return
  const request = requests.begin()
  if (!request.current()) return
  busy.value = true
  try {
    const result = await purchasePass({
      planId: offer.id,
      paymentMethod: method,
      confirmedPrice: price,
      acceptShorterPass: shorterPassAccepted.value,
      ageAttested: ageAttested.value,
      idempotencyKey
    }, { apiBase, signal: request.signal })
    if (!request.current()) return
    receipt.value = result
    feedback.success(t('contentPass.purchase.done', { name: offer.name }))
    emit('purchased', receipt.value)
    payment.settled()
  } catch (error) {
    if (!request.current()) {
      if (error instanceof ApiError) error.silent = true
      return
    }
    if (isStalePassOfferError(error)) {
      (error as ApiError).silent = true
      feedback.warning(t('contentPass.purchase.stale'))
      emit('stale')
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
</script>

<template>
  <ModalDialog
    :open="offer !== null"
    :title="title"
    icon="i-lucide-badge-check"
    max-width="30rem"
    data-testid="content-pass-purchase-dialog"
    @close="emit('close')"
  >
    <div v-if="offer" class="space-y-4">
      <div class="rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-low)] p-4">
        <p class="font-semibold text-[var(--md-sys-color-on-surface)]">
          {{ offer.name }}
        </p>
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ durationLabel(offer.durationDays, t) }} · {{ ratingHint(offer.rating, t) }}
        </p>
      </div>

      <p v-if="receipt" data-testid="content-pass-purchase-receipt" class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface)]">
        {{ t('systemShop.receipt', { expiry: expiryLabel(receipt.expiresAt, true, locale, t), purchaseNo: receipt.purchaseNo }) }}
      </p>

      <template v-else>
        <p data-testid="content-pass-purchase-result" class="text-sm text-[var(--md-sys-color-on-surface)]">
          {{ resultLine }}
        </p>

        <div v-if="offer.ageAttestationRequired" data-testid="content-pass-purchase-age" class="space-y-1 text-sm">
          <p class="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('contentPass.purchase.ageHint') }}
          </p>
          <label class="flex items-center gap-2 text-[var(--md-sys-color-on-surface)]">
            <md-checkbox
              data-testid="content-pass-age-attested"
              :checked="ageAttested || undefined"
              @change="ageAttested = checkedOf($event)"
            />
            {{ t('contentPass.purchase.ageAttestation') }}
          </label>
        </div>

        <div v-if="offer.shortensCurrent" data-testid="content-pass-purchase-shorter" class="space-y-2 rounded-lg bg-[var(--md-sys-color-error-container)] p-3 text-sm text-[var(--md-sys-color-on-error-container)]">
          <p class="leading-relaxed">
            {{ t('contentPass.purchase.shorterHint', {
              current: expiryLabel(offer.currentExpiresAt ?? null, true, locale, t),
              next: expiryLabel(offer.resultingExpiresAt, true, locale, t)
            }) }}
          </p>
          <label class="flex items-start gap-2">
            <md-checkbox
              data-testid="content-pass-shorter-attested"
              :checked="shorterPassAccepted || undefined"
              @change="shorterPassAccepted = checkedOf($event)"
            />
            <span>{{ t('contentPass.purchase.shorterAttestation') }}</span>
          </label>
        </div>

        <WalletPaymentPicker
          v-model="payment.method.value"
          :priced="offer"
          :options="payment.options.value"
          :funds="payment.funds.value"
          :short-of-funds="payment.shortOfFunds.value"
        />
      </template>
    </div>

    <template #actions>
      <button v-if="receipt" type="button" data-testid="content-pass-purchase-close" class="ui-dialog-btn ui-dialog-btn--primary" @click="emit('close')">
        {{ t('contentPass.purchase.close') }}
      </button>
      <template v-else>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">
          {{ t('common.cancel') }}
        </button>
        <button type="button" data-testid="content-pass-purchase-confirm" :disabled="!canBuy" class="ui-dialog-btn ui-dialog-btn--primary" @click="buy">
          {{ busy
            ? t('systemShop.paying')
            : t('systemShop.confirm', { price: offer && payment.method.value ? priceLabel(offer, payment.method.value, t) : '' }) }}
        </button>
      </template>
    </template>
  </ModalDialog>
</template>
