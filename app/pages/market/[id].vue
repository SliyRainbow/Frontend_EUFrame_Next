<script setup lang="ts">
/**
 * 商品详情：买家（含游客）查看单件商品并选规格。
 *
 * 布局对齐淘宝/京东的商品页骨架：左侧固定宽的方形主图，右侧信息列自上而下是
 * 标题 → 价格（大号主色文字 = 应付合计，随规格/数量拨动过渡）→ 卖家 →
 * 规格（任一规格有图时是图片网格选择器，否则是纯文本 chip）→ 数量步进器 → 购买操作，
 * 下方通栏依次是商品参数、买家评价、商品详情。选中带图的规格时主图联动切换成规格图。
 * 信息列不再被挤成窄条——22rem 的侧栏放不下购买面板。
 *
 * 加载失败提供就地重试；商品和账号切换后不接收旧请求的结果。
 *
 * 购买操作是真实链路：加入购物车调购物车接口（同规格后端自动合并数量），
 * 立即购买在本页弹出确认订单（CheckoutDialog，可在弹窗里换规格、改数量）。
 * 未登录时点这两个按钮跳登录页（带 redirect）。
 * 数量选择是真实的前端状态（下单时要用），不是摆设。
 */
import { computed, onMounted, onScopeDispose, reactive, ref, watch } from 'vue'
import { gsap } from 'gsap'
import { useI18n, useRoute, useRuntimeConfig } from '#imports'
import ProductEvaluationSection from '../../components/commerce/ProductEvaluationSection.vue'
import CheckoutDialog from '../../components/commerce/checkout/CheckoutDialog.vue'
import FlashSaleCountdown from '../../components/commerce/FlashSaleCountdown.vue'
import MerchantAvatar from '../../components/commerce/MerchantAvatar.vue'
import ShopOffersPanel from '../../components/commerce/ShopOffersPanel.vue'
import QuantityStepper from '../../components/commerce/QuantityStepper.vue'
import type { CheckoutSource } from '../../composables/commerce/useCheckout'
import { useStorefrontProduct } from '../../composables/commerce/useStorefrontProduct'
import { useProductEvaluations } from '../../composables/commerce/useProductEvaluations'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useAuthNavigation } from '../../composables/auth/useAuthNavigation'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { useSeo } from '../../composables/ui/useSeo'
import { safeImageUrl } from '../../composables/ui/useSafeUrl'
import { addCartItem } from '../../features/commerce/api/cart'
import {
  favoriteProduct,
  fetchFavoritedProductIds,
  unfavoriteProduct
} from '../../features/commerce/api/product-favorite'
import { multiplyAmount, formatMoneyAmount } from '../../utils/amount'
import { purchaseLimit, skuInStock, type ProductSku } from '../../features/commerce/model/storefront'

const { t } = useI18n()
const route = useRoute()
const detail = useStorefrontProduct()
const evaluations = useProductEvaluations()
const { isAuthenticated, sessionKey } = useAuthSession()
const { goToAuthPage } = useAuthNavigation()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined

const productId = computed(() => String(route.params.id ?? ''))
const identity = computed(() => JSON.stringify([sessionKey.value, productId.value]))
const writes = useRequestScope(identity)
const favoriteReads = useRequestScope(identity)
const coverUrl = computed(() => safeImageUrl(detail.product.value?.coverUrl ?? null))

/**
 * 加载失败的图记下来，从图册里剔掉——死链在缩略图条里就是一排破图标。
 * 与规格图同一套做法：用 Set 记 URL，不改写接口数据。
 * 按 URL 记而不是按下标：剔掉一张之后下标会整体前移，按下标会误伤后面的图。
 */
const failedImages = ref<ReadonlySet<string>>(new Set())
function markImageFailed(url: string) {
  failedImages.value = new Set([...failedImages.value, url])
}

/**
 * 图册。没有图册（老数据）时退回封面单张，
 * 这样下面的主图/缩略图逻辑只有一个数据源，不用到处判断"有没有图册"。
 */
const galleryImages = computed<string[]>(() => {
  const urls = (detail.product.value?.imageUrls ?? [])
    .map((url) => safeImageUrl(url))
    .filter((url) => url && !failedImages.value.has(url))
  if (urls.length > 0) return urls
  return coverUrl.value ? [coverUrl.value] : []
})

