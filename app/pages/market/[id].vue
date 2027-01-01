<script setup lang="ts">
/**
 * 商品详情及规格、数量选择，连接购物车和结算流程。
 *
 * 加载失败提供重试，切换商品或账号后丢弃旧响应；未登录的购买操作进入认证流程。
 */
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { useI18n, useRoute, useRuntimeConfig } from '#imports'
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import ProductEvaluationSection from '../../components/commerce/ProductEvaluationSection.vue'
import ProductImageGallery from '../../components/commerce/ProductImageGallery.vue'
import ProductPrice from '../../components/commerce/ProductPrice.vue'
import RichTextContent from '../../components/shared/RichTextContent.vue'
import ProductPricingPanel from '../../components/commerce/ProductPricingPanel.vue'
import StorefrontShopHeader from '../../components/commerce/StorefrontShopHeader.vue'
import QuantityStepper from '../../components/commerce/QuantityStepper.vue'
import type { CheckoutSource } from '../../composables/commerce/useCheckout'
import { useStorefrontProduct } from '../../composables/commerce/useStorefrontProduct'
import { useCartAddAnimation } from '../../composables/commerce/useCartAddAnimation'
import { useProductEvaluations } from '../../composables/commerce/useProductEvaluations'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useAuthDialog } from '../../composables/auth/useAuthDialog'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSharePoster } from '../../composables/ui/useSharePoster'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { useSeo } from '../../composables/ui/useSeo'
import { useReducedMotion } from '../../composables/ui/useReducedMotion'
import { useFooterActionsTarget } from '../../composables/ui/useFooterDock'
import { safeImageUrl } from '../../utils/safeUrl'
import { addCartItem } from '../../features/commerce/api/cart'
import {
  favoriteProduct,
  fetchFavoritedProductIds,
  unfavoriteProduct
} from '../../features/commerce/api/productFavorite'
import { ApiError } from '../../services/http'
import { richTextToPlainText } from '../../features/content/presentation/richTextSanitizer'
import { formatContentDate } from '../../features/content/presentation/detailPresentation'
import { priceOptionsLabel } from '../../features/commerce/presentation/order'
import { purchaseLimit, skuInStock, type ProductSku } from '../../features/commerce/model/storefront'

const CheckoutDialog = defineAsyncComponent(() => import('../../components/commerce/checkout/CheckoutDialog.vue'))

const { t } = useI18n()
const route = useRoute()
const detail = useStorefrontProduct()
const reducedMotion = useReducedMotion()
const footerActionsTarget = useFooterActionsTarget()
const purchaseElement = ref<HTMLElement | null>(null)
const purchaseFitsViewport = ref(false)
const evaluations = useProductEvaluations()
const { isAuthenticated, sessionKey } = useAuthSession()
const { openAuthDialog } = useAuthDialog()
const feedback = useFeedback()
const { openSharePoster } = useSharePoster()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined

/** 购买区完整容纳于滚动视口时才吸顶，避免长规格列表遮挡底部操作。 */
watch(purchaseElement, (element, _previous, onCleanup) => {
  purchaseFitsViewport.value = false
  const main = element?.closest('main')
  if (!element || !main || typeof ResizeObserver === 'undefined') return
  const measure = () => {
    const style = window.getComputedStyle(main)
    const availableHeight = main.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
    purchaseFitsViewport.value = element.offsetHeight <= availableHeight
  }
  const observer = new ResizeObserver(measure)
  observer.observe(element)
  observer.observe(main)
  measure()
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })

const productId = computed(() => String(route.params.id ?? ''))
const identity = computed(() => JSON.stringify([sessionKey.value, productId.value]))
const productGallery = ref<InstanceType<typeof ProductImageGallery> | null>(null)
const cartAnimation = useCartAddAnimation(identity, reducedMotion)
const writes = useRequestScope(identity)
const favoriteReads = useRequestScope(identity)
/** 有规格图片时，提供图片与文字两种选择方式。 */
const hasSkuImages = computed(() => Boolean(detail.product.value?.skus.some(sku => sku.imageUrl)))
const skuViewMode = ref<'grid' | 'list'>('grid')
const failedSkuImages = ref(new Set<string>())

