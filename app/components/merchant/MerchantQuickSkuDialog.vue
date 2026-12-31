<script setup lang="ts">
/**
 * 商品列表页快捷调价与补货对话框。
 *
 * 用于日常经营中快速修改单条规格的售价与库存数量，无需进入完整图文工作台，也不会触发在售商品重审。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import type { SkuInput } from '../../features/commerce/api/merchantProduct'
import type { Product, ProductSku } from '../../features/commerce/model/product'

const props = defineProps<{
  product: Product | null
  sku: ProductSku | null
  busy?: boolean
}>()

const emit = defineEmits<{
  close: []
  save: [productId: string, input: SkuInput]
}>()

const { t } = useI18n()

const priceAmount = ref('')
const pricePoints = ref('')
const originalAmount = ref('')
const stockQuantity = ref('')

watch(() => [props.product?.id, props.sku?.id], () => {
  priceAmount.value = props.sku?.priceAmount ?? ''
  pricePoints.value = props.sku?.pricePoints == null ? '' : String(props.sku.pricePoints)
  originalAmount.value = props.sku?.originalAmount ?? ''
  stockQuantity.value = props.sku?.stockQuantity == null ? '' : String(props.sku.stockQuantity)
}, { immediate: true })

function trimmedText(value: string | number | null | undefined): string {
  return String(value ?? '').trim()
}

const ready = computed(() => {
  const cash = trimmedText(priceAmount.value)
  const points = trimmedText(pricePoints.value)
  const original = trimmedText(originalAmount.value)
  const stockTrimmed = trimmedText(stockQuantity.value)
  const hasCash = Boolean(cash) && Number(cash) > 0
  const hasPoints = Boolean(points) && Number(points) > 0
  const validStock = Boolean(stockTrimmed) && /^\d+$/.test(stockTrimmed) && Number(stockTrimmed) >= 0
  const validOriginal = !original || (hasCash && Number(original) >= Number(cash))
  return (hasCash || hasPoints) && validStock && validOriginal
})

function submit() {
  if (!props.product || !props.sku || !ready.value || props.busy) return
  const cash = trimmedText(priceAmount.value)
  const points = trimmedText(pricePoints.value)
  const original = trimmedText(originalAmount.value)
  const stock = trimmedText(stockQuantity.value)
  emit('save', props.product.id, {
    skuId: props.sku.id,
    skuCode: props.sku.skuCode,
    displayName: props.sku.displayName,
    imageUrl: props.sku.imageUrl,
    priceAmount: cash || null,
    pricePoints: points ? Number(points) : null,
    originalAmount: original || null,
    stockQuantity: Number(stock),
    position: props.sku.position
  })
}
</script>

<template>
  <ModalDialog
    :open="Boolean(product && sku)"
    icon="i-lucide-tags"
    max-width="30rem"
    :title="t('merchant.products.quickSku.title')"
    data-testid="merchant-quick-sku-dialog"
    @close="emit('close')"
  >
    <form id="merchant-quick-sku-form" class="ui-dialog-form" @submit.prevent="submit">
      <div v-if="product && sku" class="rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container-low)] px-3.5 py-2.5 text-xs">
        <p class="m-0 font-semibold text-[var(--md-sys-color-on-surface)]">
          {{ product.title }}
        </p>
        <p class="m-0 mt-0.5 text-[var(--md-sys-color-on-surface-variant)]">
          {{ sku.displayName }}
        </p>
      </div>

      <p class="ui-dialog-lead">
        {{ t('merchant.products.quickSku.hint') }}
      </p>

      <div class="grid gap-3 sm:grid-cols-2">
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('merchant.products.fields.priceAmount') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="priceAmount"
              data-testid="merchant-quick-sku-amount"
              type="text"
              inputmode="decimal"
              :placeholder="t('merchant.products.fields.priceAmount')"
              class="ui-dialog-field__input"
              :aria-label="t('merchant.products.fields.priceAmount')"
            >
          </label>
        </div>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('merchant.products.fields.pricePoints') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="pricePoints"
              data-testid="merchant-quick-sku-points"
              type="text"
              inputmode="numeric"
              :placeholder="t('merchant.products.fields.pricePoints')"
              class="ui-dialog-field__input"
              :aria-label="t('merchant.products.fields.pricePoints')"
            >
          </label>
        </div>
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('merchant.products.fields.originalAmount') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="originalAmount"
              data-testid="merchant-quick-sku-original"
              type="text"
              inputmode="decimal"
              :placeholder="t('merchant.products.fields.originalAmount')"
              class="ui-dialog-field__input"
              :aria-label="t('merchant.products.fields.originalAmount')"
            >
          </label>
        </div>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('merchant.products.fields.stockQuantity') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="stockQuantity"
              data-testid="merchant-quick-sku-stock"
              type="text"
              inputmode="numeric"
              required
              :placeholder="t('merchant.products.fields.stockQuantity')"
              class="ui-dialog-field__input"
              :aria-label="t('merchant.products.fields.stockQuantity')"
            >
          </label>
        </div>
      </div>
    </form>

    <template #actions>
      <button type="button" :disabled="busy" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">
        {{ t('common.cancel') }}
      </button>
      <button
        type="button"
        data-testid="merchant-quick-sku-save"
        :disabled="!ready || busy"
        class="ui-dialog-btn ui-dialog-btn--primary"
        @click="submit"
      >
        {{ t('common.save') }}
      </button>
    </template>
  </ModalDialog>
</template>