/**
 * 主图来源。规格图与图册图是两个来源，规则是「后一次操作说了算」：
 * 选规格切到规格图（淘宝行为），点缩略图切回图册的那一张，再换规格又回到规格图。
 * 不把规则写死的话，"点了缩略图再换规格"主图该听谁的就没有答案。
 */
const imageSource = ref<{ kind: 'sku' } | { kind: 'gallery', index: number }>({ kind: 'sku' })
watch(() => detail.selectedSkuId.value, () => { imageSource.value = { kind: 'sku' } })
watch(() => detail.product.value?.id, () => {
  imageSource.value = { kind: 'sku' }
  failedImages.value = new Set()
})

/** 任一规格有图时，规格区切换成图片网格选择器（对齐老站/淘宝的规格选择体验）。 */
const hasSkuImages = computed(() =>
  Boolean(detail.product.value?.skus.some((sku) => sku.imageUrl)))

/** 规格区视图：图片网格 / 紧凑列表。只有有图规格时切换开关才出现。 */
const skuViewMode = ref<'grid' | 'list'>('grid')

/**
 * 加载失败的规格图记下来，回退成纯文字块——别让一张破图把选择器打穿。
 * 用 Set 记录而不是改写 sku：接口数据不该被展示层改掉。
 */
const failedSkuImages = ref<ReadonlySet<string>>(new Set())
function markSkuImageFailed(skuId: string) {
  failedSkuImages.value = new Set([...failedSkuImages.value, skuId])
}
/** 规格图可用才返回 URL；没图、已失败或 URL 不安全（safeImageUrl 给空串）都返回 null，由调用方回退。 */
function skuImageShown(sku: ProductSku): string | null {
  if (!sku.imageUrl || failedSkuImages.value.has(sku.id)) return null
  return safeImageUrl(sku.imageUrl) || null
}

/** 主图：按 `imageSource` 的规则在规格图与图册图之间取一张，都取不到时为空串。 */
const displayImageUrl = computed<string>(() => {
  const source = imageSource.value
  if (source.kind === 'gallery') {
    return galleryImages.value[source.index] ?? galleryImages.value[0] ?? ''
  }
  const sku = detail.selectedSku.value
  return (sku ? skuImageShown(sku) : null) ?? galleryImages.value[0] ?? ''
})

/** 缩略图条只在真有多张时出现：一张图配一条只有一个格子的缩略图条是纯噪音。 */
const showGalleryStrip = computed(() => galleryImages.value.length > 1)

function selectGalleryImage(index: number) {
  imageSource.value = { kind: 'gallery', index }
}

/**
 * 当前高亮的缩略图。
 *
 * 按"主图现在是哪张"判断，而不是按 `imageSource` 的模式判断：
 * 没选规格图时主图落在图册首张上，按模式判断会让整条缩略图都不高亮，
 * 买家看到四个一样的格子却不知道正在看第几张。
 * 规格图不在图册里时自然一个都不高亮，那正是"主图不来自图册"的真实情况。
 */
function isActiveThumbnail(index: number): boolean {
  return galleryImages.value[index] === displayImageUrl.value
}

function priceLabel(sku: ProductSku): string {
  const parts: string[] = []
  if (sku.acceptsMoney) parts.push(t('pages.market.card.money', { amount: sku.priceAmount }))
  if (sku.acceptsPoints) parts.push(t('pages.market.card.points', { points: sku.pricePoints }))
  // 两者都有时是「二选一」而不是加总
  return parts.join(t('pages.market.card.priceSeparator'))
}

function stockLabel(sku: ProductSku): string {
  if (sku.stockQuantity === null) return t('pages.market.detail.unlimitedStock')
  if (sku.stockQuantity === 0) return t('pages.market.card.soldOut')
  return t('pages.market.detail.stock', { count: sku.stockQuantity })
}

/** 规格 chip 的标签带上价格：规格之间的价差在点之前就该看得见，而不是点完才知道。 */
function skuChipLabel(sku: ProductSku): string {
  const price = priceLabel(sku)
  return price ? `${sku.displayName} · ${price}` : sku.displayName
}

/**
 * 购买数量。上限跟随选中规格的库存，规则见 purchaseLimit（单次件数有上限，不限量时取软上限）；
 * 换规格时回到 1——把旧规格的数量带到新规格上，库存语义就对不上了。
 */
