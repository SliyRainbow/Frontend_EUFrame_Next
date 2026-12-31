<script setup lang="ts">
/**
 * 商品价格、规格与库存工作台分区。
 *
 * 对齐淘宝千牛与京东京麦规格编辑范式：
 * - 单规格模式：直接填写售价与库存，底层自动映射单条规格；
 * - 多规格模式：内联表格统一维护多款式图片、价格、库存、编码及在售状态，并支持一键批量填充。
 */
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import SkuImagePicker from './SkuImagePicker.vue'
import {
  createEmptySkuRow,
  type ProductVariantMode,
  type SkuDraftRow
} from '../../features/commerce/model/merchantProductEditor'
import {
  PRODUCT_MAX_SKUS,
  SKU_CODE_MAX_LENGTH,
  SKU_NAME_MAX_LENGTH
} from '../../features/commerce/model/product'
import { textOf } from '../../utils/controlValue'
import { useRadiogroup } from '../../composables/ui/useRadiogroup'

const props = withDefaults(defineProps<{
  variantMode: ProductVariantMode
  singleSku: SkuDraftRow
  multiSkus: SkuDraftRow[]
  galleryUrls: readonly string[]
  disabled?: boolean
  duplicateSkuCode?: string | null
  invalidOriginalAmount?: boolean
}>(), {
  disabled: false,
  duplicateSkuCode: null,
  invalidOriginalAmount: false
})

const emit = defineEmits<{
  'update:variantMode': [mode: ProductVariantMode]
  'update:singleSku': [value: SkuDraftRow]
  'update:multiSkus': [value: SkuDraftRow[]]
  'uploading-change': [uploading: boolean]
}>()

const { t } = useI18n()

const VARIANT_MODES: readonly ProductVariantMode[] = ['SINGLE', 'MULTIPLE']
const {
  radiogroupRef: variantModeRadiogroupRef,
  radiogroupAttrs: variantModeRadiogroupAttrs,
  optionAttrs: variantModeOptionAttrs,
  onKeydown: onVariantModeKeydown
} = useRadiogroup<ProductVariantMode>({
  keys: VARIANT_MODES,
  activeKey: () => props.variantMode,
  isDisabled: () => props.disabled,
  onSelect: (mode) => {
    if (!props.disabled) emit('update:variantMode', mode)
  }
})

const batchPriceAmount = ref<string | number>('')
const batchPricePoints = ref<string | number>('')
const batchStock = ref<string | number>('')
const activeSkuUploads = ref(0)

const canAddSku = computed(() => !props.disabled && props.multiSkus.length < PRODUCT_MAX_SKUS)

function patchSingle(patch: Partial<SkuDraftRow>) {
  emit('update:singleSku', { ...props.singleSku, ...patch })
}

function patchMultiRow(index: number, patch: Partial<SkuDraftRow>) {
  emit('update:multiSkus', props.multiSkus.map((row, idx) => (idx === index ? { ...row, ...patch } : row)))
}

function addMultiRow() {
  if (!canAddSku.value) return
  emit('update:multiSkus', [...props.multiSkus, createEmptySkuRow('')])
}

function moveMultiRow(index: number, delta: -1 | 1) {
  const target = index + delta
  if (props.disabled || target < 0 || target >= props.multiSkus.length) return
  const next = [...props.multiSkus]
  const current = next[index]!
  next[index] = next[target]!
  next[target] = current
  emit('update:multiSkus', next)
}

function removeMultiRow(index: number) {
  if (props.disabled) return
  if (props.multiSkus.length <= 1) {
    emit('update:multiSkus', [createEmptySkuRow('')])
    return
  }
  emit('update:multiSkus', props.multiSkus.filter((_, idx) => idx !== index))
}

function applyBatchFill() {
  if (props.disabled) return
  const amount = String(batchPriceAmount.value ?? '').trim()
  const points = String(batchPricePoints.value ?? '').trim()
  const stock = String(batchStock.value ?? '').trim()
  if (!amount && !points && !stock) return

  emit('update:multiSkus', props.multiSkus.map(row => ({
    ...row,
    ...(amount ? { priceAmount: amount } : {}),
    ...(points ? { pricePoints: points } : {}),
    ...(stock ? { stockQuantity: stock } : {})
  })))
}

function onRowUploadChange(uploading: boolean) {
  activeSkuUploads.value = Math.max(0, activeSkuUploads.value + (uploading ? 1 : -1))
  emit('uploading-change', activeSkuUploads.value > 0)
}
</script>

