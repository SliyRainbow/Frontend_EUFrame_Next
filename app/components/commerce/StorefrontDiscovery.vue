<script setup lang="ts">
/** 商城导购：近期上架、当前活动与类目预览，共用真实商品和价格投影。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import UIcon from '../ui/UIcon.vue'
import ProductPrice from './ProductPrice.vue'
import StorefrontPromotionCard from './StorefrontPromotionCard.vue'
import CarouselPagination from '../content/common/CarouselPagination.vue'
import { useCarouselAutoplay } from '../../composables/ui/useCarouselAutoplay'
import { useCarouselSwipe } from '../../composables/ui/useCarouselSwipe'
import { useReducedMotion } from '../../composables/ui/useReducedMotion'
import type { StorefrontDiscovery, StorefrontProduct } from '../../features/commerce/model/storefront'
import { safeImageUrl } from '../../utils/safeUrl'
import { storefrontCategoryIcon } from '../../features/commerce/presentation/storefrontCategory'

const { t } = useI18n()
const props = defineProps<{ data: StorefrontDiscovery | null }>()
const data = computed(() => props.data)
const failedImages = ref(new Set<string>())
const activeIndex = ref(0)
const hovered = ref(false)
const focused = ref(false)
const direction = ref<-1 | 1>(1)
const transitioned = ref(false)
const reducedMotion = useReducedMotion()
const featured = computed(() => data.value?.arrivals[activeIndex.value] ?? null)
const slides = computed(() => data.value?.arrivals.map(product => ({ id: product.id, label: product.title })) ?? [])
const hasContent = computed(() => Boolean(data.value && (data.value.arrivals.length || data.value.promotions.length || data.value.departments.length)))
const { interacting, handlers: swipeHandlers } = useCarouselSwipe({
  enabled: () => slides.value.length > 1,
  onSwipe: move
})
const { progress: autoplayProgress, reset: resetAutoplay, userPaused: autoplayPaused, togglePause: toggleAutoplayPause } = useCarouselAutoplay({
  intervalMs: 6000,
  enabled: () => slides.value.length > 1 && !reducedMotion.value,
  paused: () => interacting.value || hovered.value || focused.value,
  onAdvance: () => move(1)
})
watch(data, () => {
  failedImages.value.clear()
  activeIndex.value = 0
  transitioned.value = false
  resetAutoplay()
})
const campaignName = computed(() => {
  const names = new Set(data.value?.promotions.map(product => product.productDiscount?.name).filter(Boolean))
  return names.size === 1 ? [...names][0] : t('pages.market.home.promotions')
})
function imageUrl(product: StorefrontProduct) {
  return failedImages.value.has(product.id) ? '' : safeImageUrl(product.coverUrl)
}
function href(product: StorefrontProduct) { return `/market/${encodeURIComponent(product.id)}` }
function select(index: number) {
  const length = slides.value.length
  if (!length) return
  const next = ((index % length) + length) % length
  if (next !== activeIndex.value) {
    const distance = (next - activeIndex.value + length) % length
    direction.value = distance <= length / 2 ? 1 : -1
    transitioned.value = true
    activeIndex.value = next
  }
  resetAutoplay()
}
function move(step: -1 | 1) {
  const length = slides.value.length
  if (length <= 1) return
  direction.value = step
  transitioned.value = true
  activeIndex.value = (activeIndex.value + step + length) % length
  resetAutoplay()
}
function onFocusOut(event: FocusEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) focused.value = false
}
</script>

<template>
  <div v-if="data === null" data-testid="storefront-discovery-skeleton" class="storefront-discovery" aria-hidden="true">
    <div class="storefront-discovery__top">
      <div class="ef-shimmer storefront-discovery__loading-panel" /><div class="ef-shimmer storefront-discovery__loading-panel" />
    </div>
    <div class="storefront-departments">
      <div v-for="index in 4" :key="index" class="ef-shimmer storefront-department storefront-department--loading" />
    </div>
  </div>
  <section v-else-if="hasContent" data-testid="storefront-discovery" class="storefront-discovery" :aria-label="t('pages.market.home.discovery')">
    <div v-if="featured || data.promotions.length" class="storefront-discovery__top" :class="{ 'storefront-discovery__top--single': !featured || !data.promotions.length }">
      <section
        v-if="featured"
        v-bind="swipeHandlers"
        class="storefront-feature ui-carousel-swipe"
        data-testid="storefront-feature"
        :style="{ '--storefront-direction': direction }"
        :aria-label="t('pages.market.home.arrivals')"
        @pointerenter="hovered = $event.pointerType === 'mouse'"
        @pointerleave="hovered = false"
        @pointerdown.capture="focused = false; hovered = $event.pointerType === 'mouse' && hovered"
        @focusin="focused = ($event.target as HTMLElement).matches(':focus-visible')"
        @keydown.capture="focused = true"
        @focusout="onFocusOut"
        @keydown.left.prevent="move(-1)"
        @keydown.right.prevent="move(1)"
      >
        <div :key="featured.id" class="storefront-feature__copy" :class="{ 'storefront-feature__copy--animated': transitioned }">
          <span class="storefront-feature__eyebrow"><UIcon name="i-lucide-sparkles" class="size-4" aria-hidden="true" />{{ t('pages.market.home.arrivals') }}</span>
          <h2><NuxtLink :to="href(featured)" class="storefront-feature__name" data-testid="storefront-feature-link">{{ featured.title }}</NuxtLink></h2>
          <div class="storefront-feature__price">
            <ProductPrice :amount="featured.minPriceAmount" :points="featured.minPricePoints" /><span v-if="featured.skuCount > 1" class="text-xs font-normal">{{ t('pages.market.card.from') }}</span>
          </div>
          <NuxtLink :to="href(featured)" class="storefront-feature__visit">{{ t('pages.market.home.viewProduct') }}<UIcon name="i-lucide-arrow-right" class="size-4" aria-hidden="true" /></NuxtLink>
        </div>
        <NuxtLink :to="href(featured)" class="storefront-feature__image" :aria-label="featured.title">
          <span :key="featured.id" class="storefront-feature__media" :class="{ 'storefront-feature__media--animated': transitioned }">
            <img v-if="imageUrl(featured)" :src="imageUrl(featured)" :alt="featured.title" fetchpriority="high" decoding="async" @error="failedImages.add(featured.id)">
            <UIcon v-else name="i-lucide-package" class="size-12" aria-hidden="true" />
          </span>
        </NuxtLink>
        <div v-if="slides.length > 1" class="storefront-feature__controls">
          <CarouselPagination :items="slides" :active-index="activeIndex" :progress="autoplayProgress" :label="t('pages.market.home.arrivals')" item-test-id="storefront-feature-page" indexed-test-ids :autoplay-paused="autoplayPaused" :show-pause-toggle="!reducedMotion && slides.length > 1" @select="select" @toggle-pause="toggleAutoplayPause" />
          <div class="flex gap-1">
            <button type="button" data-testid="storefront-feature-previous" :aria-label="t('pages.market.home.previous')" @click="move(-1)">
              <UIcon name="i-lucide-chevron-left" class="size-4" aria-hidden="true" /><md-ripple />
            </button>
            <button type="button" data-testid="storefront-feature-next" :aria-label="t('pages.market.home.next')" @click="move(1)">
              <UIcon name="i-lucide-chevron-right" class="size-4" aria-hidden="true" /><md-ripple />
            </button>
          </div>
        </div>
      </section>

      <section v-if="data.promotions.length" data-testid="storefront-promotions" class="storefront-offers" :aria-label="t('pages.market.home.promotions')">
        <header class="storefront-discovery__heading">
          <h2><span class="storefront-offers__icon"><UIcon name="i-lucide-badge-percent" class="size-4" aria-hidden="true" /></span>{{ campaignName }}</h2><span v-if="campaignName !== t('pages.market.home.promotions')">{{ t('pages.market.home.promotions') }}</span>
        </header>
        <div class="storefront-offers__products" :style="{ '--offer-count': data.promotions.length }">
          <StorefrontPromotionCard v-for="product in data.promotions" :key="product.id" :product="product" />
        </div>
      </section>
    </div>

    <div v-if="data.departments.length" class="storefront-departments" :style="{ '--department-count': data.departments.length }">
      <section v-for="department in data.departments" :key="department.category.id" class="storefront-department" data-testid="storefront-department">
        <NuxtLink :to="{ path: '/market', query: { category: department.category.id } }" class="storefront-department__heading" data-testid="storefront-department-link">
          <UIcon :name="storefrontCategoryIcon(department.category.slug)" class="size-4 shrink-0" aria-hidden="true" /><h3>{{ department.category.displayName }}</h3><UIcon name="i-lucide-chevron-right" class="ml-auto size-4 shrink-0" aria-hidden="true" />
        </NuxtLink>
        <div class="storefront-department__products" :class="{ 'storefront-department__products--single': department.products.length === 1 }">
          <NuxtLink v-for="product in department.products" :key="product.id" :to="href(product)" :aria-label="product.title" class="storefront-preview" data-testid="storefront-department-product">
            <div class="storefront-preview__image"><img v-if="imageUrl(product)" :src="imageUrl(product)" :alt="product.title" loading="lazy" decoding="async" @error="failedImages.add(product.id)"><UIcon v-else name="i-lucide-package" class="size-6" aria-hidden="true" /></div>
            <p class="storefront-preview__title">{{ product.title }}</p>
            <div class="storefront-preview__price"><ProductPrice :amount="product.minPriceAmount" :points="product.minPricePoints" /><span v-if="product.skuCount > 1" class="text-xs font-normal">{{ t('pages.market.card.from') }}</span></div>
          </NuxtLink>
        </div>
      </section>
    </div>
  </section>
</template>

<style scoped>
.storefront-discovery { display: grid; gap: .75rem; }
.storefront-discovery__top { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); gap: .75rem; }
.storefront-discovery__top--single { grid-template-columns: 1fr; }
.storefront-feature { display: grid; grid-template-columns: minmax(0, .9fr) minmax(0, 1.1fr); grid-template-rows: 1fr auto; gap: .5rem .75rem; min-height: 14rem; overflow: hidden; border-radius: var(--md-sys-shape-large); background: var(--md-sys-color-primary-container); color: var(--md-sys-color-on-primary-container); }
.storefront-feature__copy { align-self: center; min-width: 0; padding: 1rem 0 0 1.25rem; }
.storefront-feature__copy--animated { animation: storefront-feature-copy-enter var(--ui-duration-enter) var(--md-motion-emphasized-decelerate); }
.storefront-feature__eyebrow { display: inline-flex; gap: .5rem; align-items: center; font-size: .75rem; font-weight: 500; }
.storefront-feature__name { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; margin-top: .625rem; font-size: 1.25rem; line-height: 1.4; font-weight: 700; }
.storefront-feature__price { display: flex; flex-wrap: wrap; align-items: baseline; gap: .25rem; margin-top: .5rem; font-size: 1.5rem; font-weight: 700; }
.storefront-feature__visit { display: inline-flex; align-items: center; gap: .5rem; margin-top: .625rem; font-size: .75rem; font-weight: 600; }
.storefront-feature__image { position: relative; display: grid; grid-column: 2; grid-row: 1 / -1; place-items: center; min-width: 0; min-height: 0; width: 100%; background: var(--md-sys-color-surface-container-lowest); color: var(--md-sys-color-primary); overflow: hidden; }
.storefront-feature__media { position: absolute; inset: 0; display: grid; place-items: center; width: 100%; height: 100%; }
.storefront-feature__media--animated { animation: storefront-feature-media-enter var(--ui-duration-enter) var(--md-motion-emphasized-decelerate); }
.storefront-feature__image img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.storefront-feature__controls { display: flex; grid-column: 1; justify-content: space-between; align-items: center; min-width: 0; padding: 0 0 .375rem 1rem; }
.storefront-feature__controls > :first-child { width: calc(var(--carousel-item-count, 3) * 1.75rem + 3.5rem); max-width: calc(100% - 4.5rem); margin: 0; }
.storefront-feature__controls button { position: relative; display: grid; width: 2rem; height: 2rem; overflow: hidden; place-items: center; border-radius: 50%; cursor: pointer; transition: background-color var(--ui-duration-fast) var(--md-motion-emphasized); }
.storefront-feature__controls button:hover { background: color-mix(in srgb, var(--md-sys-color-on-primary-container) 10%, transparent); }
.storefront-feature__controls :deep(.ui-carousel-pagination__toggle) { width: 2rem; height: 2rem; min-height: 2rem; background: transparent; color: inherit; }
.storefront-feature__controls :deep(.ui-carousel-pagination__toggle:hover:not(:disabled)) { background: color-mix(in srgb, var(--md-sys-color-on-primary-container) 10%, transparent); }
.storefront-offers {
  display: flex; flex-direction: column; min-width: 0; padding: 1rem; border-radius: var(--md-sys-shape-large);
  background: var(--md-sys-color-surface-container-low);
}
.storefront-discovery__heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; }
.storefront-discovery__heading h2 { display: flex; align-items: center; gap: .5rem; font-size: 1rem; font-weight: 600; color: var(--md-sys-color-on-surface); }
.storefront-offers__icon { display: grid; place-items: center; width: 1.75rem; height: 1.75rem; border-radius: var(--md-sys-shape-small); background: var(--md-sys-color-primary-container); color: var(--md-sys-color-on-primary-container); }
.storefront-discovery__heading > span { color: var(--md-sys-color-primary); font-size: .75rem; }
.storefront-offers__products { display: grid; flex: 1; grid-template-columns: repeat(var(--offer-count), minmax(0, 1fr)); gap: .75rem; align-items: stretch; margin-top: .75rem; }
.storefront-preview { display: flex; min-width: 0; flex-direction: column; align-items: center; gap: .375rem; text-align: center; }
.storefront-preview__image { display: grid; place-items: center; width: 100%; aspect-ratio: 1; overflow: hidden; border-radius: var(--md-sys-shape-small); background: var(--md-sys-color-surface-container); color: var(--md-sys-color-on-surface-variant); }
.storefront-preview__image img { width: 100%; height: 100%; object-fit: cover; }
.storefront-preview__title { display: -webkit-box; width: 100%; overflow: hidden; -webkit-line-clamp: 1; -webkit-box-orient: vertical; font-size: .75rem; line-height: 1.125rem; min-height: 1.125rem; overflow-wrap: anywhere; }
.storefront-preview__price { display: flex; max-width: 100%; flex-wrap: wrap; align-items: baseline; justify-content: center; gap: .125rem .25rem; color: var(--md-sys-color-primary); font-size: 1rem; font-weight: 700; }
.storefront-departments { display: grid; grid-template-columns: repeat(var(--department-count, 4), minmax(0, 1fr)); gap: .75rem; }
.storefront-department { min-width: 0; padding: .875rem; border-radius: var(--md-sys-shape-medium); background: var(--md-sys-color-surface-container-low); }
.storefront-department__heading { display: flex; align-items: center; gap: .5rem; color: var(--md-sys-color-on-surface); font-size: .875rem; font-weight: 600; }
.storefront-department__heading h3 { min-width: 0; overflow-wrap: anywhere; }
.storefront-department__products { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .625rem; margin-top: .625rem; }
.storefront-department .storefront-preview { display: grid; grid-template-columns: minmax(0, .85fr) minmax(0, 1fr); gap: .25rem .5rem; text-align: left; }
.storefront-department .storefront-preview__image { grid-row: 1 / 3; }
.storefront-department .storefront-preview__title { -webkit-line-clamp: 2; min-height: 1.125rem; }
.storefront-department .storefront-preview__price { justify-content: flex-start; font-size: .875rem; }
.storefront-department__products--single { grid-template-columns: 1fr; }
.storefront-department__products--single .storefront-preview { grid-template-columns: minmax(0, 5.5rem) minmax(0, 1fr); }
.storefront-discovery a:hover { text-decoration: none; filter: brightness(1.04); }
.storefront-discovery :is(a, button):focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 3px; border-radius: var(--md-sys-shape-small); }
.storefront-discovery__loading-panel { min-height: 14rem; border-radius: var(--md-sys-shape-large); }
.storefront-department--loading { min-height: 8rem; }
@container storefront (max-width: 56rem) {
  .storefront-discovery__top { grid-template-columns: 1fr; }
  .storefront-departments { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .storefront-offers__products { margin-top: .75rem; }
}
@container storefront (max-width: 40rem) {
  .storefront-discovery, .storefront-discovery__top, .storefront-departments { gap: .75rem; }
  .storefront-feature { grid-template-columns: 1.1fr 1fr; min-height: 10.5rem; gap: .25rem .625rem; border-radius: var(--md-sys-shape-medium); }
  .storefront-feature__copy { padding: .875rem 0 0 .875rem; }
  .storefront-feature__controls { grid-column: 1; padding-left: .625rem; }
  .storefront-feature__controls button { width: 1.75rem; }
  .storefront-feature__controls :deep(.ui-carousel-pagination__toggle) { width: 1.75rem; height: 1.75rem; min-height: 1.75rem; }
  .storefront-feature__name { -webkit-line-clamp: 2; font-size: .875rem; font-weight: 600; margin-top: .5rem; }
  .storefront-feature__price { margin-top: .375rem; font-size: 1.125rem; }
  .storefront-feature__visit { margin-top: .375rem; }
  .storefront-offers { padding: .75rem; border-radius: var(--md-sys-shape-medium); }
  .storefront-offers__products { gap: .5rem; }
  .storefront-preview__image { height: auto; aspect-ratio: 1; }
  .storefront-preview__title { -webkit-line-clamp: 2; min-height: 2.25rem; }
  .storefront-department { padding: .75rem; }
  .storefront-department__products { gap: .5rem; margin-top: .5rem; }
  .storefront-department .storefront-preview { display: flex; align-items: center; }
  .storefront-department .storefront-preview__image { max-width: 2.5rem; }
  .storefront-department :is(.storefront-preview__title, .storefront-preview__price) { display: none; }
  .storefront-discovery__loading-panel { min-height: 10.5rem; }
  .storefront-department--loading { min-height: 6rem; }
}
@keyframes storefront-feature-copy-enter {
  from { opacity: 0; transform: translate3d(calc(var(--storefront-direction, 1) * .75rem), 0, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}
@keyframes storefront-feature-media-enter {
  from { opacity: .28; transform: scale(1.035) translate3d(calc(var(--storefront-direction, 1) * .5rem), 0, 0); }
  to { opacity: 1; transform: scale(1) translate3d(0, 0, 0); }
}
@media (prefers-reduced-motion: reduce) {
  .storefront-feature__copy--animated,
  .storefront-feature__media--animated { animation: none; }
  .storefront-feature__controls button { transition: none; }
}
</style>
