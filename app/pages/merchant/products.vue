<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
/**
 * 商户商品及规格管理页面。
 *
 * 展示后端返回的上架状态，暂停经营时只读；整体编辑保留图册、参数和分类等未修改字段。
 */
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import ProductCategoryPicker from '../../components/commerce/ProductCategoryPicker.vue'
import ModalDialog from '../../components/ui/ModalDialog.vue'
import PaginationBar from '../../components/shared/PaginationBar.vue'
import MerchantProductDiscountDialog from '../../components/merchant/MerchantProductDiscountDialog.vue'
import MerchantSuspendedNotice from '../../components/merchant/MerchantSuspendedNotice.vue'
import ProductMediaEditor from '../../components/merchant/ProductMediaEditor.vue'
import { useMerchantProducts } from '../../composables/commerce/useMerchantProducts'
import { useMerchantWorkspace } from '../../composables/commerce/useMerchantWorkspace'
import { useSeo } from '../../composables/ui/useSeo'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import type { ProductListingInput, SkuInput } from '../../features/commerce/api/merchant-product'
import {
  isPlatformDecision,
  merchantMayEdit,
  merchantMayList,
  PRODUCT_COVER_URL_MAX_LENGTH,
  PRODUCT_SUBTITLE_MAX_LENGTH,
  PRODUCT_TITLE_MAX_LENGTH,
  PRODUCT_DESCRIPTION_MAX_LENGTH,
  SKU_CODE_MAX_LENGTH,
  SKU_IMAGE_URL_MAX_LENGTH,
  SKU_NAME_MAX_LENGTH,
  type Product,
  type ProductAttribute,
  type ProductSku,
  type ProductStatus
} from '../../features/commerce/model/product'

definePageMeta({ layout: 'merchant', middleware: ['merchant'] })

const ContentRichTextEditor = defineAsyncComponent(() => import('../../components/content/editor/ContentRichTextEditor.vue'))

const { t } = useI18n()
const shop = useMerchantProducts()
const merchant = useMerchantWorkspace()
const { sessionKey } = useAuthSession()

/** 正在设商品折扣的商品；null 即对话框关着。 */
const productDiscountProduct = ref<{ id: string; title: string } | null>(null)

/** null 表示不筛选。顺序即商户的日常动线：先看待办，再看在售。 */
const STATUS_FILTERS: (ProductStatus | null)[] =
  [null, 'DRAFT', 'IN_REVIEW', 'LISTED', 'REJECTED', 'DELISTED', 'SUSPENDED']

/** Material Web 的输入事件取值；与站内其它表单页一致。 */
function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

// ---------------------------------------------------------------------------
// 商品表单
// ---------------------------------------------------------------------------

/** 正在编辑的商品；null 表示新建。 */
const editingProduct = ref<Product | null>(null)
const productFormOpen = ref(false)
const descriptionImagesPending = ref(false)
const form = ref({
  title: '',
  subtitle: '',
  description: '',
  coverUrl: '',
  /** null 即「不分类」。 */
  categoryId: null as string | null,
  imageUrls: [] as string[],
  attributes: [] as ProductAttribute[]
})

/** 新建时的空表单；编辑时在此基础上覆盖，避免两处各列一遍字段而漏掉新加的。 */
function emptyForm(): typeof form.value {
  return {
    title: '',
    subtitle: '',
    description: '',
    coverUrl: '',
    categoryId: null,
    imageUrls: [],
    attributes: []
  }
}

const productFormReady = computed(() => Boolean(form.value.title.trim()) && !descriptionImagesPending.value
  && form.value.description.length <= PRODUCT_DESCRIPTION_MAX_LENGTH)

function openCreate() {
  descriptionImagesPending.value = false
  editingProduct.value = null
  form.value = emptyForm()
  productFormOpen.value = true
}

function openEdit(product: Product) {
  descriptionImagesPending.value = false
  editingProduct.value = product
  form.value = {
    ...emptyForm(),
    title: product.title,
    subtitle: product.subtitle ?? '',
    description: product.description ?? '',
    coverUrl: product.coverUrl ?? '',
    // 分类、图册、参数都按整体替换提交，编辑时必须原样带回来——否则"只改个标题"会把它们抹掉。
    // 分类已停用时由选择器提示并改成「不分类」，不把停用分类原样写回去。
    categoryId: product.categoryId,
    // 拷贝而不是直接引用：表单里的增删不该改到列表上那件商品的数据。
    imageUrls: [...product.imageUrls],
    attributes: product.attributes.map((attribute) => ({ ...attribute }))
  }
  productFormOpen.value = true
}

