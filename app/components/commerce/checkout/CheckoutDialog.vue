<script setup lang="ts">
/**
 * 确认订单弹窗：在商品页 / 购物车原地弹出（对齐淘宝、京东），不再跳去一个被拉成长条的独立结算页。
 *
 * <p>左栏核对"买什么、送到哪"：收货地址、按商户分组的商品（立即购买时还能换规格、改数量），
 * 每组下面是这张单的商品金额、满减、运费与小计；右栏选"怎么付"；底栏常驻实付金额与提交按钮——
 * 内容再长，要付多少钱和那个按钮都不会被滚出视野。钱数都来自后端报价。</p>
 *
 * <p>状态与流程都在 useCheckout 里，这里只负责摆放。页面把来源交进来即打开，置为 null 即关闭。</p>
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import IconButton from '../../ui/IconButton.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import ShippingAddressForm from '../ShippingAddressForm.vue'
import CheckoutAddressPicker from './CheckoutAddressPicker.vue'
import CheckoutGroupSummary from './CheckoutGroupSummary.vue'
import CheckoutPayMethods from './CheckoutPayMethods.vue'
import PaymentChannelPicker from '../PaymentChannelPicker.vue'
import MerchantAvatar from '../MerchantAvatar.vue'
import QuantityStepper from '../QuantityStepper.vue'
import { useCheckout, type CheckoutBlocker, type CheckoutSource } from '../../../composables/commerce/useCheckout'
import { useMaterialWebGroups } from '../../../composables/ui/useMaterialWebGroups'
import { safeImageUrl } from '../../../utils/safeUrl'
import {
  lineAmount,
  linePoints,
  settlementCurrency,
  type CheckoutLine,
  type OrderQuote,
  type SettlementCurrency
} from '../../../features/commerce/model/checkout'
import { createAddress } from '../../../features/commerce/api/shippingAddress'
import {
  emptyShippingAddressInput,
  isAddressInputComplete,
  normalizeShippingAddressInput,
  type ShippingAddressInput
} from '../../../features/commerce/model/shippingAddress'
import { skuInStock, type ProductSku } from '../../../features/commerce/model/storefront'
import { priceOptionsLabel } from '../../../features/commerce/presentation/order'
import { formatMoneyAmount } from '../../../utils/amount'

const props = defineProps<{
  /** 结算来源；null 即关闭。 */
  source: CheckoutSource | null
}>()

const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const checkout = useCheckout()
useMaterialWebGroups(['chips', 'radio', 'checkbox'], () => Boolean(props.source))

const activeSubView = ref<'add-address' | null>(null)
const addressForm = ref<ShippingAddressInput>(emptyShippingAddressInput(false))
const addressSaving = ref(false)
const addressFormReady = computed(() => isAddressInputComplete(addressForm.value))

watch(() => props.source, (next) => {
  activeSubView.value = null
  addressSaving.value = false
  if (next) checkout.open(next)
  else checkout.close()
}, { immediate: true })

function openAddAddress() {
  addressForm.value = emptyShippingAddressInput(checkout.addresses.value.length === 0)
  activeSubView.value = 'add-address'
}

function backToCheckout() {
  if (addressSaving.value) return
  activeSubView.value = null
}

function handleBackdropOrEscape() {
  if (activeSubView.value !== null) {
    backToCheckout()
    return
  }
  emit('close')
}

async function submitNewAddress() {
  if (!addressFormReady.value || addressSaving.value) return
  addressSaving.value = true
  try {
    const created = await createAddress(normalizeShippingAddressInput(addressForm.value), { apiBase })
    if (!props.source) return
    checkout.registerAddress(created)
    activeSubView.value = null
  } catch {
    // 全局错误钩子已提示；保留已填表单，方便买家修改后重试
  } finally {
    addressSaving.value = false
  }
}

const isDirect = computed(() => checkout.product.value !== null)

