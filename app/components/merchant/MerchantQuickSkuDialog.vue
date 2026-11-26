<script setup lang="ts">
/**
 * 商品列表页快捷调价与补货对话框。
 *
 * 用于日常经营中快速修改单条规格的售价与库存数量，无需进入完整图文工作台，也不会触发在售商品重审。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import type { SkuInput } from '../../features/commerce/api/merchant-product'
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

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

const ready = computed(() => {
  const hasCash = Boolean(priceAmount.value.trim()) && Number(priceAmount.value.trim()) > 0
  const hasPoints = Boolean(pricePoints.value.trim()) && Number(pricePoints.value.trim()) > 0
  const stockTrimmed = stockQuantity.value.trim()
  const validStock = Boolean(stockTrimmed) && /^\d+$/.test(stockTrimmed) && Number(stockTrimmed) >= 0
  const validOriginal = !originalAmount.value.trim() || (
    hasCash && Number(originalAmount.value.trim()) >= Number(priceAmount.value.trim())
  )
  return (hasCash || hasPoints) && validStock && validOriginal
})

function submit() {
  if (!props.product || !props.sku || !ready.value || props.busy) return
  emit('save', props.product.id, {
    skuId: props.sku.id,
    skuCode: props.sku.skuCode,
    displayName: props.sku.displayName,
    imageUrl: props.sku.imageUrl,
    priceAmount: priceAmount.value.trim() || null,
    pricePoints: pricePoints.value.trim() ? Number(pricePoints.value.trim()) : null,
    originalAmount: originalAmount.value.trim() || null,
    stockQuantity: Number(stockQuantity.value.trim()),
    position: props.sku.position
  })
}
</script>

<template>
  <ModalDialog
    :open="Boolean(product && sku)"
    max-width="30rem"
    :title="t('merchant.products.quickSku.title')"
    data-testid="merchant-quick-sku-dialog"
    @close="emit('close')"
  >
    <form class="space-y-4" @submit.prevent="submit">
      <div v-if="product && sku" class="rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container-low)] px-3.5 py-2.5 text-xs">
        <p class="font-semibold text-[var(--md-sys-color-on-surface)]">{{ product.title }}</p>
        <p class="mt-0.5 text-[var(--md-sys-color-on-surface-variant)]">{{ sku.displayName }}</p>
      </div>

      <p class="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('merchant.products.quickSku.hint') }}
      </p>

      <div class="grid gap-3.5 sm:grid-cols-2">
        <md-outlined-text-field
          data-testid="merchant-quick-sku-amount"
          :label="t('merchant.products.fields.priceAmount')"
          :value="priceAmount"
          type="number"
          step="0.01"
          min="0.01"
          @input="priceAmount = valueFromEvent($event)"
        />
        <md-outlined-text-field
          data-testid="merchant-quick-sku-points"
          :label="t('merchant.products.fields.pricePoints')"
          :value="pricePoints"
          type="number"
          step="1"
          min="1"
          @input="pricePoints = valueFromEvent($event)"
        />
      </div>

      <div class="grid gap-3.5 sm:grid-cols-2">
        <md-outlined-text-field
          data-testid="merchant-quick-sku-original"
          :label="t('merchant.products.fields.originalAmount')"
          :value="originalAmount"
          type="number"
          step="0.01"
          min="0.01"
          @input="originalAmount = valueFromEvent($event)"
        />
        <md-outlined-text-field
          data-testid="merchant-quick-sku-stock"
          :label="t('merchant.products.fields.stockQuantity')"
          :value="stockQuantity"
          type="number"
          step="1"
          min="0"
          required
          @input="stockQuantity = valueFromEvent($event)"
        />
      </div>
    </form>

    <template #actions>
      <md-text-button type="button" :disabled="busy || undefined" @click="emit('close')">
        {{ t('common.cancel') }}
      </md-text-button>
      <md-filled-button
        type="button"
        data-testid="merchant-quick-sku-save"
        :disabled="!ready || busy || undefined"
        @click="submit"
      >
        {{ t('common.save') }}
      </md-filled-button>
    </template>
  </ModalDialog>
</template>