<template>
  <div data-testid="product-sku-workspace" class="space-y-4">
    <!-- 单规格 / 多规格切换器 -->
    <div ref="variantModeRadiogroupRef" v-bind="variantModeRadiogroupAttrs" class="grid gap-2.5 sm:grid-cols-2" :aria-label="t('merchant.products.skus')" @keydown="onVariantModeKeydown">
      <button
        type="button"
        v-bind="variantModeOptionAttrs('SINGLE')"
        data-testid="product-variant-mode-single"
        :disabled="disabled || undefined"
        class="flex cursor-pointer items-center gap-3 rounded-[var(--md-sys-shape-medium)] border p-3.5 text-left transition-colors disabled:pointer-events-none disabled:opacity-50"
        :class="variantMode === 'SINGLE'
          ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/30'
          : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] hover:bg-[var(--md-sys-color-surface-container-low)]'"
        @click="emit('update:variantMode', 'SINGLE')"
      >
        <span
          class="grid size-9 shrink-0 place-items-center rounded-full"
          :class="variantMode === 'SINGLE'
            ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
            : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)]'"
        >
          <UIcon name="i-lucide-package-check" class="size-4" />
        </span>
        <div class="min-w-0">
          <p class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
            {{ t('merchant.products.editor.variants.singleMode') }}
          </p>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('merchant.products.editor.variants.singleModeDesc') }}
          </p>
        </div>
      </button>

      <button
        type="button"
        v-bind="variantModeOptionAttrs('MULTIPLE')"
        data-testid="product-variant-mode-multiple"
        :disabled="disabled || undefined"
        class="flex cursor-pointer items-center gap-3 rounded-[var(--md-sys-shape-medium)] border p-3.5 text-left transition-colors disabled:pointer-events-none disabled:opacity-50"
        :class="variantMode === 'MULTIPLE'
          ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/30'
          : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] hover:bg-[var(--md-sys-color-surface-container-low)]'"
        @click="emit('update:variantMode', 'MULTIPLE')"
      >
        <span
          class="grid size-9 shrink-0 place-items-center rounded-full"
          :class="variantMode === 'MULTIPLE'
            ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
            : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)]'"
        >
          <UIcon name="i-lucide-layers" class="size-4" />
        </span>
        <div class="min-w-0">
          <p class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
            {{ t('merchant.products.editor.variants.multipleMode') }}
          </p>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('merchant.products.editor.variants.multipleModeDesc') }}
          </p>
        </div>
      </button>
    </div>

    <p class="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
      {{ t('merchant.products.fields.priceHint') }}
    </p>

    <!-- 单规格表单 -->
    <div v-if="variantMode === 'SINGLE'" data-testid="product-single-sku-panel" class="space-y-4">
      <div class="grid items-start gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <md-outlined-text-field
          data-testid="product-single-price-amount"
          :label="t('merchant.products.fields.priceAmount')"
          :value="singleSku.priceAmount"
          :disabled="disabled || undefined"
          type="number"
          step="0.01"
          min="0.01"
          @input="patchSingle({ priceAmount: textOf($event) })"
        />
        <md-outlined-text-field
          data-testid="product-single-price-points"
          :label="t('merchant.products.fields.pricePoints')"
          :value="singleSku.pricePoints"
          :disabled="disabled || undefined"
          type="number"
          step="1"
          min="1"
          @input="patchSingle({ pricePoints: textOf($event) })"
        />
        <md-outlined-text-field
          data-testid="product-single-original-amount"
          :label="t('merchant.products.fields.originalAmount')"
          :value="singleSku.originalAmount"
          :disabled="disabled || undefined"
          type="number"
          step="0.01"
          min="0.01"
          @input="patchSingle({ originalAmount: textOf($event) })"
        />
        <md-outlined-text-field
          data-testid="product-single-stock"
          :label="t('merchant.products.fields.stockQuantity')"
          :value="singleSku.stockQuantity"
          :disabled="disabled || undefined"
          type="number"
          step="1"
          min="0"
          required
          @input="patchSingle({ stockQuantity: textOf($event) })"
        />
      </div>

      <div class="grid items-start gap-3.5 sm:grid-cols-2">
        <md-outlined-text-field
          data-testid="product-single-sku-name"
          :label="t('merchant.products.editor.variants.singleSkuNameLabel')"
          :supporting-text="t('merchant.products.editor.variants.singleSkuNameHint')"
          :value="singleSku.displayName"
          :disabled="disabled || undefined"
          :maxlength="SKU_NAME_MAX_LENGTH"
          @input="patchSingle({ displayName: textOf($event) })"
        />
        <md-outlined-text-field
          data-testid="product-single-sku-code"
          :label="t('merchant.products.fields.skuCode')"
          :supporting-text="t('merchant.products.fields.skuCodeHint')"
          :value="singleSku.skuCode"
          :disabled="disabled || undefined"
          :maxlength="SKU_CODE_MAX_LENGTH"
          @input="patchSingle({ skuCode: textOf($event) })"
        />
      </div>
    </div>

    <!-- 多规格表格 -->
    <div v-else data-testid="product-multi-sku-panel" class="space-y-3.5">
      <div
        v-if="multiSkus.length >= 2 && !disabled"
        data-testid="product-sku-batch-bar"
        class="flex flex-wrap items-center gap-2.5 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container-low)] px-3.5 py-2.5"
      >
        <span class="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('merchant.products.editor.variants.batchTitle') }}
        </span>
        <input
          v-model="batchPriceAmount"
          type="number"
          step="0.01"
          min="0.01"
          :aria-label="t('merchant.products.editor.variants.batchPriceAmount')"
          :placeholder="t('merchant.products.editor.variants.batchPriceAmount')"
          data-testid="product-sku-batch-amount"
          class="h-8 w-28 rounded-[var(--md-sys-shape-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-2.5 text-xs text-[var(--md-sys-color-on-surface)] outline-none focus:border-[var(--md-sys-color-primary)]"
        >
        <input
          v-model="batchPricePoints"
          type="number"
          step="1"
          min="1"
          :aria-label="t('merchant.products.editor.variants.batchPricePoints')"
          :placeholder="t('merchant.products.editor.variants.batchPricePoints')"
          data-testid="product-sku-batch-points"
          class="h-8 w-28 rounded-[var(--md-sys-shape-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-2.5 text-xs text-[var(--md-sys-color-on-surface)] outline-none focus:border-[var(--md-sys-color-primary)]"
        >
        <input
          v-model="batchStock"
          type="number"
          step="1"
          min="0"
          :aria-label="t('merchant.products.editor.variants.batchStock')"
          :placeholder="t('merchant.products.editor.variants.batchStock')"
          data-testid="product-sku-batch-stock"
          class="h-8 w-24 rounded-[var(--md-sys-shape-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-2.5 text-xs text-[var(--md-sys-color-on-surface)] outline-none focus:border-[var(--md-sys-color-primary)]"
        >
        <button
          type="button"
          data-testid="product-sku-batch-apply"
          class="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-[var(--md-sys-color-secondary-container)] px-3 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)] transition-opacity hover:opacity-90"
          @click="applyBatchFill"
        >
          {{ t('merchant.products.editor.variants.batchApply') }}
        </button>
      </div>

      <div class="space-y-3">
        <div
          v-for="(row, index) in multiSkus"
          :key="row.localKey"
          :data-testid="`product-sku-row-${index}`"
          class="rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container-lowest)] p-3.5 transition-opacity"
          :class="{ 'opacity-65': !row.active }"
        >
          <div class="flex flex-wrap items-start gap-3">
            <SkuImagePicker
              :model-value="row.imageUrl"
              :gallery-urls="galleryUrls"
              :disabled="disabled"
              :test-id="`product-sku-image-${index}`"
              @update:model-value="patchMultiRow(index, { imageUrl: $event })"
              @uploading-change="onRowUploadChange"
            />

            <div class="grid min-w-0 flex-1 items-start gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
              <md-outlined-text-field
                class="sm:col-span-2 lg:col-span-2"
                :data-testid="`product-sku-name-${index}`"
                :label="t('merchant.products.fields.skuName')"
                :value="row.displayName"
                :disabled="disabled || undefined"
                :maxlength="SKU_NAME_MAX_LENGTH"
                required
                @input="patchMultiRow(index, { displayName: textOf($event) })"
              />
              <md-outlined-text-field
                :data-testid="`product-sku-amount-${index}`"
                :label="t('merchant.products.fields.priceAmount')"
                :value="row.priceAmount"
                :disabled="disabled || undefined"
                type="number"
                step="0.01"
                min="0.01"
                @input="patchMultiRow(index, { priceAmount: textOf($event) })"
              />
              <md-outlined-text-field
                :data-testid="`product-sku-points-${index}`"
                :label="t('merchant.products.fields.pricePoints')"
                :value="row.pricePoints"
                :disabled="disabled || undefined"
                type="number"
                step="1"
                min="1"
                @input="patchMultiRow(index, { pricePoints: textOf($event) })"
              />
              <md-outlined-text-field
                :data-testid="`product-sku-original-${index}`"
                :label="t('merchant.products.fields.originalAmount')"
                :value="row.originalAmount"
                :disabled="disabled || undefined"
                type="number"
                step="0.01"
                min="0.01"
                @input="patchMultiRow(index, { originalAmount: textOf($event) })"
              />
              <md-outlined-text-field
                :data-testid="`product-sku-stock-${index}`"
                :label="t('merchant.products.fields.stockQuantity')"
                :value="row.stockQuantity"
                :disabled="disabled || undefined"
                type="number"
                step="1"
                min="0"
                required
                @input="patchMultiRow(index, { stockQuantity: textOf($event) })"
              />
            </div>
          </div>

          <div class="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--md-sys-color-outline-variant)]/40 pt-2.5">
            <input
              :value="row.skuCode"
              :disabled="disabled || undefined"
              :maxlength="SKU_CODE_MAX_LENGTH"
              :aria-label="t('merchant.products.fields.skuCode')"
              :placeholder="t('merchant.products.fields.skuCode')"
              :data-testid="`product-sku-code-${index}`"
              class="h-8 w-44 rounded-[var(--md-sys-shape-small)] border border-[var(--md-sys-color-outline-variant)]/75 bg-transparent px-2.5 font-mono text-xs text-[var(--md-sys-color-on-surface)] outline-none focus:border-[var(--md-sys-color-primary)]"
              @input="patchMultiRow(index, { skuCode: ($event.target as HTMLInputElement).value })"
            >

            <div v-if="!disabled" class="flex items-center gap-1.5">
              <button
                type="button"
                :data-testid="`product-sku-active-${index}`"
                class="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-medium transition-colors"
                :class="row.active
                  ? 'bg-[var(--md-custom-color-success-container)]/65 text-[var(--md-custom-color-on-success-container)]'
                  : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]'"
                @click="patchMultiRow(index, { active: !row.active })"
              >
                <span class="size-1.5 rounded-full" :class="row.active ? 'bg-[var(--md-custom-color-success)]' : 'bg-[var(--md-sys-color-outline)]'" />
                {{ row.active ? t('merchant.products.editor.variants.activeLabel') : t('merchant.products.editor.variants.inactiveLabel') }}
              </button>

              <md-icon-button
                type="button"
                :disabled="index === 0 || undefined"
                :aria-label="t('merchant.products.media.moveUp')"
                @click="moveMultiRow(index, -1)"
              >
                <UIcon name="i-lucide-arrow-up" class="size-4" />
              </md-icon-button>
              <md-icon-button
                type="button"
                :disabled="index === multiSkus.length - 1 || undefined"
                :aria-label="t('merchant.products.media.moveDown')"
                @click="moveMultiRow(index, 1)"
              >
                <UIcon name="i-lucide-arrow-down" class="size-4" />
              </md-icon-button>
              <md-icon-button
                type="button"
                :data-testid="`product-sku-remove-${index}`"
                :aria-label="t('merchant.products.deleteSku')"
                @click="removeMultiRow(index)"
              >
                <UIcon name="i-lucide-trash-2" class="size-4" />
              </md-icon-button>
            </div>
          </div>
        </div>
      </div>

      <md-outlined-button
        type="button"
        data-testid="product-sku-add-row"
        :disabled="!canAddSku || undefined"
        @click="addMultiRow"
      >
        <UIcon slot="icon" name="i-lucide-plus" class="size-4" />
        {{ t('merchant.products.editor.variants.addVariant') }}
      </md-outlined-button>
    </div>

    <p
      v-if="duplicateSkuCode"
      role="alert"
      data-testid="product-sku-duplicate-code"
      class="text-xs text-[var(--md-sys-color-error)]"
    >
      {{ t('merchant.products.editor.variants.duplicateCodeError', { code: duplicateSkuCode }) }}
    </p>
    <p
      v-if="invalidOriginalAmount"
      role="alert"
      data-testid="product-sku-invalid-original"
      class="text-xs text-[var(--md-sys-color-error)]"
    >
      {{ t('merchant.products.editor.variants.originalAmountError') }}
    </p>
  </div>
</template>