/**
 * 每组实际用什么结，行小计据此只写要付的那一种价，与底栏实付同一口径。
 *
 * <p>付法还没定（余额还在取）时按现金类付法显示：默认付法总是现金类优先，
 * 这样余额取回、默认付法落定之后，行小计的数字不会跳一下。</p>
 */
const groupCurrencies = computed(() => {
  const method = checkout.payMethod.value ?? 'CASH'
  return new Map(checkout.groups.value.map(group => [group.merchantId, settlementCurrency(group, method)]))
})

/** 每张单的报价，按店铺取。 */
const quotesByMerchant = computed(() =>
  new Map<string, OrderQuote>((checkout.orderQuotes.value ?? []).map(quote => [quote.merchantId, quote])))

function lineTotalLabel(line: CheckoutLine, currency: SettlementCurrency | null): string {
  if (currency === 'cash') return priceOptionsLabel(lineAmount(line), null, t)
  if (currency === 'points') return priceOptionsLabel(null, linePoints(line), t)
  // 这一组哪种都付不了（拦截提示里已说明）：两种价都列出来
  return priceOptionsLabel(lineAmount(line), linePoints(line), t)
}

function unitPriceLabel(line: CheckoutLine): string {
  return priceOptionsLabel(line.unitAmount, line.unitPoints, t)
}

function skuChipLabel(sku: ProductSku): string {
  const price = priceOptionsLabel(sku.priceAmount, sku.pricePoints, t)
  return price === '—' ? sku.displayName : `${sku.displayName} · ${price}`
}

/** 底栏的实付：按所选付法取应付；现金类付法里夹着积分商品时两者都写出来。新报价还在路上时写「计算中」。 */
const payableLabel = computed(() => {
  const quote = checkout.quote.value
  if (!quote) {
    const calculating = checkout.source.value !== null && !checkout.quoteFresh.value && !checkout.quoteError.value
    return calculating ? t('pages.checkout.calculating') : '—'
  }
  const parts: string[] = []
  if (quote.amount !== null) parts.push(t('pages.market.card.money', { amount: formatMoneyAmount(quote.amount) }))
  if (quote.points > 0 || quote.amount === null) parts.push(t('pages.market.card.points', { points: quote.points }))
  return parts.join(' + ')
})

function blockerMessage(blocker: CheckoutBlocker): string {
  if (blocker.kind === 'quote') return blocker.message
  if (blocker.kind === 'unpayable') {
    return t('pages.checkout.blockers.unpayable', { merchant: blocker.merchantName ?? t('pages.cart.unknownSeller') })
  }
  return t(`pages.checkout.blockers.${blocker.kind}`)
}
</script>