const quantity = ref(1)
const maxQuantity = computed(() => purchaseLimit(detail.selectedSku.value))
watch(() => detail.selectedSkuId.value, () => { quantity.value = 1 })

/**
 * 大价格就是应付合计（单价 × 数量）：页面上只有这一个价格，买家不用在
 * 「单价」和「合计」两个数字之间做心算。数量/规格变化时数字拨动过渡（gsap），
 * 不僵硬硬切。金额目标值走 BigInt 分精确乘法，动画只是显示层的过渡。
 */
const moneyTarget = computed(() => {
  const sku = detail.selectedSku.value
  if (!sku || sku.priceAmount === null) return null
  return multiplyAmount(sku.priceAmount, quantity.value)
})
const pointsTarget = computed(() => {
  const sku = detail.selectedSku.value
  if (!sku || sku.pricePoints === null) return null
  return sku.pricePoints * quantity.value
})

/** gsap 拨动的承载对象；首次赋值直接落位，不做从 0 开始的拉霸。 */
const tweenState = reactive({ money: 0, points: 0 })
onScopeDispose(() => { gsap.killTweensOf(tweenState) })
const priceSettled = ref(false)

watch([moneyTarget, pointsTarget], ([money, points]) => {
  const toMoney = money === null ? 0 : Number(money)
  const toPoints = points ?? 0
  if (!priceSettled.value) {
    tweenState.money = toMoney
    tweenState.points = toPoints
    priceSettled.value = true
    return
  }
  gsap.to(tweenState, { money: toMoney, points: toPoints, duration: 0.35, ease: 'power2.out' })
}, { immediate: true })

/**
 * 划线价：所选规格的原价 × 数量（限时折扣期间就是折前价）。只对现金价有意义——拿积分价跟现金原价比没有意义。
 */
const originalTotal = computed(() => {
  const sku = detail.selectedSku.value
  if (!sku || sku.originalAmount === null || sku.priceAmount === null) return null
  const total = multiplyAmount(sku.originalAmount, quantity.value)
  return total === null ? null : t('pages.market.card.money', { amount: formatMoneyAmount(total) })
})

/** 这件商品收不收现金、收不收积分：店铺优惠按它写运费，只收积分的商品不提满减。 */
const acceptedPayments = computed(() => {
  const skus = (detail.product.value?.skus ?? []).filter((sku) => sku.active)
  return { cash: skus.some((sku) => sku.acceptsMoney), points: skus.some((sku) => sku.acceptsPoints) }
})

/** 展示价：现金与积分是二选一的支付口径，用「或」连接；动画中间值只是过渡。 */
const displayPrice = computed(() => {
  const parts: string[] = []
  if (moneyTarget.value !== null) {
    parts.push(t('pages.market.card.money', { amount: tweenState.money.toFixed(2) }))
  }
  if (pointsTarget.value !== null) {
    parts.push(t('pages.market.card.points', { points: Math.round(tweenState.points) }))
  }
  return parts.join(t('pages.market.card.priceSeparator'))
})

/**
 * 两个购买按钮的可用性：售罄、没选规格、选中规格无货时都禁用。
 * 禁用而不是藏起来——没有它们页面就看不出这是个可以买东西的地方。
 */
const canPurchase = computed(() => {
  const sku = detail.selectedSku.value
  return Boolean(
    detail.product.value && !detail.product.value.soldOut && sku && skuInStock(sku)
  )
})

/** 加购进行中：防双击重复提交（同规格后端会合并，但没必要打两次请求）。 */
const addingToCart = ref(false)

async function addToCart() {
  const sku = detail.selectedSku.value
  if (!sku || !canPurchase.value || addingToCart.value) return
  // 未登录：带着当前页 redirect 去登录，登录完回来继续
  if (!isAuthenticated.value) {
    void goToAuthPage('login')
    return
  }
  addingToCart.value = true
  const request = writes.begin()
  try {
    await addCartItem({ skuId: sku.id, quantity: quantity.value }, { apiBase, signal: request.signal })
    if (request.current()) feedback.success(t('pages.market.detail.addedToCart'))
  } catch {
    // API errors are presented by the global request hook.
  } finally {
    if (request.current()) addingToCart.value = false
    request.finish()
  }
}

// ---------------------------------------------------------------------------
// 收藏
// ---------------------------------------------------------------------------

