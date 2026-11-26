<script setup lang="ts">
/**
 * 商品参数键值表编辑器。
 *
 * 按顺序维护材质、尺寸、工艺等展示参数，支持增删与上下调序。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import {
  PRODUCT_ATTRIBUTE_NAME_MAX_LENGTH,
  PRODUCT_ATTRIBUTE_VALUE_MAX_LENGTH,
  PRODUCT_MAX_ATTRIBUTES,
  type ProductAttribute
} from '../../features/commerce/model/product'

const props = withDefaults(defineProps<{
  modelValue: ProductAttribute[]
  disabled?: boolean
}>(), {
  disabled: false
})

const emit = defineEmits<{
  'update:modelValue': [value: ProductAttribute[]]
}>()

const { t } = useI18n()

const canAddAttribute = computed(() => !props.disabled && props.modelValue.length < PRODUCT_MAX_ATTRIBUTES)

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function addAttribute() {
  if (!canAddAttribute.value) return
  emit('update:modelValue', [...props.modelValue, { name: '', value: '' }])
}

function updateAttribute(index: number, patch: Partial<ProductAttribute>) {
  const next = props.modelValue.map((row, idx) => (idx === index ? { ...row, ...patch } : row))
  emit('update:modelValue', next)
}

function moveAttribute(index: number, delta: -1 | 1) {
  const target = index + delta
  if (props.disabled || target < 0 || target >= props.modelValue.length) return
  const next = [...props.modelValue]
  const current = next[index]!
  next[index] = next[target]!
  next[target] = current
  emit('update:modelValue', next)
}

function removeAttribute(index: number) {
  if (props.disabled) return
  emit('update:modelValue', props.modelValue.filter((_, idx) => idx !== index))
}
</script>

<template>
  <section class="space-y-3" aria-labelledby="merchant-product-attributes-heading">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 id="merchant-product-attributes-heading" class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          {{ t('merchant.products.media.attributes') }}
          <span class="ml-1 text-xs font-normal tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
            ({{ modelValue.length }} / {{ PRODUCT_MAX_ATTRIBUTES }})
          </span>
        </h3>
        <p class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('merchant.products.media.attributesHint') }}
        </p>
      </div>

      <md-text-button
        type="button"
        data-testid="merchant-product-attribute-add"
        :disabled="!canAddAttribute || undefined"
        @click="addAttribute"
      >
        <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- Material Web reads native slots -->
        <UIcon slot="icon" name="i-lucide-plus" class="size-4" />
        {{ t('merchant.products.media.addAttribute') }}
      </md-text-button>
    </div>

    <div v-if="modelValue.length" class="space-y-2.5">
      <div
        v-for="(attribute, index) in modelValue"
        :key="index"
        :data-testid="`merchant-product-attribute-row-${index}`"
        class="flex flex-wrap items-center gap-2 sm:flex-nowrap"
      >
        <md-outlined-text-field
          class="w-full sm:w-40 sm:shrink-0"
          :data-testid="`merchant-product-attribute-name-${index}`"
          :label="t('merchant.products.media.attributeName')"
          :value="attribute.name"
          :disabled="disabled || undefined"
          :maxlength="PRODUCT_ATTRIBUTE_NAME_MAX_LENGTH"
          @input="updateAttribute(index, { name: valueFromEvent($event) })"
        />
        <md-outlined-text-field
          class="min-w-0 flex-1"
          :data-testid="`merchant-product-attribute-value-${index}`"
          :label="t('merchant.products.media.attributeValue')"
          :value="attribute.value"
          :disabled="disabled || undefined"
          :maxlength="PRODUCT_ATTRIBUTE_VALUE_MAX_LENGTH"
          @input="updateAttribute(index, { value: valueFromEvent($event) })"
        />
        <div class="flex shrink-0 items-center">
          <md-icon-button
            type="button"
            :disabled="disabled || index === 0 || undefined"
            :aria-label="t('merchant.products.media.moveUp')"
            @click="moveAttribute(index, -1)"
          >
            <UIcon name="i-lucide-arrow-up" class="size-4" />
          </md-icon-button>
          <md-icon-button
            type="button"
            :disabled="disabled || index === modelValue.length - 1 || undefined"
            :aria-label="t('merchant.products.media.moveDown')"
            @click="moveAttribute(index, 1)"
          >
            <UIcon name="i-lucide-arrow-down" class="size-4" />
          </md-icon-button>
          <md-icon-button
            type="button"
            :data-testid="`merchant-product-attribute-remove-${index}`"
            :disabled="disabled || undefined"
            :aria-label="t('merchant.products.media.remove')"
            @click="removeAttribute(index)"
          >
            <UIcon name="i-lucide-trash-2" class="size-4" />
          </md-icon-button>
        </div>
      </div>
    </div>
  </section>
</template>