<template>
  <ModalDialog
    :open="source !== null"
    :title="activeSubView === 'add-address' ? t('account.addresses.createTitle') : t('pages.checkout.title')"
    :icon="activeSubView === 'add-address' ? 'i-lucide-map-pin' : 'i-lucide-clipboard-check'"
    :max-width="activeSubView === 'add-address' ? '36rem' : '58rem'"
    data-testid="checkout-dialog"
    @close="handleBackdropOrEscape"
  >
    <template v-if="activeSubView === 'add-address'" #headerStart>
      <IconButton
        data-testid="checkout-subview-back"
        :label="t('pages.checkout.address.backToCheckout')"
        variant="standard"
        icon="i-lucide-arrow-left"
        :disabled="addressSaving"
        @click="backToCheckout"
      />
    </template>

    <div v-if="activeSubView === 'add-address'" data-testid="checkout-address-subview">
      <ShippingAddressForm
        v-model="addressForm"
        form-id="checkout-address-form"
        id-prefix="checkout-addr"
        test-id-prefix="checkout-address"
        :disabled="addressSaving"
        @submit="submitNewAddress"
      />
    </div>

    <div v-show="activeSubView === null" class="grid gap-5 md:grid-cols-[minmax(0,1fr)_18rem]">
      <div class="min-w-0 space-y-4">
        <CheckoutAddressPicker
          :addresses="checkout.addresses.value"
          :selected-id="checkout.selectedAddressId.value"
          :loaded="checkout.addressesLoaded.value"
          @select="checkout.selectedAddressId.value = $event"
          @add="openAddAddress"
        />

        <section
          v-for="group in checkout.groups.value"
          :key="group.merchantId"
          :data-testid="`checkout-group-${group.merchantId}`"
          class="overflow-hidden rounded-[var(--md-sys-shape-large)]"
        >
          <header class="flex items-center gap-2 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-4 py-2 text-sm font-medium text-[var(--md-sys-color-on-surface)]">
            <MerchantAvatar :src="group.merchantAvatarUrl" :name="group.merchantName" size="sm" />
            {{ group.merchantName ?? t('pages.cart.unknownSeller') }}
          </header>
          <div
            v-for="line in group.lines"
            :key="line.key"
            :data-testid="`checkout-line-${line.key}`"
            class="flex gap-3 px-4 py-3"
          >
            <span class="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-[var(--md-sys-shape-small)] bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)]">
              <img v-if="safeImageUrl(line.imageUrl)" loading="lazy" decoding="async" :src="safeImageUrl(line.imageUrl)" alt="" class="absolute inset-0 size-full object-cover">
              <UIcon v-else name="i-lucide-package" class="size-6" />
            </span>
            <!-- 标题与小计一行、单价与数量一行（对齐京东）：窄屏上标题不会被右侧一整列挤成两三个字宽 -->
            <div class="min-w-0 flex-1 text-sm">
              <div class="flex items-start justify-between gap-3">
                <p class="line-clamp-2 min-w-0 font-medium leading-snug text-[var(--md-sys-color-on-surface)]">
                  {{ line.title }}
                </p>
                <span
                  :data-testid="`checkout-line-total-${line.key}`"
                  class="shrink-0 font-semibold tabular-nums text-[var(--md-sys-color-primary)]"
                >{{ lineTotalLabel(line, groupCurrencies.get(group.merchantId) ?? null) }}</span>
              </div>
              <p v-if="line.skuName" class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ line.skuName }}
              </p>
              <div class="mt-1.5 flex items-center justify-between gap-2">
                <p class="min-w-0 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('pages.checkout.unitPrice', { price: unitPriceLabel(line) }) }}
                </p>
                <!-- 立即购买可以在这里改数量；购物车来的条目数量在购物车里改 -->
                <QuantityStepper
                  v-if="isDirect"
                  :model-value="checkout.quantity.value"
                  :max="checkout.maxQuantity.value"
                  test-id="checkout-quantity"
                  @update:model-value="checkout.setQuantity"
                />
                <span v-else class="shrink-0 text-xs text-[var(--md-sys-color-on-surface-variant)]">× {{ line.quantity }}</span>
              </div>
            </div>
          </div>
          <CheckoutGroupSummary
            v-if="quotesByMerchant.get(group.merchantId) && groupCurrencies.get(group.merchantId)"
            :quote="quotesByMerchant.get(group.merchantId)!"
            :currency="groupCurrencies.get(group.merchantId)!"
            :stale="!checkout.quoteFresh.value"
          />
        </section>

        <!-- 立即购买：在弹窗里就能换规格（对齐京东），不必关掉回商品页重选 -->
        <section v-if="checkout.product.value && checkout.product.value.skus.length > 1" data-testid="checkout-skus" class="space-y-2">
          <h3 class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
            {{ t('pages.checkout.sku') }}
          </h3>
          <div class="flex flex-wrap gap-2">
            <md-filter-chip
              v-for="sku in checkout.product.value.skus"
              :key="sku.id"
              :data-testid="`checkout-sku-${sku.id}`"
              :label="skuChipLabel(sku)"
              :selected="checkout.skuId.value === sku.id || undefined"
              :disabled="!skuInStock(sku) || undefined"
              @click="checkout.selectSku(sku.id)"
            />
          </div>
        </section>

        <ul v-if="checkout.blockers.value.length" data-testid="checkout-blockers" role="alert" class="space-y-1">
          <li
            v-for="blocker in checkout.blockers.value"
            :key="blocker.kind + (blocker.kind === 'unpayable' ? blocker.merchantName : '')"
            class="flex items-start gap-2 rounded-[var(--md-sys-shape-small)] bg-[var(--md-sys-color-error-container)] px-3 py-2 text-xs text-[var(--md-sys-color-on-error-container)]"
          >
            <UIcon name="i-lucide-circle-alert" class="mt-px size-3.5 shrink-0" />
            <span class="min-w-0 flex-1">{{ blockerMessage(blocker) }}</span>
            <button
              v-if="blocker.kind === 'quote'"
              type="button"
              data-testid="checkout-quote-retry"
              class="shrink-0 font-medium underline underline-offset-2"
              @click="checkout.retryQuote"
            >
              {{ t('common.retry') }}
            </button>
          </li>
        </ul>
      </div>

      <aside :aria-label="t('pages.checkout.paymentRegion')" class="space-y-4 self-start rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-low)] p-4">
        <CheckoutPayMethods
          :options="checkout.payOptions.value"
          :model-value="checkout.payMethod.value"
          :wallet="checkout.wallet.value"
          :loading="!checkout.payOptionsReady.value"
          @update:model-value="checkout.choosePayMethod"
        />
        <PaymentChannelPicker
          v-if="checkout.payMethod.value === 'CASH'"
          v-model="checkout.onlineChannel.value"
          :disabled="checkout.submitting.value"
          @availability="checkout.channelsAvailable.value = $event"
        />
        <p
          v-if="checkout.combinedCashCheckout.value"
          data-testid="checkout-combined-hint"
          class="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ t('pages.checkout.combinedPaymentHint', { count: checkout.cashOrderCount.value }) }}
        </p>
        <p class="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('pages.checkout.previewHint') }}
        </p>
      </aside>
    </div>

    <template #actions>
      <template v-if="activeSubView === 'add-address'">
        <span class="mr-auto self-center text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('pages.checkout.address.returnsToCheckout') }}
        </span>
        <button
          type="button"
          data-testid="checkout-address-cancel"
          class="ui-dialog-btn ui-dialog-btn--text self-center"
          :disabled="addressSaving"
          @click="backToCheckout"
        >
          {{ t('common.cancel') }}
        </button>
        <button
          type="submit"
          form="checkout-address-form"
          data-testid="checkout-address-submit"
          class="ui-dialog-btn ui-dialog-btn--primary self-center"
          :disabled="!addressFormReady || addressSaving"
        >
          {{ addressSaving ? t('common.saving') : t('pages.checkout.address.saveAndUse') }}
        </button>
      </template>
      <template v-else>
        <div class="mr-auto min-w-0 self-center">
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('pages.checkout.itemCount', { count: checkout.totalItems.value }) }}
          </p>
          <p class="text-sm text-[var(--md-sys-color-on-surface)]">
            {{ t('pages.checkout.payable') }}
            <strong data-testid="checkout-payable" class="ml-1 text-xl font-bold tabular-nums text-[var(--md-sys-color-primary)]">{{ payableLabel }}</strong>
          </p>
        </div>
        <button type="button" data-testid="checkout-cancel" class="ui-dialog-btn ui-dialog-btn--text self-center" @click="emit('close')">
          {{ t('common.cancel') }}
        </button>
        <button
          type="button"
          class="ui-dialog-btn ui-dialog-btn--primary self-center"
          data-testid="checkout-submit"
          :disabled="!checkout.canSubmit.value"
          @click="checkout.submit"
        >
          {{ checkout.submitting.value ? t('pages.checkout.submitting') : t(checkout.combinedCashCheckout.value ? 'pages.checkout.submitCombined' : 'pages.checkout.submit') }}
        </button>
      </template>
    </template>
  </ModalDialog>
</template>