/**
 * 心形的初始状态。
 *
 * 收藏与否因人而异，所以不塞进店面商品响应——那是个对游客开放、人人拿到同一份的
 * 公开载荷，掺进用户态之后它就不能再被当作公共资源缓存。未登录直接空心，不发请求。
 */
const favorited = ref(false)
const togglingFavorite = ref(false)

async function loadFavoriteState(id: string) {
  if (!isAuthenticated.value || !id) return
  const request = favoriteReads.begin(true)
  try {
    const ids = await fetchFavoritedProductIds([id], { apiBase, signal: request.signal })
    if (request.current()) favorited.value = ids.includes(id)
  } catch {
    // 心形的初始状态取不到不该打断看商品：保持空心，点一下仍然能收藏
    // （服务端幂等，重复收藏不会出错）。全局错误钩子已经提示过了。
    if (request.current()) favorited.value = false
  } finally { request.finish() }
}

async function toggleFavorite() {
  const product = detail.product.value
  if (!product || togglingFavorite.value) return
  if (!isAuthenticated.value) {
    void goToAuthPage('login')
    return
  }
  togglingFavorite.value = true
  favoriteReads.invalidate()
  const request = writes.begin()
  try {
    // PUT/DELETE 幂等：服务端返回的是「操作后的状态」，直接用它而不是自己取反，
    // 这样两个页签同时点也不会把心形弄反。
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

/** 确认订单弹窗的来源；null 即关闭。弹窗拿到的就是本页已有的商品数据，不再重取。 */
const checkoutSource = ref<CheckoutSource | null>(null)

function buyNow() {
  const sku = detail.selectedSku.value
  const product = detail.product.value
  if (!sku || !product || !canPurchase.value) return
  if (!isAuthenticated.value) {
    void goToAuthPage('login')
    return
  }
  checkoutSource.value = { kind: 'direct', product, skuId: sku.id, quantity: quantity.value }
}

// ---------------------------------------------------------------------------
// 评价
// ---------------------------------------------------------------------------

/**
 * 商品取到了才取评价：商品不存在或已下架时评价接口同样是 404，
 * 并行发出去只会多弹两条一样的错误提示。评价在折叠线以下，晚一个往返看不出来。
 */
watch(() => detail.product.value?.id, (id) => {
  void evaluations.load(id ?? '')
}, { immediate: true })

/** 购买面板上的评分入口：有评价才出现，点了滚到评价区。 */
const ratingSummary = computed(() => {
  const summary = evaluations.summary.value
  return summary && summary.total > 0 && summary.averageScore !== null ? summary : null
})

function scrollToEvaluations() {
  document.getElementById('evaluations')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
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
  <div data-testid="market-detail-page">
    <div v-if="detail.failed.value" role="alert" class="space-y-3 rounded-2xl border border-[var(--md-sys-color-outline-variant)] p-6 text-sm">
      <p>{{ t('common.loadFailed') }}</p>
      <md-text-button data-testid="market-detail-retry" @click="loadProduct">{{ t('common.retry') }}</md-text-button>
    </div>
    <div
      v-else-if="!detail.product.value"
      data-testid="market-detail-skeleton"
      class="grid gap-8 lg:grid-cols-[26rem_minmax(0,1fr)]"
      aria-hidden="true"
    >
      <div class="ef-shimmer aspect-square w-full max-w-[26rem] rounded-[var(--md-sys-shape-extra-large)]" />
      <div class="space-y-4">
        <div class="ef-shimmer h-7 w-2/3 rounded-full" />
        <div class="ef-shimmer h-16 w-full rounded-[var(--md-sys-shape-large)]" />
        <div class="ef-shimmer h-4 w-1/3 rounded-full" />
        <div class="ef-shimmer h-9 w-48 rounded-full" />
        <div class="ef-shimmer h-10 w-64 rounded-full" />
      </div>
    </div>

    <article v-else class="grid gap-8 lg:grid-cols-[26rem_minmax(0,1fr)]">
      <!-- 左列：方形主图 + 缩略图条。淘宝/京东的商品主图都是方形定宽，而不是随栏位拉伸的 16:9 -->
      <div class="w-full max-w-[26rem] space-y-3">
        <div
          class="relative aspect-square w-full overflow-hidden rounded-[var(--md-sys-shape-extra-large)] border border-[var(--md-sys-color-outline-variant)] bg-slate-100 dark:bg-slate-800"
        >
          <img
            v-if="displayImageUrl"
            data-testid="market-detail-cover"
            class="absolute inset-0 h-full w-full object-cover"
            :src="displayImageUrl"
            :alt="detail.product.value.title"
          >
          <div v-else class="absolute inset-0 grid place-items-center text-slate-400 dark:text-slate-500">
            <UIcon name="i-lucide-package" class="size-12" />
          </div>
        </div>

        <!--
          缩略图条。横向滚动而不是换行：图册最多 20 张，换行会把右侧信息列往下顶得老远。
          用 button 而不是 div+@click——键盘要能 Tab 到每一张，这是图片选择器不是装饰。
        -->
        <div
          v-if="showGalleryStrip"
          data-testid="market-detail-gallery"
          class="flex gap-2 overflow-x-auto pb-1"
        >
          <button
            v-for="(image, index) in galleryImages"
            :key="image"
            type="button"
            :data-testid="`market-detail-gallery-${index}`"
            :aria-label="t('pages.market.detail.galleryImage', { index: index + 1 })"
            :aria-current="isActiveThumbnail(index) || undefined"
            :class="[
              'relative size-16 shrink-0 overflow-hidden rounded-[var(--md-sys-shape-small)] border transition',
              isActiveThumbnail(index)
                ? 'border-[var(--md-sys-color-primary)] ring-1 ring-[var(--md-sys-color-primary)]'
                : 'border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-primary)]'
            ]"
            @click="selectGalleryImage(index)"
          >
            <img
              :src="image"
              :alt="t('pages.market.detail.galleryImage', { index: index + 1 })"
              class="absolute inset-0 size-full object-cover"
              loading="lazy"
              @error="markImageFailed(image)"
            >
          </button>
        </div>
      </div>

      <!-- 右列：购买信息面板 -->
      <div class="min-w-0 space-y-5">
        <header class="space-y-2">
          <div class="flex flex-wrap items-center gap-2">
            <span
              v-if="detail.product.value.soldOut"
              data-testid="market-detail-sold-out"
              class="rounded-full bg-[var(--md-sys-color-error-container)] px-2.5 py-0.5 text-xs font-medium text-[var(--md-sys-color-on-error-container)]"
            >{{ t('pages.market.card.soldOut') }}</span>
          </div>
          <h1 data-testid="market-detail-title" class="text-2xl font-bold leading-snug text-[var(--md-sys-color-on-surface)]">
            {{ detail.product.value.title }}
          </h1>
          <p v-if="detail.product.value.subtitle" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
            {{ detail.product.value.subtitle }}
          </p>
        </header>

        <!-- 价格 = 应付合计（单价×数量），大号主色文字直接落在标题下方，不加底带；
             数量/规格变化时数字拨动过渡，页面上只有这一个价格 -->
        <p
          v-if="detail.selectedSku.value"
          data-testid="market-detail-price"
          class="flex flex-wrap items-baseline gap-x-2 text-3xl font-bold tracking-tight text-[var(--md-sys-color-primary)]"
        >
          {{ displayPrice }}
          <span
            v-if="originalTotal"
            data-testid="market-detail-original-price"
            class="text-base font-normal text-[var(--md-sys-color-on-surface-variant)] line-through"
          >{{ originalTotal }}</span>
        </p>

        <!-- 限时折扣：价格已是折后价；到点只提示刷新，不在前端改价 -->
        <FlashSaleCountdown
          v-if="detail.product.value.flashSale"
          :sale="detail.product.value.flashSale"
          @refresh="detail.fetchProduct(productId)"
        />

        <div class="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          <span data-testid="market-detail-seller" class="inline-flex items-center gap-2 font-medium">
            <MerchantAvatar :src="detail.product.value.merchantAvatarUrl" :name="detail.product.value.merchantName" size="sm" />
            {{ detail.product.value.merchantName ?? t('pages.market.card.unknownSeller') }}
          </span>
          <button
            v-if="ratingSummary"
            type="button"
            data-testid="market-detail-rating"
            class="inline-flex items-center gap-1 transition-colors hover:text-[var(--md-sys-color-primary)]"
            @click="scrollToEvaluations"
          >
            <UIcon name="i-mdi-star" class="size-4 text-[var(--md-custom-color-rating)]" />
            <span class="font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">{{ ratingSummary.averageScore?.toFixed(1) }}</span>
            <span>{{ t('pages.market.evaluations.summaryLink', { count: ratingSummary.total }) }}</span>
            <UIcon name="i-lucide-chevron-right" class="size-3.5" />
          </button>
        </div>

        <ShopOffersPanel :merchant-id="detail.product.value.merchantId" :accepts="acceptedPayments" />

        <section class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-sm font-medium text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('pages.market.detail.skus') }}
            </h2>
            <!-- 图片/列表切换：有图才出现；没图的商品只有 chip，不需要这个开关 -->
            <div
              v-if="hasSkuImages"
              data-testid="market-detail-sku-view-toggle"
              class="inline-flex items-center rounded-full border border-[var(--md-sys-color-outline-variant)] p-0.5 text-xs"
            >
              <button
                type="button"
                data-testid="market-detail-sku-view-grid"
                :class="[
                  'rounded-full px-2.5 py-1 transition-colors',
                  skuViewMode === 'grid'
                    ? 'bg-[var(--md-sys-color-secondary-container)] font-medium text-[var(--md-sys-color-on-secondary-container)]'
                    : 'text-[var(--md-sys-color-on-surface-variant)]'
                ]"
                @click="skuViewMode = 'grid'"
              >
                {{ t('pages.market.detail.viewGrid') }}
              </button>
              <button
                type="button"
                data-testid="market-detail-sku-view-list"
                :class="[
                  'rounded-full px-2.5 py-1 transition-colors',
                  skuViewMode === 'list'
                    ? 'bg-[var(--md-sys-color-secondary-container)] font-medium text-[var(--md-sys-color-on-secondary-container)]'
                    : 'text-[var(--md-sys-color-on-surface-variant)]'
                ]"
                @click="skuViewMode = 'list'"
              >
                {{ t('pages.market.detail.viewList') }}
              </button>
            </div>
          </div>
          <!-- 有图时的图片网格：单元格贴着内容走（w-20），不拉满整行——拉满就是大片空白 -->
          <div v-if="hasSkuImages && skuViewMode === 'grid'" data-testid="market-detail-sku-grid" class="flex flex-wrap gap-2">
            <button
              v-for="sku in detail.product.value.skus"
              :key="sku.id"
              type="button"
              :data-testid="`market-detail-sku-${sku.id}`"
              :disabled="!skuInStock(sku) || undefined"
              :class="[
                'relative flex w-20 flex-col items-center gap-1 rounded-[var(--md-sys-shape-medium)] border p-1.5 transition',
                detail.selectedSkuId.value === sku.id
                  ? 'border-[var(--md-sys-color-primary)] ring-1 ring-[var(--md-sys-color-primary)]'
                  : 'border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-primary)]',
                skuInStock(sku) ? '' : 'opacity-40'
              ]"
              @click="detail.selectSku(sku.id)"
            >
              <span class="relative block size-16 overflow-hidden rounded-[var(--md-sys-shape-small)] bg-[var(--md-sys-color-surface-container)]">
                <img
                  v-if="skuImageShown(sku)"
                  :src="skuImageShown(sku)!"
                  :alt="sku.displayName"
                  class="absolute inset-0 size-full object-cover"
                  @error="markSkuImageFailed(sku.id)"
                >
                <!-- 图加载失败的回退：纯文字块，选择器照样可用 -->
                <span v-else class="grid size-full place-items-center px-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {{ sku.displayName }}
                </span>
                <span
                  v-if="detail.selectedSkuId.value === sku.id"
                  data-testid="market-detail-sku-check"
                  class="absolute right-0 top-0 grid size-4 place-items-center rounded-bl-[var(--md-sys-shape-small)] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]"
                >
                  <UIcon name="i-lucide-check" class="size-3" />
                </span>
              </span>
              <span class="line-clamp-1 text-xs font-medium text-[var(--md-sys-color-on-surface)]">{{ sku.displayName }}</span>
              <span class="line-clamp-1 text-xs text-[var(--md-sys-color-primary)]">{{ priceLabel(sku) }}</span>
            </button>
          </div>
          <!-- 列表视图 = 横向 chip 排（也是无图商品的唯一形态） -->
          <div v-else data-testid="market-detail-skus" class="flex flex-wrap gap-2">
            <md-filter-chip
              v-for="sku in detail.product.value.skus"
              :key="sku.id"
              :data-testid="`market-detail-sku-${sku.id}`"
              :label="skuChipLabel(sku)"
              :selected="detail.selectedSkuId.value === sku.id || undefined"
              :disabled="!skuInStock(sku) || undefined"
              @click="detail.selectSku(sku.id)"
            />
          </div>
          <p v-if="detail.selectedSku.value" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ stockLabel(detail.selectedSku.value) }}
          </p>
        </section>

        <!-- 数量步进器：真实的前端状态，下单链路落地时直接带走 -->
        <section class="flex items-center gap-3">
          <h2 class="text-sm font-medium text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('pages.market.detail.quantity') }}
          </h2>
          <QuantityStepper v-model="quantity" :max="maxQuantity" size="md" test-id="market-detail-quantity" />
        </section>

        <!-- 购买操作：售罄/无可用规格时禁用，但保持可见——没有它们页面就不像个商城 -->
        <section class="space-y-2">
          <div class="flex flex-wrap gap-3">
            <md-outlined-button
              data-testid="market-detail-add-cart"
              :disabled="!canPurchase || addingToCart || undefined"
              @click="addToCart"
            >
              {{ t('pages.market.detail.addToCart') }}
            </md-outlined-button>
            <md-filled-button
              data-testid="market-detail-buy"
              :disabled="!canPurchase || undefined"
              @click="buyNow"
            >
              {{ t('pages.market.detail.buyNow') }}
            </md-filled-button>
            <!--
              收藏与购买并列而不是挤进标题栏：售罄的商品买不了但仍然可以收藏，
              等它补货。所以这个按钮不跟着 canPurchase 禁用。
            -->
            <md-text-button
              data-testid="market-detail-favorite"
              :disabled="togglingFavorite || undefined"
              @click="toggleFavorite"
            >
              <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- the Material Web custom element reads the native slot. -->
              <UIcon slot="icon" :name="favorited ? 'i-lucide-heart-off' : 'i-lucide-heart'" class="size-4" />
              {{ favorited ? t('pages.market.detail.unfavorite') : t('pages.market.detail.favorite') }}
            </md-text-button>
          </div>
        </section>
      </div>

      <!--
        商品参数。用 dl/dt/dd 而不是 table：这是名值对清单，不是二维表格，
        读屏器会把每组念成"材质：亚克力"。窄屏单列、宽屏双列，参数少时不铺满整行。
      -->
      <section
        v-if="detail.product.value.attributes.length > 0"
        data-testid="market-detail-attributes"
        class="rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] p-5 lg:col-span-2"
      >
        <h2 class="mb-3 text-lg font-bold text-[var(--md-sys-color-on-surface)]">
          {{ t('pages.market.detail.attributes') }}
        </h2>
        <!--
          分隔线画在每一行上，不用 last:border-b-0：多列网格里"DOM 最后一个"
          和"视觉最后一行"不是一回事，末行的另外几格照样带线，反而更花。
        -->
        <dl class="grid gap-x-8 sm:grid-cols-2 xl:grid-cols-3">
          <div
            v-for="attribute in detail.product.value.attributes"
            :key="attribute.name"
            class="flex gap-3 border-b border-[var(--md-sys-color-outline-variant)] py-2 text-sm"
          >
            <dt class="w-20 shrink-0 text-[var(--md-sys-color-on-surface-variant)]">
              {{ attribute.name }}
            </dt>
            <dd class="min-w-0 flex-1 break-words text-[var(--md-sys-color-on-surface)]">
              {{ attribute.value }}
            </dd>
          </div>
        </dl>
      </section>

      <!-- 评价排在详情之前：详情往往是长图文，放在它后面的评价没几个人滚得到 -->
      <ProductEvaluationSection :evaluations="evaluations" class="lg:col-span-2" />

      <section
        v-if="detail.product.value.description"
        data-testid="market-detail-description"
        class="rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] p-5 lg:col-span-2"
      >
        <h2 class="mb-2 text-lg font-bold text-[var(--md-sys-color-on-surface)]">
          {{ t('pages.market.detail.description') }}
        </h2>
        <p class="whitespace-pre-line text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {{ detail.product.value.description }}
        </p>
      </section>
    </article>

    <CheckoutDialog :source="checkoutSource" @close="checkoutSource = null" />
  </div>
</template>
