<script setup lang="ts">
/**
 * 商户平台 · 我的商品列表页。
 *
 * 采用横向均衡的多列卡片布局（商品主图与标题 / 售价 / 库存 / 操作），单规格商品直接在行内提供快捷调价补货，
 * 多规格商品在底部以对齐网格展开款式明细，消除空白间距与按钮高度不一致问题。
 */
import { onMounted, ref, watch } from 'vue'
import { definePageMeta, navigateTo, useI18n } from '#imports'
import AdminStatusBadge, { type AdminStatusTone } from '../../../components/admin/AdminStatusBadge.vue'
import OrderLineThumbnail from '../../../components/commerce/OrderLineThumbnail.vue'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import MerchantProductDiscountDialog from '../../../components/merchant/MerchantProductDiscountDialog.vue'
import MerchantQuickSkuDialog from '../../../components/merchant/MerchantQuickSkuDialog.vue'
import MerchantSuspendedNotice from '../../../components/merchant/MerchantSuspendedNotice.vue'
import PaginationBar from '../../../components/shared/PaginationBar.vue'
import EmptyState from '../../../components/ui/EmptyState.vue'
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
import ModalDialog from '../../../components/ui/ModalDialog.vue'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useMerchantProducts } from '../../../composables/commerce/useMerchantProducts'
import { useMerchantWorkspace } from '../../../composables/commerce/useMerchantWorkspace'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import type { SkuInput } from '../../../features/commerce/api/merchant-product'
import {
  isPlatformDecision,
  merchantMayDelete,
  merchantMayEdit,
  merchantMayList,
  type Product,
  type ProductSku,
  type ProductStatus
} from '../../../features/commerce/model/product'
import { safeImageUrl } from '../../../utils/safe-url'

definePageMeta({ layout: 'merchant', middleware: ['merchant'] })

const { t } = useI18n()
const feedback = useFeedback()
const shop = useMerchantProducts()
const merchant = useMerchantWorkspace()
const { sessionKey } = useAuthSession()

const STATUS_FILTERS: (ProductStatus | null)[] =
  [null, 'LISTED', 'IN_REVIEW', 'DRAFT', 'DELISTED', 'REJECTED', 'SUSPENDED']

const productDiscountProduct = ref<{ id: string, title: string } | null>(null)
const quickSkuTarget = ref<{ product: Product, sku: ProductSku } | null>(null)
const deletingProduct = ref<Product | null>(null)
const brokenCovers = ref<Record<string, string>>({})

watch(sessionKey, () => {
  productDiscountProduct.value = null
  quickSkuTarget.value = null
  deletingProduct.value = null
}, { flush: 'sync' })

function thumbnailOf(product: Product): string {
  return safeImageUrl(product.coverUrl) || safeImageUrl(product.imageUrls[0] ?? null)
}

function hasValidCover(product: Product): boolean {
  const url = thumbnailOf(product)
  return Boolean(url && brokenCovers.value[product.id] !== url)
}

function markCoverBroken(product: Product) {
  const url = thumbnailOf(product)
  if (url && brokenCovers.value[product.id] !== url) {
    brokenCovers.value = { ...brokenCovers.value, [product.id]: url }
  }
}

function productStatusTone(status: ProductStatus): AdminStatusTone {
  if (status === 'LISTED') return 'success'
  if (status === 'IN_REVIEW') return 'warning'
  if (isPlatformDecision(status)) return 'danger'
  return 'neutral'
}

function selectFilter(filter: ProductStatus | null, event: Event) {
  if (shop.status.value === filter) {
    const chip = event.currentTarget as (HTMLElement & { selected?: boolean }) | null
    if (chip) chip.selected = true
    return
  }
  void shop.switchStatus(filter)
}

function priceLabel(sku: ProductSku): string {
  const parts: string[] = []
  if (sku.acceptsMoney) parts.push(t('merchant.products.money', { amount: sku.priceAmount }))
  if (sku.acceptsPoints) parts.push(t('merchant.products.points', { points: sku.pricePoints }))
  return parts.join(t('merchant.products.priceSeparator'))
}