function toListingInput(): ProductListingInput {
  return {
    title: form.value.title.trim(),
    subtitle: form.value.subtitle.trim() || null,
    description: form.value.description.trim() || null,
    coverUrl: form.value.coverUrl.trim() || null,
    categoryId: form.value.categoryId,
    // 空行是商户点了"添加"还没填的占位，提交前剔掉——后端会以业务错误拒绝空值，
    // 让一个没填完的占位行阻断整次保存，商户只会看到一条摸不着头脑的报错。
    imageUrls: form.value.imageUrls.map((url) => url.trim()).filter(Boolean),
    attributes: form.value.attributes
      .map((attribute) => ({ name: attribute.name.trim(), value: attribute.value.trim() }))
      .filter((attribute) => attribute.name && attribute.value)
  }
}

async function saveProduct() {
  if (!productFormReady.value) return
  const target = editingProduct.value
  const editing = form.value
  try {
    const saved = target ? await shop.editListing(target.id, toListingInput()) : await shop.createDraft(toListingInput())
    if (saved && form.value === editing) productFormOpen.value = false
  } catch { /* The API error hook reports failure; keep the form for retry. */ }
}

// ---------------------------------------------------------------------------
// 规格表单
// ---------------------------------------------------------------------------

const skuOwner = ref<Product | null>(null)
const editingSku = ref<ProductSku | null>(null)
const skuFormOpen = ref(false)
const skuForm = ref({
  skuCode: '',
  displayName: '',
  imageUrl: '',
  priceAmount: '',
  pricePoints: '',
  originalAmount: '',
  stockQuantity: '',
  position: 0
})

/** 与后端同口径：至少要有一个价格；库存必填——商户卖的都是实物，没有不限量的规格。 */
const skuFormReady = computed(() =>
  Boolean(skuForm.value.displayName.trim())
  && (Boolean(skuForm.value.priceAmount.trim()) || Boolean(skuForm.value.pricePoints.trim()))
  && Boolean(skuForm.value.stockQuantity.trim()))

function openSkuForm(product: Product, sku: ProductSku | null) {
  skuOwner.value = product
  editingSku.value = sku
  skuForm.value = {
    skuCode: sku?.skuCode ?? '',
    displayName: sku?.displayName ?? '',
    imageUrl: sku?.imageUrl ?? '',
    priceAmount: sku?.priceAmount ?? '',
    pricePoints: sku?.pricePoints == null ? '' : String(sku.pricePoints),
    originalAmount: sku?.originalAmount ?? '',
    stockQuantity: sku?.stockQuantity == null ? '' : String(sku.stockQuantity),
    position: sku?.position ?? product.skus.length
  }
  skuFormOpen.value = true
}

