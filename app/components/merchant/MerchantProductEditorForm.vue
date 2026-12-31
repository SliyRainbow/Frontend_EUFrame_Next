<script setup lang="ts">
/**
 * 商户商品一体化发布与编辑工作台表单组件。
 *
 * 供新建页（/merchant/products/new）与编辑页（/merchant/products/[id]/edit）复用，
 * 聚合基础图文、主图上传/选库、单/多规格定价库存以及底部「保存 / 上架」一步闭环操作栏。
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useI18n } from '#imports'
import StatusBadge, { type StatusTone } from '../ui/StatusBadge.vue'
import ProductCategoryPicker from '../commerce/ProductCategoryPicker.vue'
import ProductAttributeEditor from './ProductAttributeEditor.vue'
import ProductGalleryUploader from './ProductGalleryUploader.vue'
import ProductSkuWorkspaceSection from './ProductSkuWorkspaceSection.vue'
import type { ProductWorkspaceInput } from '../../features/commerce/api/merchantProduct'
import {
  buildProductWorkspacePayload,
  createProductWorkspaceDraft,
  serializeProductWorkspaceDraft,
  switchVariantMode,
  validateProductWorkspaceDraft,
  type ProductVariantMode,
  type ProductWorkspaceDraft
} from '../../features/commerce/model/merchantProductEditor'
import {
  isPlatformDecision,
  merchantMayList,
  PRODUCT_DESCRIPTION_MAX_LENGTH,
  PRODUCT_SUBTITLE_MAX_LENGTH,
  PRODUCT_TITLE_MAX_LENGTH,
  type Product,
  type ProductStatus
} from '../../features/commerce/model/product'
import { textOf } from '../../utils/controlValue'

const ContentRichTextEditor = defineAsyncComponent(() => import('../content/editor/ContentRichTextEditor.vue'))

const props = withDefaults(defineProps<{
  mode: 'create' | 'edit'
  initialProduct?: Product | null
  submitting?: boolean
  requireProductReview?: boolean
}>(), {
  initialProduct: null,
  submitting: false,
  requireProductReview: false
})

const emit = defineEmits<{
  'submit': [payload: ProductWorkspaceInput]
  'cancel': []
  'dirty-change': [dirty: boolean]
}>()

const { t } = useI18n()

const defaultSkuName = computed(() => t('merchant.products.editor.variants.defaultSingleName'))
const draft = ref<ProductWorkspaceDraft>(
  createProductWorkspaceDraft(props.initialProduct, defaultSkuName.value)
)
const baselineSnapshot = ref(serializeProductWorkspaceDraft(draft.value))

const galleryUploading = ref(false)
const skuImageUploading = ref(false)
const descriptionImagesPending = ref(false)

watch(() => props.initialProduct, (nextProduct) => {
  draft.value = createProductWorkspaceDraft(nextProduct, defaultSkuName.value)
  baselineSnapshot.value = serializeProductWorkspaceDraft(draft.value)
  galleryUploading.value = false
  skuImageUploading.value = false
  descriptionImagesPending.value = false
})

const anyUploadPending = computed(() =>
  galleryUploading.value || skuImageUploading.value || descriptionImagesPending.value
)

const isDirty = computed(() =>
  serializeProductWorkspaceDraft(draft.value) !== baselineSnapshot.value || anyUploadPending.value
)

function resetDirty() {
  baselineSnapshot.value = serializeProductWorkspaceDraft(draft.value)
}

watch(isDirty, value => emit('dirty-change', value), { immediate: true })
defineExpose({ isDirty, resetDirty })

const validation = computed(() =>
  validateProductWorkspaceDraft(draft.value, anyUploadPending.value)
)

const showSubmitListingButton = computed(() =>
  props.mode === 'create' || (props.initialProduct != null && merchantMayList(props.initialProduct.status))
)

const showListedReviewNotice = computed(() =>
  props.mode === 'edit' && props.initialProduct?.status === 'LISTED' && props.requireProductReview
)

function statusTone(status: ProductStatus): StatusTone {
  if (status === 'LISTED') return 'success'
  if (status === 'IN_REVIEW') return 'warning'
  if (isPlatformDecision(status)) return 'danger'
  return 'neutral'
}

function handleVariantModeChange(nextMode: ProductVariantMode) {
  switchVariantMode(draft.value, nextMode, defaultSkuName.value)
}

function submitSaveOnly() {
  if (!validation.value.canSaveDraft || props.submitting) return
  emit('submit', buildProductWorkspacePayload(draft.value, defaultSkuName.value, false))
}

function submitAndList() {
  if (!validation.value.canSubmitListing || props.submitting) return
  emit('submit', buildProductWorkspacePayload(draft.value, defaultSkuName.value, true))
}
</script>

<template>
  <form data-testid="merchant-product-editor-form" class="space-y-6 pb-8" @submit.prevent>
    <!-- 驳回原因提醒 -->
    <div
      v-if="initialProduct && isPlatformDecision(initialProduct.status) && initialProduct.reviewNote"
      data-testid="merchant-product-editor-decision-note"
      class="flex items-start gap-2.5 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-error-container)] px-4 py-3.5 text-sm leading-relaxed text-[var(--md-sys-color-on-error-container)]"
    >
      <UIcon name="i-lucide-alert-triangle" class="mt-0.5 size-4 shrink-0" />
      <span>{{ t('merchant.products.decisionNote', { note: initialProduct.reviewNote }) }}</span>
    </div>

    <!-- 在售商品重审说明 -->
    <div
      v-if="showListedReviewNotice"
      data-testid="merchant-product-editor-listed-notice"
      class="flex items-start gap-2.5 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-secondary-container)]/65 px-4 py-3 text-xs leading-relaxed text-[var(--md-sys-color-on-secondary-container)] sm:text-sm"
    >
      <UIcon name="i-lucide-info" class="mt-0.5 size-4 shrink-0" />
      <span>{{ t('merchant.products.editor.listedReviewNotice') }}</span>
    </div>

    <!-- 第一部分：基础信息与商品主图 -->
    <section class="space-y-5 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-lowest)] p-5 sm:p-6">
      <header class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--md-sys-color-outline-variant)]/45 pb-3.5">
        <div>
          <h2 class="flex items-center gap-2 text-base font-bold text-[var(--md-sys-color-on-surface)]">
            <UIcon name="i-lucide-sparkles" class="size-4 text-[var(--md-sys-color-primary)]" />
            {{ t('merchant.products.editor.sections.basicAndMedia') }}
          </h2>
          <p class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('merchant.products.editor.sections.basicAndMediaHint') }}
          </p>
        </div>
        <StatusBadge
          v-if="initialProduct"
          :tone="statusTone(initialProduct.status)"
          :label="t(`merchant.products.status.${initialProduct.status.toLowerCase()}`)"
        />
      </header>

      <div class="grid items-start gap-4 sm:grid-cols-2">
        <md-outlined-text-field
          class="sm:col-span-2"
          data-testid="merchant-products-title"
          :label="t('merchant.products.fields.title')"
          :value="draft.title"
          :disabled="submitting || undefined"
          required
          :maxlength="PRODUCT_TITLE_MAX_LENGTH"
          @input="draft.title = textOf($event)"
        />
        <md-outlined-text-field
          data-testid="merchant-products-subtitle"
          :label="t('merchant.products.fields.subtitle')"
          :value="draft.subtitle"
          :disabled="submitting || undefined"
          :maxlength="PRODUCT_SUBTITLE_MAX_LENGTH"
          @input="draft.subtitle = textOf($event)"
        />
        <ProductCategoryPicker
          v-model="draft.categoryId"
          test-id="merchant-products-category"
        />
      </div>

      <ProductGalleryUploader
        v-model="draft.imageUrls"
        v-model:video-url="draft.videoUrl"
        :product-title="draft.title"
        :disabled="submitting"
        @uploading-change="galleryUploading = $event"
      />
    </section>

    <!-- 第二部分：价格、规格与库存 -->
    <section class="space-y-4 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-lowest)] p-5 sm:p-6">
      <header class="border-b border-[var(--md-sys-color-outline-variant)]/45 pb-3.5">
        <h2 class="flex items-center gap-2 text-base font-bold text-[var(--md-sys-color-on-surface)]">
          <UIcon name="i-lucide-tags" class="size-4 text-[var(--md-sys-color-primary)]" />
          {{ t('merchant.products.editor.sections.pricingAndSkus') }}
        </h2>
        <p class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('merchant.products.editor.sections.pricingAndSkusHint') }}
        </p>
      </header>

      <ProductSkuWorkspaceSection
        :variant-mode="draft.variantMode"
        :single-sku="draft.singleSku"
        :multi-skus="draft.multiSkus"
        :gallery-urls="draft.imageUrls"
        :disabled="submitting"
        :duplicate-sku-code="validation.duplicateSkuCode"
        :invalid-original-amount="validation.invalidOriginalAmount"
        @update:variant-mode="handleVariantModeChange"
        @update:single-sku="draft.singleSku = $event"
        @update:multi-skus="draft.multiSkus = $event"
        @uploading-change="skuImageUploading = $event"
      />
    </section>

    <!-- 第三部分：商品参数与图文详情 -->
    <section class="space-y-5 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-lowest)] p-5 sm:p-6">
      <header class="border-b border-[var(--md-sys-color-outline-variant)]/45 pb-3.5">
        <h2 class="flex items-center gap-2 text-base font-bold text-[var(--md-sys-color-on-surface)]">
          <UIcon name="i-lucide-file-text" class="size-4 text-[var(--md-sys-color-primary)]" />
          {{ t('merchant.products.editor.sections.detailsAndSpecs') }}
        </h2>
        <p class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('merchant.products.editor.sections.detailsAndSpecsHint') }}
        </p>
      </header>

      <ProductAttributeEditor
        v-model="draft.attributes"
        :disabled="submitting"
      />

      <div class="space-y-2 border-t border-[var(--md-sys-color-outline-variant)]/45 pt-4">
        <h3 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          {{ t('merchant.products.fields.description') }}
        </h3>
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('merchant.products.descriptionHint') }}
        </p>
        <ContentRichTextEditor
          v-model="draft.description"
          images="upload"
          :max-length="PRODUCT_DESCRIPTION_MAX_LENGTH"
          :disabled="submitting"
          test-id="merchant-product-description"
          @images-pending="descriptionImagesPending = $event"
        />
        <p
          v-if="anyUploadPending"
          role="status"
          class="text-xs text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ t('merchant.products.descriptionUploadPending') }}
        </p>
        <p
          v-if="draft.description.length > PRODUCT_DESCRIPTION_MAX_LENGTH"
          role="alert"
          class="text-xs text-[var(--md-sys-color-error)]"
        >
          {{ t('merchant.products.descriptionTooLong') }}
        </p>
      </div>
    </section>

    <!-- 底部吸底提交操作栏 -->
    <footer class="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-t-[var(--md-sys-shape-large)] border-t border-x border-[var(--md-sys-color-outline-variant)]/70 bg-[var(--md-sys-color-surface-container-lowest)]/95 px-4 py-2.5 backdrop-blur-md sm:px-5">
      <p
        v-if="showSubmitListingButton && !validation.canSubmitListing"
        class="text-xs text-[var(--md-sys-color-on-surface-variant)]"
      >
        {{ t('merchant.products.editor.variants.incompleteHint') }}
      </p>
      <span v-else class="w-1" />

      <div class="ml-auto flex flex-wrap items-center gap-2.5">
        <md-text-button
          type="button"
          data-testid="merchant-product-editor-cancel"
          :disabled="submitting || undefined"
          @click="emit('cancel')"
        >
          {{ t('common.cancel') }}
        </md-text-button>

        <md-outlined-button
          v-if="showSubmitListingButton"
          type="button"
          data-testid="merchant-products-save-draft"
          :disabled="!validation.canSaveDraft || submitting || undefined"
          @click="submitSaveOnly"
        >
          {{ mode === 'create' || initialProduct?.status === 'DRAFT' ? t('merchant.products.editor.actions.saveDraft') : t('merchant.products.editor.actions.saveChanges') }}
        </md-outlined-button>

        <md-filled-button
          v-if="showSubmitListingButton"
          type="button"
          data-testid="merchant-products-submit-listing"
          :disabled="!validation.canSubmitListing || submitting || undefined"
          @click="submitAndList"
        >
          {{ submitting
            ? t('merchant.products.editor.actions.saving')
            : requireProductReview
              ? t('merchant.products.editor.actions.submitForReview')
              : t('merchant.products.editor.actions.submitListing') }}
        </md-filled-button>

        <md-filled-button
          v-else
          type="button"
          data-testid="merchant-products-product-save"
          :disabled="!validation.canSaveDraft || submitting || undefined"
          @click="submitSaveOnly"
        >
          {{ submitting ? t('merchant.products.editor.actions.saving') : t('merchant.products.editor.actions.saveChanges') }}
        </md-filled-button>
      </div>
    </footer>
  </form>
</template>