function priceSummaryOf(product: Product): string {
  const activeSkus = product.skus.filter(s => s.active)
  const pool = activeSkus.length ? activeSkus : product.skus
  if (!pool.length) return '—'
  if (pool.length === 1) return priceLabel(pool[0]!)

  const moneyNums = pool
    .filter(s => s.acceptsMoney && s.priceAmount != null)
    .map(s => ({ raw: s.priceAmount!, num: Number(s.priceAmount) }))
    .filter(item => Number.isFinite(item.num))
    .sort((a, b) => a.num - b.num)

  if (moneyNums.length > 0) {
    const min = t('merchant.products.money', { amount: moneyNums[0]!.raw })
    const max = t('merchant.products.money', { amount: moneyNums[moneyNums.length - 1]!.raw })
    return moneyNums[0]!.num === moneyNums[moneyNums.length - 1]!.num
      ? min
      : t('merchant.products.listColumns.priceRange', { min, max })
  }

  const pointNums = pool
    .filter(s => s.acceptsPoints && s.pricePoints != null)
    .map(s => s.pricePoints!)
    .sort((a, b) => a - b)

  if (pointNums.length > 0) {
    const min = t('merchant.products.points', { points: pointNums[0]! })
    const max = t('merchant.products.points', { points: pointNums[pointNums.length - 1]! })
    return pointNums[0] === pointNums[pointNums.length - 1]
      ? min
      : t('merchant.products.listColumns.priceRange', { min, max })
  }

  return priceLabel(pool[0]!)
}

function singleOriginalAmountOf(product: Product): string | null {
  if (product.skus.length !== 1) return null
  const sku = product.skus[0]!
  if (!sku.originalAmount || !sku.priceAmount) return null
  return Number(sku.originalAmount) > Number(sku.priceAmount) ? sku.originalAmount : null
}

function stockSummaryOf(product: Product): { text: string, soldOut: boolean } {
  if (!product.skus.length) return { text: '—', soldOut: false }
  if (product.skus.some(sku => sku.stockQuantity == null)) {
    return { text: t('merchant.products.unlimitedStock'), soldOut: false }
  }
  const sum = product.skus.reduce((acc, sku) => acc + (sku.stockQuantity ?? 0), 0)
  return {
    text: String(sum),
    soldOut: sum === 0
  }
}

function stockLabel(sku: ProductSku): string {
  return sku.stockQuantity == null
    ? t('merchant.products.unlimitedStock')
    : t('merchant.products.stock', { count: sku.stockQuantity })
}

async function applyProductAction(action: Promise<unknown>) {
  try {
    await action
  } catch {
    /* 全局 API 错误拦截器负责错误反馈提示 */
  }
}

async function handleSaveQuickSku(productId: string, input: SkuInput) {
  const current = quickSkuTarget.value
  try {
    const updated = await shop.saveSku(productId, input)
    if (updated && quickSkuTarget.value === current) {
      quickSkuTarget.value = null
      feedback.success(t('merchant.products.quickSku.saved'))
    }
  } catch {
    /* 保留对话框以便商户修正后重试 */
  }
}

async function confirmDeleteProduct() {
  const target = deletingProduct.value
  if (!target) return
  try {
    const deleted = await shop.deleteProduct(target.id)
    if (deleted && deletingProduct.value === target) {
      deletingProduct.value = null
      feedback.success(t('merchant.products.delete.deleted'))
    }
  } catch {
    /* 若存在未完结订单，全局错误提示展示后端返回的业务说明 */
  }
}

onMounted(() => { void shop.refresh() })

useSeo({ title: () => t('merchant.products.title'), description: () => t('merchant.products.description') })
</script>