function skuImageShown(sku: ProductSku): string | null {
  return failedSkuImages.value.has(sku.id) ? null : safeImageUrl(sku.imageUrl) || null
}

watch(productId, () => {
  failedSkuImages.value.clear()
  skuViewMode.value = 'grid'
})

function stockLabel(sku: ProductSku): string {
  if (sku.stockQuantity === null) return t('pages.market.detail.unlimitedStock')
  if (sku.stockQuantity === 0) return t('pages.market.card.soldOut')
  return t('pages.market.detail.stock', { count: sku.stockQuantity })
}

/** 数量遵循所选规格库存及单次购买上限；切换规格后重置为 1。 */
const quantity = ref(1)
const maxQuantity = computed(() => purchaseLimit(detail.selectedSku.value))
watch(() => detail.selectedSkuId.value, () => { quantity.value = 1 })

/** 售罄、停用或无可用规格时禁用购买操作。 */
const canPurchase = computed(() => {
  const sku = detail.selectedSku.value
  return Boolean(
    detail.product.value && !detail.product.value.soldOut && sku?.active && skuInStock(sku)
  )
})

/** 加购期间阻止重复提交。 */
const addingToCart = ref(false)

async function addToCart(event: MouseEvent) {
  const sku = detail.selectedSku.value
  if (!sku || !canPurchase.value || addingToCart.value) return
  // 未登录用户通过统一认证入口保留返回路径。
  if (!isAuthenticated.value) {
    void openAuthDialog('login')
    return
  }
  addingToCart.value = true
  const animationSource = cartAnimation.capture(productGallery.value?.getDisplayedImage() ?? null, event.currentTarget)
  const request = writes.begin()
  try {
    await addCartItem({ skuId: sku.id, quantity: quantity.value }, { apiBase, signal: request.signal })
    if (request.current()) {
      feedback.success(t('pages.market.detail.addedToCart'))
      cartAnimation.play(animationSource)
    }
  } catch {
    // API errors are presented by the global request hook.
  } finally {
    if (request.current()) addingToCart.value = false
    request.finish()
  }
}

/** 收藏状态独立于公开商品数据加载，避免用户状态污染公共缓存。 */
const favorited = ref(false)
const togglingFavorite = ref(false)

async function loadFavoriteState(id: string) {
  if (!isAuthenticated.value || !id) return
  const request = favoriteReads.begin(true)
  try {
    const ids = await fetchFavoritedProductIds([id], { apiBase, signal: request.signal })
    if (request.current()) favorited.value = ids.includes(id)
  } catch (error) {
    if (!request.current() && error instanceof ApiError) error.silent = true
    // 初始状态加载失败时保留未收藏状态；页面切换取消读取不显示失败提示。
    if (request.current()) favorited.value = false
  } finally { request.finish() }
}

async function toggleFavorite() {
  const product = detail.product.value
  if (!product || togglingFavorite.value) return
  if (!isAuthenticated.value) {
    void openAuthDialog('login')
    return
  }
  togglingFavorite.value = true
  favoriteReads.invalidate()
  const request = writes.begin()
  try {
    // 使用服务端确认的状态，避免跨标签页操作导致本地状态反转。
    const result = favorited.value
      ? await unfavoriteProduct(product.id, { apiBase, signal: request.signal })
      : await favoriteProduct(product.id, { apiBase, signal: request.signal })
    if (request.current()) favorited.value = result
  } catch {
    // Keep the last confirmed state; the same action can be retried.
  } finally {
    if (request.current()) togglingFavorite.value = false
    request.finish()
  }
}

