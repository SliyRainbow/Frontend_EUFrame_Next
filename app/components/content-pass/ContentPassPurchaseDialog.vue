<script setup lang="ts">
/**
 * 买一档内容通行证：开通、续期或升级，用积分或余额付。
 *
 * - 买下会怎样（到哪天、是否比现在那张更早到期）由后端算好，跟着套餐传进来；这里只照着写。
 * - 成人指导及以上要勾选「已满 18 周岁」；升级后反而更早到期的，要勾选「知道并仍要升级」，否则不能提交。
 * - 扣多少由后端按标价定；确认价、手上的通行证在这期间变了，后端一分不扣、回 409，
 *   这里提示一句并让页面重新拿一遍，请买家看过最新的再买。
 * - 每打开一次生成一个幂等键：网络重试、连点都带同一个键，只成交一次。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import WalletPaymentPicker from '../system-shop/WalletPaymentPicker.vue'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useWalletPayment } from '../../composables/system-shop/useWalletPayment'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { isStalePassOfferError, purchasePass } from '../../features/content-pass/api/content-pass'
import type { MyPass, PassPlanOffer, PassPurchaseReceipt } from '../../features/content-pass/model/content-pass'
import { ratingHint, ratingLabel } from '../../features/content-pass/presentation/content-pass'
import { isInsufficientFundsError } from '../../features/system-shop/api/wallet-errors'
import { durationLabel, expiryLabel, priceLabel } from '../../features/system-shop/presentation/wallet-price'
import { ApiError } from '../../services/http'

const props = defineProps<{
  /** 要买的那一档；null 即关闭。 */
  offer: PassPlanOffer | null
  /** 现在手上的通行证：升级会更早到期时，据此写清楚少了哪一段 */
  current: MyPass | null
}>()

const emit = defineEmits<{
  close: []
  purchased: [receipt: PassPurchaseReceipt]
  /** 价格或手上的通行证在打开之后变了：页面该重新拿一遍 */
  stale: []
}>()

const { t, locale } = useI18n()
const feedback = useFeedback()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const payment = useWalletPayment(() => props.offer)
const { sessionKey } = useAuthSession()
const requests = useRequestScope(() => JSON.stringify([sessionKey.value, props.offer?.id]))

const busy = ref(false)
const ageAttested = ref(false)
const acceptShorter = ref(false)
const receipt = ref<PassPurchaseReceipt | null>(null)
let idempotencyKey = ''

watch(() => props.offer, (offer) => {
  requests.invalidate()
  busy.value = false
  receipt.value = null
  ageAttested.value = false
  acceptShorter.value = false
  if (!offer) return
  idempotencyKey = crypto.randomUUID()
  payment.reset()
}, { immediate: true, flush: 'sync' })
watch(sessionKey, () => {
  busy.value = false
  receipt.value = null
  ageAttested.value = acceptShorter.value = false
  emit('close')
}, { flush: 'sync' })

const title = computed(() => {
  if (receipt.value) return t('contentPass.purchase.successTitle')
  if (props.offer?.change === 'EXTEND') return t('contentPass.purchase.renewTitle')
  if (props.offer?.change === 'UPGRADE') return t('contentPass.purchase.upgradeTitle')
  return t('contentPass.purchase.title')
})

const resultLine = computed(() => {
  const offer = props.offer
  if (!offer) return ''
  return t('contentPass.purchase.result', {
    rating: ratingLabel(offer.rating, t),
    expiry: expiryLabel(offer.resultingExpiresAt, true, locale.value, t)
  })
})

/** 升级后会更早到期：写清楚现在的到哪天、升级后的到哪天。 */
const shorterLine = computed(() => {
  const offer = props.offer
  const current = props.current
  if (!offer?.shortensCurrent || !current) return ''
  return t('contentPass.purchase.shorter', {
    current: ratingLabel(current.rating, t),
    currentExpiry: expiryLabel(current.expiresAt, true, locale.value, t),
    rating: ratingLabel(offer.rating, t),
    newExpiry: expiryLabel(offer.resultingExpiresAt, true, locale.value, t)
  })
})

const canBuy = computed(() => {
  const offer = props.offer
  if (!offer || offer.change === null || busy.value || !payment.selected.value?.affordable) return false
  if (offer.ageAttestationRequired && !ageAttested.value) return false
  return !offer.shortensCurrent || acceptShorter.value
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
      acceptShorterPass: acceptShorter.value,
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
        <p class="font-semibold text-[var(--md-sys-color-on-surface)]">{{ offer.name }}</p>
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ ratingLabel(offer.rating, t) }} · {{ durationLabel(offer.durationDays, t) }} · {{ ratingHint(offer.rating, t) }}
        </p>
      </div>

      <p v-if="receipt" data-testid="content-pass-purchase-receipt" class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface)]">
        {{ t('systemShop.receipt', { expiry: expiryLabel(receipt.expiresAt, true, locale, t), purchaseNo: receipt.purchaseNo }) }}
      </p>

      <template v-else>
        <p data-testid="content-pass-purchase-result" class="text-sm text-[var(--md-sys-color-on-surface)]">{{ resultLine }}</p>

        <div
          v-if="offer.shortensCurrent"
          data-testid="content-pass-purchase-shorter"
          class="space-y-2 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-custom-color-warning-container)] p-3 text-sm text-[var(--md-custom-color-on-warning-container)]"
        >
          <p class="leading-relaxed">{{ shorterLine }}</p>
          <label class="flex items-center gap-2">
            <md-checkbox
              data-testid="content-pass-accept-shorter"
              :checked="acceptShorter || undefined"
              @change="acceptShorter = checkedOf($event)"
            />
            {{ t('contentPass.purchase.acceptShorter') }}
          </label>
        </div>

        <div v-if="offer.ageAttestationRequired" data-testid="content-pass-purchase-age" class="space-y-1 text-sm">
          <p class="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">{{ t('contentPass.purchase.ageHint') }}</p>
          <label class="flex items-center gap-2 text-[var(--md-sys-color-on-surface)]">
            <md-checkbox
              data-testid="content-pass-age-attested"
              :checked="ageAttested || undefined"
              @change="ageAttested = checkedOf($event)"
            />
            {{ t('contentPass.purchase.ageAttestation') }}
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
      <md-filled-button v-if="receipt" data-testid="content-pass-purchase-close" @click="emit('close')">
        {{ t('contentPass.purchase.close') }}
      </md-filled-button>
      <template v-else>
        <md-text-button @click="emit('close')">{{ t('common.cancel') }}</md-text-button>
        <md-filled-button data-testid="content-pass-purchase-confirm" :disabled="!canBuy || undefined" @click="buy">
          {{ busy
            ? t('systemShop.paying')
            : t('systemShop.confirm', { price: offer && payment.method.value ? priceLabel(offer, payment.method.value, t) : '' }) }}
        </md-filled-button>
      </template>
    </template>
  </ModalDialog>
</template>