<template>
  <section data-testid="merchant-products-page" class="space-y-5">
    <PageHeader icon="i-lucide-package" :title="t('merchant.products.title')" :description="t('merchant.products.description')">
      <template #actions>
        <md-filled-button
          v-if="!merchant.suspended.value"
          data-testid="merchant-products-create"
          @click="navigateTo('/merchant/products/new')"
        >
          <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- Material Web reads native slots -->
          <UIcon slot="icon" name="i-lucide-plus" class="size-4" />
          {{ t('merchant.products.create') }}
        </md-filled-button>
      </template>
    </PageHeader>

    <MerchantSuspendedNotice />

    <div class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-low)] px-3.5 py-2.5">
      <div class="flex flex-wrap gap-2">
        <md-filter-chip
          v-for="filter in STATUS_FILTERS"
          :key="filter ?? 'all'"
          :data-testid="`merchant-products-filter-${(filter ?? 'all').toLowerCase()}`"
          :label="filter ? t(`merchant.products.status.${filter.toLowerCase()}`) : t('merchant.products.status.all')"
          :selected="shop.status.value === filter || undefined"
          @click="selectFilter(filter, $event)"
        />
      </div>
      <span v-if="shop.loaded.value && !shop.loadFailed.value" class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('merchant.common.totalCount', { count: shop.totalElements.value }) }}
      </span>
    </div>

    <LoadErrorState
      v-if="shop.loadFailed.value"
      data-testid="merchant-products-error"
      :message="t('common.loadFailed')"
      :pending="shop.pending.value || undefined"
      @retry="shop.refresh"
    />

    <div v-if="!shop.loaded.value && !shop.loadFailed.value" class="space-y-3" aria-hidden="true">
      <div v-for="n in 3" :key="n" class="ef-shimmer h-28 w-full rounded-[var(--md-sys-shape-large)]" />
    </div>

    <EmptyState
      v-else-if="shop.isEmpty.value"
      data-testid="merchant-products-empty"
      icon="i-lucide-package-open"
      :message="t('merchant.products.empty')"
    />

    <ul v-else class="space-y-3">
      <li
        v-for="product in shop.products.value"
        :key="product.id"
        :data-testid="`merchant-products-product-${product.id}`"
        class="overflow-hidden rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)]/65 bg-[var(--md-sys-color-surface-container-lowest)] transition-colors hover:border-[var(--md-sys-color-outline)]/65"
      >
        <div class="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_8.5rem_5.5rem_auto] lg:items-center">
          <!-- 商品主图与基础信息 -->
          <div class="flex min-w-0 items-center gap-3.5">
            <div class="relative size-16 shrink-0 overflow-hidden rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container)]">
              <img
                v-if="hasValidCover(product)"
                loading="lazy"
                decoding="async"
                :src="thumbnailOf(product)"
                alt=""
                class="size-full object-cover"
                @error="markCoverBroken(product)"
              >
              <div
                v-else
                data-testid="merchant-product-cover-placeholder"
                class="grid size-full place-items-center text-[var(--md-sys-color-on-surface-variant)]"
                aria-hidden="true"
              >
                <UIcon name="i-lucide-package" class="size-6 opacity-60" />
              </div>
              <span
                v-if="product.imageUrls.length > 1"
                class="absolute right-1 bottom-1 rounded bg-black/65 px-1.5 py-0.5 text-[10px] leading-none font-semibold tabular-nums text-white"
              >
                {{ product.imageUrls.length }}
              </span>
            </div>

            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="truncate text-sm font-bold text-[var(--md-sys-color-on-surface)] sm:text-base">{{ product.title }}</h2>
                <AdminStatusBadge
                  :tone="productStatusTone(product.status)"
                  :label="t(`merchant.products.status.${product.status.toLowerCase()}`)"
                />
                <NuxtLink
                  v-if="product.status === 'LISTED'"
                  :to="`/market/${encodeURIComponent(product.id)}`"
                  :data-testid="`merchant-products-view-${product.id}`"
                  class="inline-flex h-5 items-center gap-1 rounded-full bg-[var(--md-sys-color-surface-container)] px-2 text-[11px] leading-none font-medium text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:text-[var(--md-sys-color-primary)]"
                >
                  <UIcon name="i-lucide-external-link" class="size-3 shrink-0" />
                  {{ t('merchant.products.viewInMarket') }}
                </NuxtLink>
              </div>

              <p v-if="product.subtitle" class="line-clamp-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ product.subtitle }}
              </p>

              <div
                v-if="product.skus.length > 1 || product.attributes.length || !product.skus.length || (product.skus.length === 1 && !product.skus[0]?.active)"
                class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]"
              >
                <span v-if="product.skus.length > 1" class="inline-flex items-center gap-1 leading-none tabular-nums">
                  <UIcon name="i-lucide-layers" class="size-3.5 shrink-0 opacity-75" />
                  {{ t('merchant.products.listColumns.multiVariants', { count: product.skus.length }) }}
                </span>
                <span v-if="product.attributes.length" class="inline-flex items-center gap-1 leading-none tabular-nums">
                  <UIcon name="i-lucide-sliders-horizontal" class="size-3.5 shrink-0 opacity-75" />
                  {{ t('merchant.products.attrCount', { count: product.attributes.length }) }}
                </span>
                <span
                  v-if="product.skus.length === 1 && !product.skus[0]?.active"
                  class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2 py-0.5 text-[11px] leading-none"
                >
                  {{ t('merchant.products.skuInactive') }}
                </span>
                <span
                  v-if="!product.skus.length"
                  class="inline-flex items-center gap-1 text-[var(--md-custom-color-warning)]"
                >
                  <UIcon name="i-lucide-alert-circle" class="size-3.5 shrink-0" />
                  {{ t('merchant.products.noSku') }}
                </span>
              </div>
            </div>
          </div>

          <!-- 售价列 + 库存列（小屏并排，桌面端固定对齐列） -->
          <div class="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[var(--md-sys-color-outline-variant)]/40 pt-3 lg:contents lg:border-t-0 lg:pt-0">
            <div class="min-w-28 space-y-0.5 lg:border-l lg:border-[var(--md-sys-color-outline-variant)]/40 lg:pl-4">
              <span class="block text-[11px] leading-none text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('merchant.products.listColumns.price') }}
              </span>
              <div class="flex flex-wrap items-baseline gap-1.5 pt-0.5">
                <span class="text-sm font-bold tabular-nums text-[var(--md-sys-color-primary)] sm:text-base">
                  {{ priceSummaryOf(product) }}
                </span>
                <span
                  v-if="singleOriginalAmountOf(product)"
                  class="text-xs tabular-nums line-through text-[var(--md-sys-color-on-surface-variant)]"
                >
                  {{ t('merchant.products.money', { amount: singleOriginalAmountOf(product) }) }}
                </span>
              </div>
            </div>

            <div class="min-w-24 space-y-1">
              <span class="block text-[11px] leading-none text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('merchant.products.listColumns.stock') }}
              </span>
              <div>
                <span
                  class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs leading-none tabular-nums"
                  :class="stockSummaryOf(product).soldOut
                    ? 'bg-[var(--md-custom-color-warning-container)] font-semibold text-[var(--md-custom-color-on-warning-container)]'
                    : 'bg-[var(--md-sys-color-surface-container)] font-medium text-[var(--md-sys-color-on-surface)]'"
                >
                  {{ stockSummaryOf(product).text }}
                </span>
              </div>
            </div>
          </div>

          <!-- 操作按钮组（统一 36px 高度与水平中轴对齐） -->
          <div v-if="!merchant.suspended.value" class="merchant-product-actions flex flex-wrap items-center gap-2 lg:justify-end">
            <button
              v-if="product.skus.length === 1 && product.skus[0]"
              type="button"
              :data-testid="`merchant-products-quick-sku-${product.skus[0].id}`"
              :disabled="!merchantMayEdit(product.status) || shop.busyId.value !== null || undefined"
              class="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 text-xs leading-none font-medium text-[var(--md-sys-color-on-surface)] transition-colors hover:border-[var(--md-sys-color-primary)] hover:text-[var(--md-sys-color-primary)] disabled:pointer-events-none disabled:opacity-45"
              @click="quickSkuTarget = { product, sku: product.skus[0] }"
            >
              <UIcon name="i-lucide-sliders-horizontal" class="size-3.5 shrink-0 text-[var(--md-sys-color-primary)]" />
              {{ t('merchant.products.quickSku.action') }}
            </button>

            <button
              type="button"
              :data-testid="`merchant-products-product-discount-${product.id}`"
              class="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 text-xs leading-none font-medium text-[var(--md-sys-color-on-surface)] transition-colors hover:border-[var(--md-sys-color-primary)] hover:text-[var(--md-sys-color-primary)]"
              @click="productDiscountProduct = { id: product.id, title: product.title }"
            >
              <UIcon name="i-lucide-percent" class="size-3.5 shrink-0 text-[var(--md-sys-color-primary)]" />
              {{ t('merchant.products.productDiscount') }}
            </button>

            <button
              type="button"
              :data-testid="`merchant-products-edit-${product.id}`"
              :disabled="!merchantMayEdit(product.status) || shop.busyId.value !== null || undefined"
              class="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 text-xs leading-none font-medium text-[var(--md-sys-color-on-surface)] transition-colors hover:border-[var(--md-sys-color-primary)] hover:text-[var(--md-sys-color-primary)] disabled:pointer-events-none disabled:opacity-45"
              @click="navigateTo(`/merchant/products/${encodeURIComponent(product.id)}/edit`)"
            >
              <UIcon name="i-lucide-pencil" class="size-3.5 shrink-0" />
              {{ t('merchant.products.editProduct') }}
            </button>

            <md-outlined-button
              v-if="product.status === 'LISTED'"
              :data-testid="`merchant-products-delist-${product.id}`"
              :disabled="shop.busyId.value !== null || undefined"
              @click="applyProductAction(shop.delist(product.id))"
            >
              {{ t('merchant.products.delist') }}
            </md-outlined-button>

            <md-filled-button
              v-else-if="merchantMayList(product.status)"
              :data-testid="`merchant-products-submit-${product.id}`"
              :disabled="!product.skus.some(s => s.active) || shop.busyId.value !== null || undefined"
              @click="applyProductAction(shop.submitForListing(product.id))"
            >
              {{ t('merchant.products.submit') }}
            </md-filled-button>

            <button
              v-if="merchantMayDelete(product.status)"
              type="button"
              :data-testid="`merchant-products-delete-${product.id}`"
              :disabled="shop.busyId.value !== null || undefined"
              class="inline-flex h-9 cursor-pointer items-center gap-1 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3 text-xs leading-none font-medium text-[var(--md-sys-color-error)] transition-colors hover:border-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]/35 disabled:pointer-events-none disabled:opacity-45"
              @click="deletingProduct = product"
            >
              <UIcon name="i-lucide-trash-2" class="size-3.5 shrink-0" />
              {{ t('merchant.products.delete.action') }}
            </button>
          </div>
        </div>

        <p
          v-if="isPlatformDecision(product.status) && product.reviewNote"
          :data-testid="`merchant-products-decision-${product.id}`"
          class="mx-4 mb-3 flex items-start gap-2 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-error-container)] px-4 py-3 text-sm leading-relaxed text-[var(--md-sys-color-on-error-container)] sm:mx-5"
        >
          <UIcon name="i-lucide-alert-triangle" class="mt-0.5 size-4 shrink-0" />
          <span>{{ t('merchant.products.decisionNote', { note: product.reviewNote }) }}</span>
        </p>

        <!-- 多规格商品明细（仅在超过 1 个规格时展开展示，按列严格对齐） -->
        <div
          v-if="product.skus.length > 1"
          class="border-t border-[var(--md-sys-color-outline-variant)]/45 bg-[var(--md-sys-color-surface-container-low)]/50 px-4 py-3 sm:px-5"
        >
          <ul
            class="divide-y divide-[var(--md-sys-color-outline-variant)]/40 overflow-hidden rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface-container-lowest)]"
          >
            <li
              v-for="sku in product.skus"
              :key="sku.id"
              class="grid items-center gap-2.5 px-3.5 py-2 text-sm sm:grid-cols-[minmax(0,1.4fr)_10.5rem_7.5rem_auto]"
              :class="{ 'opacity-60': !sku.active }"
            >
              <div class="flex min-w-0 items-center gap-2.5">
                <OrderLineThumbnail
                  v-if="sku.imageUrl"
                  :src="sku.imageUrl"
                  :alt="sku.displayName"
                  size="sm"
                  fallback-icon="i-lucide-package"
                />
                <span
                  v-else
                  class="size-2 shrink-0 rounded-full"
                  :class="sku.active ? 'bg-[var(--md-custom-color-success)]' : 'bg-[var(--md-sys-color-outline)]'"
                  aria-hidden="true"
                />
                <span class="truncate font-medium text-[var(--md-sys-color-on-surface)]">{{ sku.displayName }}</span>
                <span
                  v-if="sku.skuCode"
                  class="shrink-0 rounded bg-[var(--md-sys-color-surface-container)] px-1.5 py-0.5 font-mono text-[11px] leading-none text-[var(--md-sys-color-on-surface-variant)]"
                >{{ sku.skuCode }}</span>
                <span
                  v-if="!sku.active"
                  class="shrink-0 rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2 py-0.5 text-[11px] leading-none text-[var(--md-sys-color-on-surface-variant)]"
                >{{ t('merchant.products.skuInactive') }}</span>
              </div>

              <span class="font-semibold tabular-nums text-[var(--md-sys-color-primary)]">{{ priceLabel(sku) }}</span>

              <div>
                <span
                  class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs leading-none tabular-nums"
                  :class="sku.stockQuantity === 0
                    ? 'bg-[var(--md-custom-color-warning-container)] font-semibold text-[var(--md-custom-color-on-warning-container)]'
                    : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)]'"
                >{{ stockLabel(sku) }}</span>
              </div>

              <span v-if="!merchant.suspended.value" class="merchant-sku-actions flex items-center justify-end gap-1">
                <md-text-button
                  :data-testid="`merchant-products-quick-sku-${sku.id}`"
                  :disabled="!merchantMayEdit(product.status) || shop.busyId.value !== null || undefined"
                  @click="quickSkuTarget = { product, sku }"
                >
                  {{ t('merchant.products.quickSku.action') }}
                </md-text-button>
                <md-text-button
                  :disabled="shop.busyId.value !== null || undefined"
                  @click="applyProductAction(shop.changeSkuActive(product.id, sku.id, !sku.active))"
                >
                  {{ sku.active ? t('merchant.products.deactivateSku') : t('merchant.products.activateSku') }}
                </md-text-button>
              </span>
            </li>
          </ul>
        </div>
      </li>
    </ul>

    <PaginationBar
      v-if="shop.totalPages.value > 1"
      :current="shop.page.value"
      :total-pages="shop.totalPages.value"
      :total-elements="shop.totalElements.value"
      :disabled="shop.pending.value"
      @change="shop.changePage"
    />

    <MerchantQuickSkuDialog
      :open="quickSkuTarget !== null"
      :product="quickSkuTarget?.product ?? null"
      :sku="quickSkuTarget?.sku ?? null"
      :busy="shop.busyId.value !== null"
      @close="quickSkuTarget = null"
      @save="handleSaveQuickSku"
    />

    <MerchantProductDiscountDialog
      :open="productDiscountProduct !== null"
      :product="productDiscountProduct"
      @close="productDiscountProduct = null"
    />

    <ModalDialog
      :open="deletingProduct !== null"
      data-testid="merchant-products-delete-dialog"
      icon="i-lucide-trash-2"
      :title="t('merchant.products.delete.title')"
      max-width="28rem"
      @close="deletingProduct = null"
    >
      <div v-if="deletingProduct" class="space-y-5">
        <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('merchant.products.delete.confirmHint', { title: deletingProduct.title }) }}
        </p>
        <div class="flex justify-end gap-2">
          <md-outlined-button
            type="button"
            data-testid="merchant-products-delete-cancel"
            :disabled="shop.busyId.value !== null || undefined"
            @click="deletingProduct = null"
          >
            {{ t('common.cancel') }}
          </md-outlined-button>
          <md-filled-button
            type="button"
            class="ui-danger-action"
            data-testid="merchant-products-delete-confirm"
            :disabled="shop.busyId.value !== null || undefined"
            @click="confirmDeleteProduct"
          >
            {{ t('merchant.products.delete.confirm') }}
          </md-filled-button>
        </div>
      </div>
    </ModalDialog>
  </section>
</template>

<style scoped>
.merchant-product-actions {
  --md-filled-button-container-height: 36px;
  --md-filled-button-leading-space: 16px;
  --md-filled-button-trailing-space: 16px;
  --md-filled-button-label-text-size: 0.75rem;
  --md-outlined-button-container-height: 36px;
  --md-outlined-button-leading-space: 16px;
  --md-outlined-button-trailing-space: 16px;
  --md-outlined-button-label-text-size: 0.75rem;
}

.merchant-sku-actions {
  --md-text-button-container-height: 32px;
  --md-text-button-leading-space: 10px;
  --md-text-button-trailing-space: 10px;
  --md-text-button-label-text-size: 0.75rem;
}
</style>