function shareProduct() {
  const product = detail.product.value
  if (!product) return
  const sku = detail.selectedSku.value
  const amount = sku ? (sku.acceptsMoney ? sku.priceAmount : null) : product.minPriceAmount
  const points = sku ? (sku.acceptsPoints ? sku.pricePoints : null) : product.minPricePoints
  const selectedCover = (sku && skuImageShown(sku)) || product.coverUrl || product.imageUrls[0] || null

  openSharePoster({
    kind: 'PRODUCT',
    title: product.title,
    coverUrl: selectedCover,
    authorName: product.merchantName || t('pages.market.card.unknownSeller'),
    authorAvatarUrl: product.merchantAvatarUrl,
    metaBadge: sku?.displayName || null,
    priceLabel: priceOptionsLabel(amount, points, t) || null,
    summary: product.subtitle || richTextToPlainText(product.description),
    tags: product.attributes.slice(0, 3).map(attr => t('sharePoster.attributeTag', { name: attr.name, value: attr.value })),
    publishedAt: product.listedAt ? formatContentDate(product.listedAt) : null
  })
}

/** 结算使用当前商品、规格与数量的快照。 */
const checkoutSource = ref<CheckoutSource | null>(null)
const checkoutMounted = ref(false)
watch(checkoutSource, (source) => {
  if (source) checkoutMounted.value = true
})

function buyNow() {
  const sku = detail.selectedSku.value
  const product = detail.product.value
  if (!sku || !product || !canPurchase.value) return
  if (!isAuthenticated.value) {
    void openAuthDialog('login')
    return
  }
  checkoutSource.value = { kind: 'direct', product, skuId: sku.id, quantity: quantity.value }
}

/** 商品加载成功后再获取评价，避免无效商品引发重复失败请求。 */
watch(() => detail.product.value?.id, (id) => {
  void evaluations.load(id ?? '')
}, { immediate: true })

/** 存在有效评分时提供评价区入口。 */
const ratingSummary = computed(() => {
  const summary = evaluations.summary.value
  return summary && summary.total > 0 && summary.averageScore !== null ? summary : null
})

function scrollToEvaluations() {
  const section = document.getElementById('evaluations')
  section?.scrollIntoView({ behavior: reducedMotion.value ? 'auto' : 'smooth', block: 'start' })
  section?.focus({ preventScroll: true })
}

function loadProduct() {
  if (!productId.value) return
  void detail.fetchProduct(productId.value)
  void loadFavoriteState(productId.value)
}
watch(identity, () => {
  favorited.value = togglingFavorite.value = addingToCart.value = false
  checkoutSource.value = null
}, { flush: 'sync' })
watch(productId, loadProduct)
watch(sessionKey, () => { void loadFavoriteState(productId.value) })
onMounted(loadProduct)

useSeo({
  title: () => detail.product.value?.title ?? t('pages.market.title'),
  description: () => detail.product.value?.subtitle ?? t('seo.market.description')
})
</script>