/** 空串一律送 null 而不是 0/""：后端用 null 表达"不支持该支付方式"。 */
function optionalText(value: string): string | null {
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

function optionalNumber(value: string): number | null {
  const trimmed = value.trim()
  return trimmed ? Number(trimmed) : null
}

async function saveSku() {
  const product = skuOwner.value
  if (!product || !skuFormReady.value) return
  const input: SkuInput = {
    skuId: editingSku.value?.id ?? null,
    skuCode: optionalText(skuForm.value.skuCode),
    displayName: skuForm.value.displayName.trim(),
    imageUrl: optionalText(skuForm.value.imageUrl),
    priceAmount: optionalText(skuForm.value.priceAmount),
    pricePoints: optionalNumber(skuForm.value.pricePoints),
    originalAmount: optionalText(skuForm.value.originalAmount),
    stockQuantity: optionalNumber(skuForm.value.stockQuantity),
    position: skuForm.value.position
  }
  const editing = skuForm.value
  try {
    const saved = await shop.saveSku(product.id, input)
    if (saved && skuForm.value === editing) skuFormOpen.value = false
  } catch { /* Keep the specification form for retry. */ }
}

async function applyProductAction(action: Promise<unknown>) {
  try { await action } catch { /* The API error hook owns the notice. */ }
}

watch(sessionKey, () => {
  productFormOpen.value = skuFormOpen.value = false
  editingProduct.value = skuOwner.value = null
  editingSku.value = null
  productDiscountProduct.value = null
  form.value = emptyForm()
  skuForm.value = { skuCode: '', displayName: '', imageUrl: '', priceAmount: '', pricePoints: '',
    originalAmount: '', stockQuantity: '', position: 0 }
}, { flush: 'sync' })

// ---------------------------------------------------------------------------

/** 状态徽标的语气：在售用主色，平台处置用错误色，其余中性。 */
function statusTone(status: ProductStatus): string {
  if (status === 'LISTED') {
    return 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
  }
  if (isPlatformDecision(status)) {
    return 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
  }
  return 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'
}

function priceLabel(sku: ProductSku): string {
  const parts: string[] = []
  if (sku.acceptsMoney) parts.push(t('merchant.products.money', { amount: sku.priceAmount }))
  if (sku.acceptsPoints) parts.push(t('merchant.products.points', { points: sku.pricePoints }))
  // 两者都有时是"或"关系：买家二选一，不是加总
  return parts.join(t('merchant.products.priceSeparator'))
}

function stockLabel(sku: ProductSku): string {
  return sku.stockQuantity == null
    ? t('merchant.products.unlimitedStock')
    : t('merchant.products.stock', { count: sku.stockQuantity })
}

onMounted(() => { void shop.refresh() })

useSeo({ title: () => t('merchant.products.title'), description: () => t('merchant.products.description') })
</script>

<template>
  <section data-testid="merchant-products-page" class="space-y-5">
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div class="space-y-1.5">
        <h1 class="text-xl font-bold text-[var(--md-sys-color-on-surface)]">{{ t('merchant.products.title') }}</h1>
        <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('merchant.products.description') }}
        </p>
      </div>
      <md-filled-button v-if="!merchant.suspended.value" data-testid="merchant-products-create" @click="openCreate">
        {{ t('merchant.products.create') }}
      </md-filled-button>
    </header>

    <MerchantSuspendedNotice />

    <div class="flex flex-wrap gap-2">
      <md-filter-chip
        v-for="filter in STATUS_FILTERS"
        :key="filter ?? 'all'"
        :data-testid="`merchant-products-filter-${(filter ?? 'all').toLowerCase()}`"
        :label="filter ? t(`merchant.products.status.${filter.toLowerCase()}`) : t('merchant.products.status.all')"
        :selected="shop.status.value === filter || undefined"
        @click="shop.switchStatus(filter)"
      />
    </div>

    <!--
      首屏骨架：判据是「还没加载完」而不是「正在加载」。SSR 阶段 onMounted 尚未执行、
      pending 还是 false，用 pending 判会让首屏直接渲染成空态。与 account/merchant.vue 一致。
    -->
    <LoadErrorState v-if="shop.loadFailed.value" data-testid="merchant-products-error" :message="t('common.loadFailed')" :pending="shop.pending.value || undefined" @retry="shop.refresh" />

    <div v-if="!shop.loaded.value && !shop.loadFailed.value" class="space-y-3" aria-hidden="true">
      <div v-for="n in 3" :key="n" class="ef-shimmer h-40 w-full rounded-[var(--md-sys-shape-extra-large)]" />
    </div>

    <p
      v-else-if="shop.isEmpty.value"
      data-testid="merchant-products-empty"
      class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-8 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]"
    >
      {{ t('merchant.products.empty') }}
    </p>

    <ul v-else class="space-y-4">
      <li
        v-for="product in shop.products.value"
        :key="product.id"
        :data-testid="`merchant-products-product-${product.id}`"
        class="space-y-4 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5"
      >
        <div class="flex flex-wrap items-start gap-4">
          <img
            v-if="product.coverUrl"
            loading="lazy"
            decoding="async"
            :src="product.coverUrl"
            :alt="product.title"
            class="size-20 shrink-0 rounded-[var(--md-sys-shape-medium)] object-cover"
          >
          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-base font-semibold text-[var(--md-sys-color-on-surface)]">{{ product.title }}</h2>
              <span class="rounded-full px-2.5 py-0.5 text-xs font-medium" :class="statusTone(product.status)">
                {{ t(`merchant.products.status.${product.status.toLowerCase()}`) }}
              </span>
            </div>
            <p v-if="product.subtitle" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
              {{ product.subtitle }}
            </p>
          </div>
        </div>

        <!-- 平台处置的理由要显著展示：商户看不到理由就只能反复盲目重交 -->
        <p
          v-if="isPlatformDecision(product.status) && product.reviewNote"
          :data-testid="`merchant-products-decision-${product.id}`"
          class="rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-error-container)] px-4 py-3 text-sm leading-relaxed text-[var(--md-sys-color-on-error-container)]"
        >
          {{ t('merchant.products.decisionNote', { note: product.reviewNote }) }}
        </p>

        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-medium text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('merchant.products.skus') }}
            </h3>
            <md-text-button
              v-if="!merchant.suspended.value"
              :data-testid="`merchant-products-add-sku-${product.id}`"
              :disabled="!merchantMayEdit(product.status) || undefined"
              @click="openSkuForm(product, null)"
            >
              {{ t('merchant.products.addSku') }}
            </md-text-button>
          </div>

          <p v-if="!product.skus.length" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('merchant.products.noSku') }}
          </p>
          <ul v-else class="divide-y divide-[var(--md-sys-color-outline-variant)]">
            <li
              v-for="sku in product.skus"
              :key="sku.id"
              class="flex flex-wrap items-center gap-x-4 gap-y-1 py-2"
              :class="{ 'opacity-55': !sku.active }"
            >
              <span class="font-medium text-[var(--md-sys-color-on-surface)]">{{ sku.displayName }}</span>
              <span class="text-sm text-[var(--md-sys-color-primary)]">{{ priceLabel(sku) }}</span>
              <span class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ stockLabel(sku) }}</span>
              <span v-if="!merchant.suspended.value" class="ml-auto flex items-center gap-1">
                <md-text-button
                  :disabled="shop.busyId.value !== null || undefined"
                  @click="openSkuForm(product, sku)"
                >
                  {{ t('merchant.products.edit') }}
                </md-text-button>
                <md-text-button
                  :disabled="shop.busyId.value !== null || undefined"
                  @click="applyProductAction(shop.changeSkuActive(product.id, sku.id, !sku.active))"
                >
                  {{ sku.active ? t('merchant.products.deactivateSku') : t('merchant.products.activateSku') }}
                </md-text-button>
                <md-text-button
                  :disabled="shop.busyId.value !== null || !merchantMayEdit(product.status) || undefined"
                  @click="applyProductAction(shop.removeSku(product.id, sku.id))"
                >
                  {{ t('merchant.products.deleteSku') }}
                </md-text-button>
              </span>
            </li>
          </ul>
        </div>

        <div v-if="!merchant.suspended.value" class="flex flex-wrap justify-end gap-2">
          <md-text-button
            :data-testid="`merchant-products-product-discount-${product.id}`"
            @click="productDiscountProduct = { id: product.id, title: product.title }"
          >
            {{ t('merchant.products.productDiscount') }}
          </md-text-button>
          <md-text-button
            :data-testid="`merchant-products-edit-${product.id}`"
            :disabled="!merchantMayEdit(product.status) || shop.busyId.value !== null || undefined"
            @click="openEdit(product)"
          >
            {{ t('merchant.products.edit') }}
          </md-text-button>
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

    <MerchantProductDiscountDialog :product="productDiscountProduct" @close="productDiscountProduct = null" />

    <!-- 商品表单 -->
    <ModalDialog
      :open="productFormOpen"
      max-width="56rem"
      :title="editingProduct ? t('merchant.products.editTitle') : t('merchant.products.createTitle')"
      data-testid="merchant-products-product-dialog"
      @close="productFormOpen = false"
    >
      <div class="space-y-4">
        <md-outlined-text-field
          class="w-full"
          data-testid="merchant-products-title"
          :label="t('merchant.products.fields.title')"
          :value="form.title"
          required
          :maxlength="PRODUCT_TITLE_MAX_LENGTH"
          @input="form.title = valueFromEvent($event)"
        />
        <md-outlined-text-field
          class="w-full"
          :label="t('merchant.products.fields.subtitle')"
          :value="form.subtitle"
          :maxlength="PRODUCT_SUBTITLE_MAX_LENGTH"
          @input="form.subtitle = valueFromEvent($event)"
        />
        <ProductCategoryPicker v-model="form.categoryId" test-id="merchant-products-category" />
        <md-outlined-text-field
          class="w-full"
          :label="t('merchant.products.fields.coverUrl')"
          :value="form.coverUrl"
          :maxlength="PRODUCT_COVER_URL_MAX_LENGTH"
          @input="form.coverUrl = valueFromEvent($event)"
        />
        <ProductMediaEditor
          v-model:image-urls="form.imageUrls"
          v-model:attributes="form.attributes"
        />
        <section class="space-y-2" aria-labelledby="product-description-label">
          <h3 id="product-description-label" class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ t('merchant.products.fields.description') }}</h3>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('merchant.products.descriptionHint') }}</p>
          <ContentRichTextEditor
            v-if="productFormOpen"
            v-model="form.description"
            images="upload"
            :max-length="PRODUCT_DESCRIPTION_MAX_LENGTH"
            :disabled="shop.creating.value || shop.busyId.value !== null"
            test-id="merchant-product-description"
            @images-pending="descriptionImagesPending = $event"
          />
          <p v-if="descriptionImagesPending" role="status" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('merchant.products.descriptionUploadPending') }}</p>
          <p v-if="form.description.length > PRODUCT_DESCRIPTION_MAX_LENGTH" role="alert" class="text-xs text-[var(--md-sys-color-error)]">{{ t('merchant.products.descriptionTooLong') }}</p>
        </section>
      </div>
      <template #actions>
        <md-text-button @click="productFormOpen = false">{{ t('common.cancel') }}</md-text-button>
        <md-filled-button
          data-testid="merchant-products-product-save"
          :disabled="!productFormReady || shop.creating.value || shop.busyId.value !== null || undefined"
          @click="saveProduct"
        >
          {{ t('common.save') }}
        </md-filled-button>
      </template>
    </ModalDialog>

    <!-- 规格表单 -->
    <ModalDialog
      :open="skuFormOpen"
      max-width="34rem"
      :title="editingSku ? t('merchant.products.editSkuTitle') : t('merchant.products.addSkuTitle')"
      data-testid="merchant-products-sku-dialog"
      @close="skuFormOpen = false"
    >
      <div class="space-y-4">
        <md-outlined-text-field
          class="w-full"
          data-testid="merchant-products-sku-name"
          :label="t('merchant.products.fields.skuName')"
          :value="skuForm.displayName"
          required
          :maxlength="SKU_NAME_MAX_LENGTH"
          @input="skuForm.displayName = valueFromEvent($event)"
        />
        <md-outlined-text-field
          class="w-full"
          :label="t('merchant.products.fields.skuCode')"
          :supporting-text="t('merchant.products.fields.skuCodeHint')"
          :value="skuForm.skuCode"
          :maxlength="SKU_CODE_MAX_LENGTH"
          @input="skuForm.skuCode = valueFromEvent($event)"
        />
        <!-- 两个价格至少填一个：填哪个就支持哪种支付方式，后端据此判定，前端不另设开关。
             价格必须大于 0：0 元的单付不了，后端会拒 -->
        <p class="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('merchant.products.fields.priceHint') }}
        </p>
        <div class="grid gap-4 sm:grid-cols-2">
          <md-outlined-text-field
            data-testid="merchant-products-sku-money"
            :label="t('merchant.products.fields.priceAmount')"
            :value="skuForm.priceAmount"
            type="number"
            step="0.01"
            min="0.01"
            @input="skuForm.priceAmount = valueFromEvent($event)"
          />
          <md-outlined-text-field
            data-testid="merchant-products-sku-points"
            :label="t('merchant.products.fields.pricePoints')"
            :value="skuForm.pricePoints"
            type="number"
            step="1"
            min="1"
            @input="skuForm.pricePoints = valueFromEvent($event)"
          />
        </div>
        <md-outlined-text-field
          class="w-full"
          :label="t('merchant.products.fields.originalAmount')"
          :supporting-text="t('merchant.products.fields.originalAmountHint')"
          :value="skuForm.originalAmount"
          type="number"
          step="0.01"
          min="0"
          @input="skuForm.originalAmount = valueFromEvent($event)"
        />
        <!-- 规格图选填：买家选规格时展示；没图的规格在详情页回退到商品封面 -->
        <md-outlined-text-field
          class="w-full"
          data-testid="merchant-products-sku-image"
          :label="t('merchant.products.fields.skuImage')"
          :supporting-text="t('merchant.products.fields.skuImageHint')"
          :value="skuForm.imageUrl"
          :maxlength="SKU_IMAGE_URL_MAX_LENGTH"
          @input="skuForm.imageUrl = valueFromEvent($event)"
        />
        <md-outlined-text-field
          class="w-full"
          data-testid="merchant-products-sku-stock"
          :label="t('merchant.products.fields.stockQuantity')"
          :value="skuForm.stockQuantity"
          type="number"
          step="1"
          min="0"
          required
          @input="skuForm.stockQuantity = valueFromEvent($event)"
        />
      </div>
      <template #actions>
        <md-text-button @click="skuFormOpen = false">{{ t('common.cancel') }}</md-text-button>
        <md-filled-button
          data-testid="merchant-products-sku-save"
          :disabled="!skuFormReady || shop.busyId.value !== null || undefined"
          @click="saveSku"
        >
          {{ t('common.save') }}
        </md-filled-button>
      </template>
    </ModalDialog>
  </section>
</template>
