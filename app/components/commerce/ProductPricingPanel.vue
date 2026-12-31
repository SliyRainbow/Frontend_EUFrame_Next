<script setup lang="ts">
/** 统一展示当前规格的价格、已享优惠和可用店铺优惠，明细复用站内弹层。 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ProductPrice from './ProductPrice.vue'
import ModalDialog from '../ui/ModalDialog.vue'
import LoadErrorState from '../ui/LoadErrorState.vue'
import UIcon from '../ui/UIcon.vue'
import { useShopOffers } from '../../composables/commerce/useShopOffers'
import type { ProductSku } from '../../features/commerce/model/product'
import type { ActiveProductDiscount } from '../../features/commerce/model/promotion'
import { productPricing } from '../../features/commerce/presentation/productPricing'
import { countdownLabel, countdownParts, productDiscountLabel, shippingOfferLabel, spendDiscountTiersLabel } from '../../features/commerce/presentation/promotion'
import { formatOrderTime, priceOptionsLabel } from '../../features/commerce/presentation/order'

const props = defineProps<{
  productId: string
  merchantId: string
  sku: ProductSku | null
  quantity: number
  discount: ActiveProductDiscount | null
}>()
const emit = defineEmits<{ refresh: [] }>()
const { t, locale } = useI18n()
const shop = useShopOffers(() => props.merchantId)
const open = ref(false)
const now = ref<number | null>(null)
let timer: ReturnType<typeof setInterval> | null = null

const endsAt = computed(() => [props.discount?.endsAt, shop.offers.value?.spendDiscount?.endsAt].filter((value): value is string => Boolean(value)))
function stopClock() {
  if (timer !== null) clearInterval(timer)
  timer = null
}
function tick() {
  now.value = Date.now()
  if (!endsAt.value.some(end => Date.parse(end) > now.value!)) stopClock()
}
function startClock() {
  stopClock()
  tick()
  if (endsAt.value.some(end => Date.parse(end) > now.value!)) timer = setInterval(tick, 1000)
}
onMounted(startClock)
onBeforeUnmount(stopClock)
watch(endsAt, () => { if (now.value !== null) startClock() })
watch(() => props.productId, () => { open.value = false })

const expired = computed(() => Boolean(props.discount?.endsAt && now.value !== null && Date.parse(props.discount.endsAt) <= now.value))
const activeDiscount = computed(() => expired.value ? null : props.discount)
const pricing = computed(() => productPricing(props.sku, props.quantity, activeDiscount.value !== null))
const displayPrice = computed(() => priceOptionsLabel(pricing.value.amount, pricing.value.points, t))
const hasSavings = computed(() => pricing.value.savedAmount !== null || pricing.value.savedPoints !== null)
const accepts = computed(() => ({ cash: props.sku?.acceptsMoney ?? false, points: props.sku?.acceptsPoints ?? false }))
const spendDiscount = computed(() => {
  const offer = shop.offers.value?.spendDiscount
  return accepts.value.cash && offer && (!offer.endsAt || now.value === null || Date.parse(offer.endsAt) > now.value) ? offer : null
})
const remaining = computed(() => props.discount?.endsAt && now.value !== null ? countdownParts(props.discount.endsAt, now.value) : null)
const discountName = computed(() => props.discount?.name || t('pages.market.pricing.productDiscount'))
const validity = computed(() => props.discount?.endsAt
  ? t('pages.market.productDiscount.endsAt', { time: formatOrderTime(props.discount.endsAt, locale.value) })
  : t('pages.market.productDiscount.ongoing'))
</script>

<template>
  <div class="product-pricing-panel" data-testid="product-pricing-panel">
    <div v-if="activeDiscount" data-testid="product-promotion-heading" class="product-promotion-heading">
      <span class="product-promotion-heading__name"><UIcon name="i-lucide-badge-percent" class="size-5 shrink-0" aria-hidden="true" />{{ discountName }}</span>
      <span class="product-promotion-heading__duration">
        <span v-if="activeDiscount.endsAt === null" data-testid="product-discount-ongoing">{{ validity }}</span>
        <span v-else-if="remaining" data-testid="product-discount-countdown">{{ t('pages.market.productDiscount.endsIn', { time: countdownLabel(remaining, t) }) }}</span>
        <span v-else data-testid="product-discount-ends-at">{{ validity }}</span>
      </span>
    </div>

    <div class="product-pricing-content">
      <slot name="header" />
      <section class="product-pricing" :aria-label="t('pages.market.pricing.title')">
        <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div class="min-w-0">
            <p v-if="sku" data-testid="market-detail-price" :aria-label="t('pages.market.detail.totalPrice', { count: quantity, price: displayPrice })" aria-live="polite" aria-atomic="true" class="flex flex-wrap items-baseline gap-x-2 gap-y-1 break-words text-3xl font-bold tabular-nums tracking-tight text-[var(--md-sys-color-primary)]">
              <ProductPrice :amount="pricing.amount" :points="pricing.points" animated data-testid="product-effective-price" aria-hidden="true" />
              <span v-if="activeDiscount" data-testid="product-price-label" class="product-pricing__label">{{ t('pages.market.pricing.activityPrice') }}</span>
              <ProductPrice v-if="pricing.originalAmount !== null || pricing.originalPoints !== null" :amount="pricing.originalAmount" :points="pricing.originalPoints" animated data-testid="market-detail-original-price" aria-hidden="true" class="text-base font-normal text-[var(--md-sys-color-on-surface-variant)] line-through" />
            </p>
            <p v-else class="text-lg text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('pages.market.card.noPrice') }}
            </p>
            <p v-if="quantity > 1" class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('pages.market.pricing.quantityTotal', { count: quantity }) }}
            </p>
          </div>
          <slot name="rating" />
        </div>

        <button v-if="activeDiscount" type="button" data-testid="product-discount-summary" class="product-pricing__offer" aria-haspopup="dialog" :aria-expanded="open" @click="open = true">
          <span class="product-pricing__row-label">{{ t('pages.market.pricing.applied') }}</span>
          <span class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span class="font-medium">{{ productDiscountLabel(activeDiscount, t) }}</span>
            <span v-if="hasSavings" data-testid="product-discount-savings" class="inline-flex flex-wrap items-baseline gap-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('pages.market.pricing.save') }} <ProductPrice :amount="pricing.savedAmount" :points="pricing.savedPoints" />
            </span>
            <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />
          </span>
        </button>
        <div v-if="expired" data-testid="product-discount-ended" class="mt-2 flex flex-wrap items-center gap-2 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('pages.market.productDiscount.ended') }}
          <button type="button" data-testid="product-discount-refresh" class="font-medium text-[var(--md-sys-color-primary)] underline underline-offset-2" @click="emit('refresh')">
            {{ t('pages.market.productDiscount.refresh') }}
          </button>
        </div>
        <button v-if="spendDiscount" type="button" data-testid="shop-offers-spend-discount" class="product-pricing__offer" aria-haspopup="dialog" :aria-expanded="open" @click="open = true">
          <span class="product-pricing__row-label">{{ t('pages.market.pricing.available') }}</span>
          <span class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span class="font-medium">{{ spendDiscountTiersLabel(spendDiscount, t) }}</span>
            <span v-if="accepts.points" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.market.offers.cashOnly') }}</span>
            <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />
          </span>
        </button>
      </section>

      <LoadErrorState v-if="shop.failed.value" compact :message="t('pages.market.pricing.offersFailed')" :pending="shop.pending.value" retry-test-id="shop-offers-retry" @retry="shop.refresh" />
      <div v-else-if="shop.pending.value && !shop.offers.value" class="ef-shimmer h-5 w-32 rounded-full" aria-hidden="true" />
      <div v-else-if="shop.offers.value && sku" class="product-pricing__shipping">
        <span class="product-pricing__row-label">{{ t('pages.market.offers.shipping') }}</span>
        <p data-testid="shop-offers-shipping" class="flex min-w-0 items-start gap-2 text-sm text-[var(--md-sys-color-on-surface)]">
          <UIcon name="i-lucide-truck" class="mt-0.5 size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />
          <span class="min-w-0">{{ shippingOfferLabel(shop.offers.value.shipping, accepts, t, false) }}</span>
        </p>
      </div>
    </div>

    <ModalDialog :open="open" :title="t('pages.market.pricing.details')" closable :close-label="t('common.close')" :footer="false" max-width="32rem" data-testid="product-offers-dialog" @close="open = false">
      <div class="space-y-4 pb-2">
        <section class="product-offer-summary">
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ sku?.displayName }} · {{ t('pages.market.pricing.quantityTotal', { count: quantity }) }}
          </p>
          <div class="mt-3 flex flex-wrap items-baseline justify-center gap-2 text-3xl font-bold text-[var(--md-sys-color-primary)]">
            <ProductPrice :amount="pricing.amount" :points="pricing.points" />
            <span class="product-pricing__label">{{ t(activeDiscount ? 'pages.market.pricing.activityPrice' : 'pages.market.pricing.goodsPrice') }}</span>
          </div>
          <p v-if="hasSavings" class="mt-2 flex flex-wrap items-baseline justify-center gap-1 text-sm text-[var(--md-sys-color-primary)]">
            {{ t('pages.market.pricing.saved') }} <ProductPrice :amount="pricing.savedAmount" :points="pricing.savedPoints" />
          </p>
          <dl v-if="activeDiscount && hasSavings" data-testid="product-discount-breakdown" class="product-discount-breakdown">
            <div><dt>{{ t('pages.market.pricing.beforeDiscount') }}</dt><dd><ProductPrice :amount="pricing.regularAmount" :points="pricing.regularPoints" /></dd></div>
            <div>
              <dt>{{ t('pages.market.pricing.productDiscount') }}</dt><dd class="text-[var(--md-sys-color-primary)]">
                − <ProductPrice :amount="pricing.savedAmount" :points="pricing.savedPoints" />
              </dd>
            </div>
            <div>
              <dt>{{ t('pages.market.pricing.activityPrice') }}</dt><dd class="font-semibold text-[var(--md-sys-color-primary)]">
                <ProductPrice :amount="pricing.amount" :points="pricing.points" />
              </dd>
            </div>
          </dl>
        </section>
        <section v-if="activeDiscount" class="product-offer-rule" data-testid="product-discount-rule">
          <h3>{{ discountName }}</h3>
          <div class="product-offer-rule__body">
            <p class="text-sm font-semibold text-[var(--md-sys-color-primary)]">
              {{ productDiscountLabel(activeDiscount, t) }}
            </p>
            <p class="mt-1 text-sm">
              {{ t('pages.market.pricing.appliedRule') }}
            </p>
            <p class="mt-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ validity }}
            </p>
          </div>
        </section>
        <section v-if="spendDiscount" class="product-offer-rule" data-testid="shop-discount-rules">
          <h3>{{ t('pages.market.pricing.shopDiscount') }}</h3>
          <div class="product-offer-rule__body">
            <ul class="flex flex-wrap gap-x-3 gap-y-1 text-sm font-semibold text-[var(--md-sys-color-primary)]">
              <li v-for="tier in spendDiscount.tiers" :key="tier.threshold">
                {{ spendDiscountTiersLabel({ ...spendDiscount, tiers: [tier] }, t) }}
              </li>
            </ul>
            <p class="mt-1 text-sm">
              {{ t('pages.market.pricing.shopDiscountRule') }}
            </p>
            <p class="mt-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ spendDiscount.endsAt ? t('pages.market.productDiscount.endsAt', { time: formatOrderTime(spendDiscount.endsAt, locale) }) : t('pages.market.productDiscount.ongoing') }}
            </p>
          </div>
        </section>
        <p v-if="expired" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('pages.market.productDiscount.ended') }}
        </p>
        <p class="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('pages.market.pricing.checkoutNote') }}
        </p>
      </div>
    </ModalDialog>
  </div>
</template>

<style scoped>
.product-pricing-panel { min-width: 0; }
.product-promotion-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem 1rem; padding: .75rem var(--product-panel-inset, 1.25rem); border-radius: var(--md-sys-shape-medium) var(--md-sys-shape-medium) 0 0; background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary); }
.product-promotion-heading__name { display: inline-flex; min-width: 0; max-width: 100%; align-items: center; gap: .5rem; font-size: 1rem; font-weight: 600; overflow-wrap: anywhere; }
.product-promotion-heading__duration { font-size: .75rem; opacity: .9; font-variant-numeric: tabular-nums; }
.product-pricing-content { display: grid; gap: 1rem; padding: var(--product-panel-inset, 1.25rem) var(--product-panel-inset, 1.25rem) 0; }
.product-pricing { min-width: 0; }
.product-pricing__label { display: inline-flex; flex: none; align-self: center; padding: .125rem .375rem; border-radius: var(--md-sys-shape-extra-small); background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary); font-size: .75rem; font-weight: 600; line-height: 1.5; letter-spacing: normal; }
.product-pricing__offer { display: flex; width: 100%; align-items: center; gap: .5rem; margin-top: .5rem; padding: .375rem 0; text-align: left; font-size: .875rem; line-height: 1.25rem; color: var(--md-sys-color-primary); overflow-wrap: anywhere; }
.product-pricing__row-label { flex: 0 0 3rem; color: var(--md-sys-color-on-surface-variant); font-size: .875rem; line-height: 1.25rem; }
.product-pricing__shipping { display: flex; align-items: flex-start; gap: .5rem; }
.product-pricing__offer:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 3px; border-radius: var(--md-sys-shape-extra-small); }
.product-pricing__offer:hover { opacity: .85; }
.product-offer-summary { padding: 1rem; border: 1px solid var(--md-sys-color-outline-variant); border-radius: var(--md-sys-shape-medium); background: var(--md-sys-color-surface); text-align: center; }
.product-discount-breakdown { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .5rem; margin: 1rem -1rem -1rem; padding: 1rem .75rem; border-radius: 0 0 var(--md-sys-shape-medium) var(--md-sys-shape-medium); background: var(--md-sys-color-surface-container-low); }
.product-discount-breakdown > div { display: flex; min-width: 0; flex-direction: column-reverse; align-items: center; gap: .375rem; font-size: .875rem; }
.product-discount-breakdown dt { font-size: .75rem; color: var(--md-sys-color-on-surface-variant); overflow-wrap: anywhere; }
.product-discount-breakdown dd { min-width: 0; max-width: 100%; }
.product-offer-rule { display: grid; grid-template-columns: 5rem minmax(0, 1fr); overflow: hidden; border: 1px solid var(--md-sys-color-outline-variant); border-radius: var(--md-sys-shape-medium); background: var(--md-sys-color-surface); }
.product-offer-rule h3 { display: flex; align-items: center; padding: 1rem .75rem; background: var(--md-sys-color-surface-container-low); color: var(--md-sys-color-primary); font-size: .875rem; font-weight: 500; overflow-wrap: anywhere; }
.product-offer-rule__body { min-width: 0; padding: 1rem; overflow-wrap: anywhere; }
</style>