<template>
  <div data-testid="market-detail-page" class="product-page mx-auto w-full max-w-[84rem]">
    <LoadErrorState v-if="detail.failed.value" :message="t('common.loadFailed')" :pending="detail.pending.value" retry-test-id="market-detail-retry" @retry="loadProduct" />
    <div v-else-if="!detail.product.value" data-testid="market-detail-skeleton" class="product-layout" aria-hidden="true">
      <div class="product-visual space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex min-w-0 grow basis-44 items-center gap-3">
            <div class="ef-shimmer size-10 rounded-full" /><div class="ef-shimmer h-4 w-32 rounded-full" />
          </div>
          <div class="ml-auto flex gap-2">
            <div class="ef-shimmer h-10 w-24 rounded-full" /><div class="ef-shimmer h-10 w-24 rounded-full" />
          </div>
        </div>
        <div class="product-gallery-skeleton">
          <div class="ef-shimmer aspect-square rounded-[var(--md-sys-shape-large)]" />
          <div class="flex gap-2">
            <div v-for="index in 3" :key="index" class="ef-shimmer size-14 shrink-0 rounded-[var(--md-sys-shape-small)]" />
          </div>
        </div>
      </div>
      <div class="product-purchase product-purchase--skeleton space-y-5">
        <div class="ef-shimmer h-7 w-4/5 rounded-full" />
        <div class="ef-shimmer h-8 w-28 rounded-full" />
        <div class="ef-shimmer h-4 w-40 rounded-full" />
        <div class="ef-shimmer h-28 rounded-[var(--md-sys-shape-medium)]" />
        <div class="ef-shimmer h-12 rounded-full" />
      </div>
    </div>

    <article v-else class="product-layout" data-testid="market-detail-overview">
      <div class="product-visual min-w-0 space-y-5">
        <StorefrontShopHeader data-testid="market-detail-seller" :merchant-id="detail.product.value.merchantId" :name="detail.product.value.merchantName" :avatar-url="detail.product.value.merchantAvatarUrl" :product-id="detail.product.value.id" />
        <ProductImageGallery
          ref="productGallery"
          :product-id="detail.product.value.id"
          :title="detail.product.value.title"
          :cover-url="detail.product.value.coverUrl"
          :video-url="detail.product.value.videoUrl"
          :image-urls="detail.product.value.imageUrls"
          :sku-id="detail.selectedSkuId.value"
          :sku-image-url="detail.selectedSku.value ? skuImageShown(detail.selectedSku.value) : null"
        />
      </div>

      <div
        id="product-purchase"
        ref="purchaseElement"
        tabindex="-1"
        data-testid="market-detail-purchase"
        class="product-purchase min-w-0 scroll-mt-4"
        :class="{ 'product-purchase--sticky': purchaseFitsViewport }"
      >
        <ProductPricingPanel :product-id="detail.product.value.id" :merchant-id="detail.product.value.merchantId" :sku="detail.selectedSku.value" :quantity="quantity" :discount="detail.product.value.productDiscount" @refresh="detail.fetchProduct(productId)">
          <template #header>
            <header class="space-y-2">
              <span v-if="detail.product.value.soldOut" data-testid="market-detail-sold-out" class="inline-block rounded-full bg-[var(--md-sys-color-error-container)] px-3 py-1 text-xs font-medium text-[var(--md-sys-color-on-error-container)]">{{ t('pages.market.card.soldOut') }}</span>
              <div class="flex items-start justify-between gap-2.5">
                <h1 data-testid="market-detail-title" class="min-w-0 flex-1 break-words text-2xl font-bold leading-snug text-[var(--md-sys-color-on-surface)]">
                  {{ detail.product.value.title }}
                </h1>
                <button
                  type="button"
                  data-testid="market-detail-share"
                  :aria-label="t('sharePoster.trigger')"
                  :title="t('sharePoster.trigger')"
                  class="mt-0.5 inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[var(--md-sys-color-surface-container)] px-3 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-secondary-container)] hover:text-[var(--md-sys-color-on-secondary-container)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)]"
                  @click="shareProduct"
                >
                  <UIcon name="i-lucide-share-2" class="size-3.5 shrink-0" aria-hidden="true" />
                  <span class="whitespace-nowrap">{{ t('sharePoster.trigger') }}</span>
                </button>
              </div>
              <p v-if="detail.product.value.subtitle" class="break-words text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
                {{ detail.product.value.subtitle }}
              </p>
            </header>
          </template>
          <template #rating>
            <button v-if="ratingSummary" type="button" data-testid="market-detail-rating" class="inline-flex items-center gap-1.5 py-1 text-sm leading-none text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)]" @click="scrollToEvaluations">
              <UIcon name="i-mdi-star" class="size-4 shrink-0 -translate-y-[0.5px] text-[var(--md-custom-color-rating)]" aria-hidden="true" />
              <span class="inline-flex items-baseline gap-1.5 leading-none">
                <span class="font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">{{ ratingSummary.averageScore?.toFixed(1) }}</span>
                <span class="tabular-nums">{{ t('pages.market.evaluations.summaryLink', { count: ratingSummary.total }) }}</span>
              </span>
            </button>
          </template>
        </ProductPricingPanel>

        <div class="product-purchase__options space-y-5">
          <section v-if="detail.product.value.attributes.length" data-testid="market-detail-attributes" class="space-y-2 pt-2" aria-labelledby="product-attributes-title">
            <h2 id="product-attributes-title" class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
              {{ t('pages.market.detail.attributes') }}
            </h2>
            <dl class="flex flex-wrap gap-x-8 gap-y-2">
              <div v-for="attribute in detail.product.value.attributes" :key="attribute.name" class="flex min-w-0 max-w-full items-baseline gap-2 text-sm">
                <dt class="max-w-24 shrink-0 break-words text-[var(--md-sys-color-on-surface-variant)]">
                  {{ attribute.name }}
                </dt>
                <dd class="min-w-0 break-words font-medium text-[var(--md-sys-color-on-surface)]">
                  {{ attribute.value }}
                </dd>
              </div>
            </dl>
          </section>
          <section class="space-y-3 border-t border-[var(--md-sys-color-outline-variant)] pt-5" aria-labelledby="product-skus">
            <div class="flex items-center justify-between gap-2">
              <h2 id="product-skus" class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                {{ t('pages.market.detail.skus') }}
              </h2>
              <div v-if="hasSkuImages" data-testid="market-detail-sku-view-toggle" role="group" :aria-label="t('pages.market.detail.skuView')" class="inline-flex shrink-0 items-center rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-0.5 text-xs">
                <button v-for="mode in (['grid', 'list'] as const)" :key="mode" type="button" :data-testid="`market-detail-sku-view-${mode}`" :aria-pressed="skuViewMode === mode" :class="['rounded-full px-3 py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)]', skuViewMode === mode ? 'bg-[var(--md-sys-color-secondary-container)] font-medium text-[var(--md-sys-color-on-secondary-container)]' : 'text-[var(--md-sys-color-on-surface-variant)]']" @click="skuViewMode = mode">
                  {{ t(mode === 'grid' ? 'pages.market.detail.viewGrid' : 'pages.market.detail.viewList') }}
                </button>
              </div>
            </div>
            <div :data-testid="hasSkuImages && skuViewMode === 'grid' ? 'market-detail-sku-grid' : 'market-detail-skus'" role="group" aria-labelledby="product-skus" class="flex flex-wrap gap-2" :class="{ 'product-skus--images': hasSkuImages && skuViewMode === 'grid' }">
              <button
                v-for="sku in detail.product.value.skus"
                :key="sku.id"
                type="button"
                :data-testid="`market-detail-sku-${sku.id}`"
                :disabled="!skuInStock(sku) || !sku.active"
                :aria-pressed="detail.selectedSkuId.value === sku.id"
                :class="[
                  'product-sku',
                  {
                    'product-sku--selected': detail.selectedSkuId.value === sku.id && skuInStock(sku) && sku.active,
                    'product-sku--sold-out': !skuInStock(sku) || !sku.active,
                    'product-sku--image': hasSkuImages && skuViewMode === 'grid'
                  }
                ]"
                @click="detail.selectSku(sku.id)"
              >
                <span v-if="hasSkuImages && skuViewMode === 'grid'" class="product-sku__image relative">
                  <img v-if="skuImageShown(sku)" :src="skuImageShown(sku)!" alt="" class="size-full object-contain" loading="lazy" @error="failedSkuImages.add(sku.id)">
                  <UIcon v-else name="i-lucide-package" class="size-6 text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />
                  <span
                    v-if="!skuInStock(sku)"
                    class="pointer-events-none absolute inset-x-1.5 bottom-1.5 mx-auto w-fit max-w-full truncate rounded-full bg-black/68 px-2 py-0.5 text-[11px] leading-tight font-medium text-white backdrop-blur-xs"
                  >
                    {{ t('pages.market.card.soldOut') }}
                  </span>
                </span>

                <span v-if="hasSkuImages && skuViewMode === 'grid'" class="min-w-0 space-y-0.5">
                  <span class="block break-words text-sm font-medium">{{ sku.displayName }}</span>
                  <ProductPrice v-if="detail.product.value.skus.length > 1" :amount="sku.acceptsMoney ? sku.priceAmount : null" :points="sku.acceptsPoints ? sku.pricePoints : null" class="text-xs text-[var(--md-sys-color-on-surface-variant)]" />
                </span>
                <span v-else class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <span class="break-words text-sm font-medium">{{ sku.displayName }}</span>
                  <ProductPrice v-if="detail.product.value.skus.length > 1" :amount="sku.acceptsMoney ? sku.priceAmount : null" :points="sku.acceptsPoints ? sku.pricePoints : null" class="text-xs text-[var(--md-sys-color-on-surface-variant)]" />
                  <span
                    v-if="!skuInStock(sku)"
                    class="inline-flex shrink-0 items-center rounded-full bg-[var(--md-sys-color-surface-container-highest)] px-2 py-0.5 text-[11px] leading-none font-medium text-[var(--md-sys-color-on-surface-variant)]"
                  >
                    {{ t('pages.market.card.soldOut') }}
                  </span>
                </span>

                <UIcon
                  v-if="detail.selectedSkuId.value === sku.id && skuInStock(sku) && sku.active"
                  data-testid="market-detail-sku-check"
                  name="i-lucide-check"
                  class="product-sku__check size-4 shrink-0 text-[var(--md-sys-color-primary)]"
                  aria-hidden="true"
                />
              </button>
            </div>
            <div class="flex flex-wrap items-center gap-3 pt-1">
              <h3 class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
                {{ t('pages.market.detail.quantity') }}
              </h3>
              <QuantityStepper v-model="quantity" :max="maxQuantity" size="md" test-id="market-detail-quantity" />
              <p v-if="detail.selectedSku.value" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ stockLabel(detail.selectedSku.value) }}
              </p>
            </div>
          </section>

          <Teleport :to="footerActionsTarget || 'body'" :disabled="!footerActionsTarget">
            <div data-testid="market-detail-actions" class="product-actions" :class="{ 'product-actions--docked': footerActionsTarget }">
              <md-filled-tonal-button data-testid="market-detail-add-cart" :disabled="!canPurchase || addingToCart || undefined" @click="addToCart">
                {{ t('pages.market.detail.addToCart') }}
              </md-filled-tonal-button>
              <md-filled-button data-testid="market-detail-buy" :disabled="!canPurchase || undefined" @click="buyNow">
                {{ t('pages.market.detail.buyNow') }}
              </md-filled-button>
              <md-text-button data-testid="market-detail-favorite" :disabled="togglingFavorite || undefined" @click="toggleFavorite">
                <UIcon slot="icon" :name="favorited ? 'i-lucide-heart-off' : 'i-lucide-heart'" class="size-4" />
                {{ favorited ? t('pages.market.detail.unfavorite') : t('pages.market.detail.favorite') }}
              </md-text-button>
            </div>
          </Teleport>
        </div>
      </div>

      <div data-testid="market-detail-information" class="product-details min-w-0">
        <ProductEvaluationSection :evaluations="evaluations" tabindex="-1" class="product-section" />
        <section v-if="detail.product.value.description" id="product-description" tabindex="-1" data-testid="market-detail-description" class="product-section">
          <h2 class="mb-4 text-lg font-bold text-[var(--md-sys-color-on-surface)]">
            {{ t('pages.market.detail.description') }}
          </h2>
          <RichTextContent :html="detail.product.value.description" class="text-sm text-[var(--md-sys-color-on-surface)]" />
        </section>
      </div>
    </article>

    <CheckoutDialog v-if="checkoutMounted" :source="checkoutSource" @close="checkoutSource = null" />
  </div>
