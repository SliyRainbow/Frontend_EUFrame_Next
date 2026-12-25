<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import UIcon from '../ui/UIcon.vue'
import ProductPrice from './ProductPrice.vue'
import { hasPrice, type StorefrontProduct } from '../../features/commerce/model/storefront'
import { productDiscountLabel } from '../../features/commerce/presentation/promotion'
import { safeImageUrl } from '../../utils/safeUrl'
import { vImageFailure } from '../../utils/imageFailure'

const props = defineProps<{ product: StorefrontProduct }>()
const { t } = useI18n()
const coverUrl = computed(() => safeImageUrl(props.product.coverUrl))
const failedCover = ref('')
watch(coverUrl, () => { failedCover.value = '' })
const priced = computed(() => hasPrice(props.product))
const originalAmount = computed(() => props.product.minPriceAmount !== null ? props.product.originalAmount : null)
const originalPoints = computed(() => props.product.minPricePoints !== null ? props.product.originalPoints : null)
const discountLabel = computed(() => props.product.productDiscount ? productDiscountLabel(props.product.productDiscount, t) : '')
</script>

<template>
  <NuxtLink :to="`/market/${encodeURIComponent(product.id)}`" class="storefront-promotion" :class="{ 'storefront-promotion--sold-out': product.soldOut }" data-testid="storefront-promotion-product">
    <div class="storefront-promotion__image">
      <img v-if="coverUrl && failedCover !== coverUrl" :key="coverUrl" v-image-failure="source => { failedCover = source }" :src="coverUrl" alt="" width="320" height="320" loading="lazy" decoding="async">
      <UIcon v-else-if="!product.soldOut" name="i-lucide-package" class="size-8" aria-hidden="true" />
      <div v-if="product.soldOut" data-testid="storefront-promotion-sold-out" class="product-sold-out product-sold-out--compact">
        <span class="product-sold-out__badge">
          <UIcon name="i-lucide-package-x" class="product-sold-out__icon" aria-hidden="true" />
          <span class="product-sold-out__label">{{ t('pages.market.card.soldOut') }}</span>
        </span>
      </div>
      <span v-else-if="discountLabel" class="storefront-promotion__badge" data-testid="storefront-promotion-discount">{{ discountLabel }}</span>
    </div>
    <div class="storefront-promotion__body">
      <p class="storefront-promotion__title" :title="product.title">{{ product.title }}</p>
      <div v-if="priced" class="storefront-promotion__pricing">
        <span class="storefront-promotion__price-label">{{ t('pages.market.pricing.activityPrice') }}</span>
        <div class="storefront-promotion__price" data-testid="storefront-promotion-price">
          <ProductPrice :amount="product.minPriceAmount" :points="product.minPricePoints" />
          <span v-if="product.skuCount > 1" class="storefront-promotion__from">{{ t('pages.market.card.from') }}</span>
        </div>
        <span v-if="originalAmount !== null || originalPoints !== null" class="storefront-promotion__original" data-testid="storefront-promotion-original">
          <span class="sr-only">{{ t('pages.market.home.originalPrice') }}</span>
          <del><ProductPrice :amount="originalAmount" :points="originalPoints" /></del>
        </span>
      </div>
      <span v-else class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.market.card.noPrice') }}</span>
    </div>
  </NuxtLink>
</template>

<style scoped>
.storefront-promotion { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: stretch; gap: .75rem; min-width: 0; color: var(--md-sys-color-on-surface); }
.storefront-promotion__image { position: relative; display: grid; align-self: center; place-items: center; width: 100%; aspect-ratio: 1; overflow: hidden; border-radius: var(--md-sys-shape-small); background: var(--md-sys-color-surface-container); color: var(--md-sys-color-on-surface-variant); }
.storefront-promotion__image img { display: block; width: 100%; height: 100%; object-fit: cover; transition: filter var(--ui-duration-standard); }
.storefront-promotion--sold-out .storefront-promotion__image img { filter: saturate(.45) brightness(.95); }
.storefront-promotion__badge { position: absolute; left: .375rem; bottom: .375rem; max-width: calc(100% - .75rem); padding: .125rem .5rem; border-radius: var(--md-sys-shape-extra-small); background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary); font-size: .75rem; line-height: 1.5; font-weight: 600; }
.storefront-promotion__body { display: flex; min-width: 0; flex-direction: column; justify-content: space-between; gap: .75rem; padding-block: .125rem; }
.storefront-promotion__title { display: -webkit-box; overflow: hidden; -webkit-line-clamp: 2; -webkit-box-orient: vertical; font-size: .875rem; line-height: 1.3125rem; min-height: 2.625rem; overflow-wrap: anywhere; }
.storefront-promotion--sold-out .storefront-promotion__title { color: var(--md-sys-color-on-surface-variant); }
.storefront-promotion__pricing { display: grid; gap: .125rem; }
.storefront-promotion__price-label { font-size: .75rem; line-height: 1.25rem; color: var(--md-sys-color-on-surface-variant); }
.storefront-promotion__price { display: flex; flex-wrap: wrap; align-items: baseline; gap: .125rem .25rem; color: var(--md-sys-color-primary); font-size: 1.25rem; line-height: 1.75rem; font-weight: 700; }
.storefront-promotion--sold-out .storefront-promotion__price { color: var(--md-sys-color-on-surface-variant); }
.storefront-promotion__from { font-size: .75rem; line-height: 1.25rem; font-weight: 400; }
.storefront-promotion__original { color: var(--md-sys-color-on-surface-variant); font-size: .75rem; line-height: 1.25rem; }
.storefront-promotion__original :deep([data-price-amount]) { text-decoration: line-through; }
.storefront-promotion:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 3px; border-radius: var(--md-sys-shape-small); }
.storefront-promotion:hover .storefront-promotion__title { color: var(--md-sys-color-primary); }
@media (prefers-reduced-motion: reduce) { .storefront-promotion__image img { transition: none; } }
@container storefront (max-width: 40rem) {
  .storefront-promotion { display: flex; flex-direction: column; gap: .5rem; }
  .storefront-promotion__image { flex-shrink: 0; }
  .storefront-promotion__body { flex: 1; justify-content: flex-start; gap: .375rem; }
  .storefront-promotion__title { font-size: .75rem; line-height: 1.125rem; min-height: 2.25rem; }
  .storefront-promotion__price { font-size: 1.125rem; line-height: 1.5rem; }
  .storefront-promotion__price-label { display: none; }
}
</style>
