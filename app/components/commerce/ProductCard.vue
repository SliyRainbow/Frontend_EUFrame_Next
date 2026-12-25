<script setup lang="ts">
/** 商品卡按图片、标题、售价和店铺组织信息；活动价直接使用服务端报价。 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import MerchantAvatar from './MerchantAvatar.vue'
import ProductPrice from './ProductPrice.vue'
import UIcon from '../ui/UIcon.vue'
import { safeImageUrl } from '../../utils/safeUrl'
import { hasPrice, type StorefrontProduct } from '../../features/commerce/model/storefront'
import { productDiscountLabel } from '../../features/commerce/presentation/promotion'

const props = defineProps<{ data: StorefrontProduct }>()
const { t } = useI18n()
const coverFailed = ref(false)
const cover = ref<HTMLImageElement | null>(null)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })
onMounted(() => { if (cover.value?.complete && !cover.value.naturalWidth) coverFailed.value = true })
const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
const hasCover = computed(() => Boolean(coverUrl.value && !coverFailed.value))
const priced = computed(() => hasPrice(props.data))
const originalAmount = computed(() => props.data.minPriceAmount !== null ? props.data.originalAmount : null)
const originalPoints = computed(() => props.data.minPricePoints !== null ? props.data.originalPoints : null)
const discountLabel = computed(() => props.data.productDiscount ? productDiscountLabel(props.data.productDiscount, t) : null)
</script>

<template>
  <NuxtLink :to="`/market/${encodeURIComponent(data.id)}`" :aria-label="data.title" data-testid="product-card" class="product-card" :class="{ 'product-card--sold-out': data.soldOut }">
    <div data-testid="product-card-thumb" class="product-card__media">
      <img v-if="hasCover" ref="cover" data-testid="product-card-cover" :src="coverUrl" :alt="data.title" loading="lazy" decoding="async" @error="coverFailed = true">
      <div v-else data-testid="product-card-cover-placeholder" class="product-card__placeholder" role="img" :aria-label="data.title"><UIcon v-if="!data.soldOut" name="i-lucide-package" class="size-8" aria-hidden="true" /></div>
      <div v-if="data.soldOut" data-testid="product-card-sold-out" class="product-sold-out">
        <span class="product-sold-out__badge">
          <UIcon name="i-lucide-package-x" class="product-sold-out__icon" aria-hidden="true" />
          <span class="product-sold-out__label">{{ t('pages.market.card.soldOut') }}</span>
        </span>
      </div>
      <div v-if="discountLabel && !data.soldOut" data-testid="product-card-product-discount" class="product-card__promotion">
        <span class="min-w-0 truncate">{{ data.productDiscount?.name || t('pages.market.pricing.productDiscount') }}</span>
        <span class="shrink-0 font-semibold">{{ discountLabel }}</span>
      </div>
    </div>
    <div class="product-card__body">
      <h3 data-testid="product-card-title" class="product-card__title">{{ data.title }}</h3>
      <p class="product-card__subtitle" :title="data.subtitle || undefined">{{ data.subtitle }}</p>
      <div data-testid="product-card-price" class="product-card__price">
        <template v-if="priced">
          <ProductPrice :amount="data.minPriceAmount" :points="data.minPricePoints" />
          <span v-if="data.skuCount > 1" data-testid="product-card-from" class="product-card__from">{{ t('pages.market.card.from') }}</span>
          <ProductPrice v-if="originalAmount != null || originalPoints != null" :amount="originalAmount" :points="originalPoints" data-testid="product-card-original-price" class="product-card__original" />
        </template>
        <span v-else class="text-sm font-normal text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.market.card.noPrice') }}</span>
      </div>
      <div data-testid="product-card-meta" class="product-card__meta">
        <span class="inline-flex min-w-0 items-center gap-1.5"><MerchantAvatar :src="data.merchantAvatarUrl" :name="data.merchantName" size="xs" /><span class="truncate">{{ data.merchantName || t('pages.market.card.unknownSeller') }}</span></span>
        <span v-if="data.skuCount > 1" data-testid="product-card-sku-count" class="shrink-0">{{ t('pages.market.card.skuCount', { count: data.skuCount }) }}</span>
      </div>
    </div>
  </NuxtLink>
</template>

<style scoped>
.product-card { display: flex; height: 100%; min-width: 0; flex-direction: column; padding: .375rem; border-radius: var(--md-sys-shape-medium); color: var(--md-sys-color-on-surface); transition: background-color var(--ui-duration-standard); }
.product-card:hover { background: var(--md-sys-color-surface-container-low); }
.product-card:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.product-card__media { position: relative; aspect-ratio: 1; width: 100%; overflow: hidden; border-radius: var(--md-sys-shape-small); background: var(--md-sys-color-surface-container); }
.product-card__media > img { width: 100%; height: 100%; object-fit: cover; transition: filter var(--ui-duration-standard); }
.product-card--sold-out .product-card__media > img { filter: saturate(.45) brightness(.95); }
.product-card__placeholder { display: grid; height: 100%; place-items: center; color: var(--md-sys-color-on-surface-variant); }
.product-card__promotion { position: absolute; inset: auto 0 0; display: flex; align-items: center; justify-content: space-between; gap: .5rem; min-height: 1.75rem; padding: .25rem .625rem; background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary); font-size: .75rem; }
.product-card__body { display: flex; flex: 1; min-width: 0; flex-direction: column; gap: .375rem; padding: .625rem .125rem .25rem; }
.product-card__title { display: -webkit-box; min-height: 2.625rem; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; font-size: .875rem; line-height: 1.3125rem; font-weight: 500; overflow-wrap: anywhere; }
.product-card--sold-out .product-card__title { color: var(--md-sys-color-on-surface-variant); }
.product-card:hover .product-card__title { color: var(--md-sys-color-primary); }
.product-card__subtitle { height: 1.125rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .75rem; line-height: 1.125rem; color: var(--md-sys-color-on-surface-variant); }
.product-card__price { display: flex; flex-wrap: wrap; align-items: baseline; gap: .125rem .375rem; min-height: 1.75rem; color: var(--md-sys-color-primary); font-size: 1.25rem; line-height: 1.75rem; font-weight: 700; }
.product-card--sold-out .product-card__price { color: var(--md-sys-color-on-surface-variant); }
.product-card__from { color: var(--md-sys-color-on-surface-variant); font-size: .75rem; font-weight: 400; }
.product-card__original { color: var(--md-sys-color-on-surface-variant); font-size: .75rem; font-weight: 400; text-decoration: line-through; }
.product-card__meta { display: flex; align-items: center; justify-content: space-between; gap: .5rem; min-height: 1.375rem; margin-top: auto; padding-top: .125rem; color: var(--md-sys-color-on-surface-variant); font-size: .75rem; line-height: 1.25rem; }
@container (max-width: 26rem) { .product-card__meta > [data-testid="product-card-sku-count"] { display: none; } }
@media (prefers-reduced-motion: reduce) { .product-card, .product-card__media > img { transition: none; } }
</style>