</template>

<style scoped>
.product-page {
  --product-image-max-height: clamp(20rem, 65dvh, 48rem);
  container-name: product;
  container-type: inline-size;
}
.product-layout { display: grid; grid-template-areas: 'visual' 'purchase' 'details'; gap: 2rem; align-items: start; }
.product-visual { grid-area: visual; }
.product-purchase { --product-panel-inset: 1.25rem; grid-area: purchase; border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 55%, transparent); border-radius: var(--md-sys-shape-medium); background: var(--md-sys-color-surface-container-lowest, var(--md-sys-color-surface)); }
.product-purchase__options, .product-purchase--skeleton { padding: var(--product-panel-inset); }
.product-details { grid-area: details; }
.product-gallery-skeleton { display: grid; gap: .75rem; }
.product-gallery-skeleton > :first-child { width: 100%; max-height: var(--product-image-max-height); }
.product-sku {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: .5rem;
  max-width: 100%;
  min-height: 2.5rem;
  padding: .5rem .875rem;
  border: 1px solid transparent;
  border-radius: var(--md-sys-shape-small);
  background: var(--md-sys-color-surface-container-low);
  color: var(--md-sys-color-on-surface);
  text-align: left;
  overflow-wrap: anywhere;
}
.product-sku:hover:not(:disabled), .product-sku--selected { border-color: var(--md-sys-color-primary); }
.product-sku--selected { background: color-mix(in srgb, var(--md-sys-color-primary-container) 40%, var(--md-sys-color-surface)); }
.product-sku--sold-out { border-style: dashed; border-color: var(--md-sys-color-outline-variant); background: transparent; color: var(--md-sys-color-on-surface-variant); }
.product-sku:disabled { opacity: .65; cursor: not-allowed; }
.product-sku:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.product-skus--images { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 7.5rem), 1fr)); }
.product-sku--image { flex-direction: column; align-items: stretch; padding: .5rem; text-align: center; }
.product-sku__image { display: grid; place-items: center; aspect-ratio: 1; overflow: hidden; border-radius: var(--md-sys-shape-small); background: var(--md-sys-color-surface-container-low); }
.product-sku--image .product-sku__check { position: absolute; top: .25rem; right: .25rem; padding: .125rem; box-sizing: content-box; border-radius: 50%; background: var(--md-sys-color-surface); }
.product-actions {
  display: grid;
  max-width: 44rem;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
  gap: .75rem;
  --md-filled-button-leading-space: 12px;
  --md-filled-button-trailing-space: 12px;
  --md-filled-tonal-button-leading-space: 12px;
  --md-filled-tonal-button-trailing-space: 12px;
}
.product-actions > * { min-width: 0; --md-filled-button-container-height: 48px; --md-filled-tonal-button-container-height: 48px; }
.product-actions--docked {
  max-width: none;
  grid-template-columns: auto minmax(0, 1fr) minmax(0, 1fr);
  gap: .5rem;
  padding: .75rem;
  background: var(--md-sys-color-surface);
  --md-filled-button-leading-space: 8px;
  --md-filled-button-trailing-space: 8px;
  --md-filled-tonal-button-leading-space: 8px;
  --md-filled-tonal-button-trailing-space: 8px;
  --md-text-button-with-leading-icon-leading-space: 8px;
  --md-text-button-with-leading-icon-trailing-space: 8px;
}
.product-actions--docked > :last-child { grid-column: 1; grid-row: 1; }
.product-section { padding: 1.5rem 0; scroll-margin-top: 1.5rem; }
.product-section + .product-section { border-top: 1px solid var(--md-sys-color-outline-variant); }
@container product (max-width: 41.999rem) {
  .product-purchase { --product-panel-inset: 1rem; }
}
@container product (min-width: 42rem) {
  .product-layout { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); grid-template-areas: 'visual purchase' 'details purchase'; grid-template-rows: auto 1fr; }
  .product-purchase--sticky { position: sticky; top: 0; }
  .product-gallery-skeleton { grid-template-columns: 4.5rem minmax(0, 1fr); }
  .product-gallery-skeleton > :first-child { grid-area: 1 / 2; }
  .product-gallery-skeleton > :last-child { grid-area: 1 / 1; flex-direction: column; }
}
@container product (min-width: 42rem) and (max-width: 52rem) {
  .product-actions:not(.product-actions--docked) { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .product-actions:not(.product-actions--docked) > :last-child { grid-column: 1 / -1; justify-self: end; }
}
@container product (min-width: 56rem) {
  .product-layout { column-gap: 3rem; }
}
</style>
