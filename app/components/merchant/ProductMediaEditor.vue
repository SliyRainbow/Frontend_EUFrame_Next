<script setup lang="ts">
/**
 * 商户编辑商品图册与商品参数的两组可重复行。
 *
 * 从"我的商品"的表单里单独抽出来，是因为这两块都是「一串可增删排序的行」，
 * 逻辑（上限、上移下移、空行剔除）与表单其余的单值输入框完全不同类，
 * 混在一个五百行的页面里既读不清也测不动。
 *
 * 两个列表都按整体替换提交：父组件拿到的就是最终顺序，没有补丁语义。
 * 顺序有意义——图册首张是买家打开详情页看到的主图，参数的排列就是详情页的排列。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import { safeImageUrl } from '../../composables/ui/useSafeUrl'
import {
  PRODUCT_ATTRIBUTE_NAME_MAX_LENGTH,
  PRODUCT_ATTRIBUTE_VALUE_MAX_LENGTH,
  PRODUCT_COVER_URL_MAX_LENGTH,
  PRODUCT_MAX_ATTRIBUTES,
  PRODUCT_MAX_IMAGES,
  type ProductAttribute
} from '../../features/commerce/model/product'

const props = defineProps<{
  imageUrls: string[]
  attributes: ProductAttribute[]
}>()

const emit = defineEmits<{
  'update:imageUrls': [value: string[]]
  'update:attributes': [value: ProductAttribute[]]
}>()

const { t } = useI18n()

/** Material Web 的输入事件取值；与站内其它表单页一致。 */
function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

const canAddImage = computed(() => props.imageUrls.length < PRODUCT_MAX_IMAGES)
const canAddAttribute = computed(() => props.attributes.length < PRODUCT_MAX_ATTRIBUTES)

/** 预览只画能画的：safeImageUrl 拦掉 javascript: 之类的 URL，返回空串。 */
function previewUrl(url: string): string {
  return safeImageUrl(url)
}

// --- 图册 ---

function updateImage(index: number, url: string) {
  emit('update:imageUrls', props.imageUrls.map((current, i) => (i === index ? url : current)))
}

function addImage() {
  if (!canAddImage.value) return
  emit('update:imageUrls', [...props.imageUrls, ''])
}

function removeImage(index: number) {
  emit('update:imageUrls', props.imageUrls.filter((_, i) => i !== index))
}

/**
 * 相邻两张交换位置。只提供上移/下移而不是拖拽：拖拽在触屏上与页面滚动打架，
 * 而图册通常只有几张，按两下就到位了。
 */
function moveImage(index: number, delta: number) {
  const target = index + delta
  if (target < 0 || target >= props.imageUrls.length) return
  const next = [...props.imageUrls]
  const moved = next[index]!
  next[index] = next[target]!
  next[target] = moved
  emit('update:imageUrls', next)
}

// --- 参数 ---

function updateAttribute(index: number, patch: Partial<ProductAttribute>) {
  emit('update:attributes', props.attributes.map((current, i) => (i === index ? { ...current, ...patch } : current)))
}

function addAttribute() {
  if (!canAddAttribute.value) return
  emit('update:attributes', [...props.attributes, { name: '', value: '' }])
}

function removeAttribute(index: number) {
  emit('update:attributes', props.attributes.filter((_, i) => i !== index))
}
</script>

<template>
  <div class="space-y-6" data-testid="merchant-product-media-editor">
    <!-- 图册 -->
    <section class="space-y-2">
      <div class="flex items-center justify-between gap-2">
        <h3 class="text-sm font-medium text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('merchant.products.media.images') }}
        </h3>
        <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ imageUrls.length }} / {{ PRODUCT_MAX_IMAGES }}
        </span>
      </div>
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('merchant.products.media.imagesHint') }}
      </p>

      <div
        v-for="(url, index) in imageUrls"
        :key="index"
        class="flex items-center gap-2"
        :data-testid="`merchant-product-image-row-${index}`"
      >
        <span class="relative size-12 shrink-0 overflow-hidden rounded-[var(--md-sys-shape-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)]">
          <img v-if="previewUrl(url)" loading="lazy" decoding="async" :src="previewUrl(url)" alt="" class="absolute inset-0 size-full object-cover">
          <span v-else class="grid size-full place-items-center text-[var(--md-sys-color-on-surface-variant)]">
            <UIcon name="i-lucide-image" class="size-4" />
          </span>
        </span>
        <md-outlined-text-field
          class="min-w-0 flex-1"
          :data-testid="`merchant-product-image-url-${index}`"
          :label="t('merchant.products.media.imageUrl', { index: index + 1 })"
          :value="url"
          :maxlength="PRODUCT_COVER_URL_MAX_LENGTH"
          @input="updateImage(index, valueFromEvent($event))"
        />
        <md-icon-button
          :data-testid="`merchant-product-image-up-${index}`"
          :aria-label="t('merchant.products.media.moveUp')"
          :disabled="index === 0 || undefined"
          @click="moveImage(index, -1)"
        >
          <UIcon name="i-lucide-arrow-up" class="size-4" />
        </md-icon-button>
        <md-icon-button
          :data-testid="`merchant-product-image-down-${index}`"
          :aria-label="t('merchant.products.media.moveDown')"
          :disabled="index === imageUrls.length - 1 || undefined"
          @click="moveImage(index, 1)"
        >
          <UIcon name="i-lucide-arrow-down" class="size-4" />
        </md-icon-button>
        <md-icon-button
          :data-testid="`merchant-product-image-remove-${index}`"
          :aria-label="t('merchant.products.media.remove')"
          @click="removeImage(index)"
        >
          <UIcon name="i-lucide-trash-2" class="size-4" />
        </md-icon-button>
      </div>

      <md-text-button
        data-testid="merchant-product-image-add"
        :disabled="!canAddImage || undefined"
        @click="addImage"
      >
        <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- the Material Web custom element reads the native slot. -->
        <UIcon slot="icon" name="i-lucide-plus" class="size-4" />
        {{ t('merchant.products.media.addImage') }}
      </md-text-button>
    </section>

    <!-- 参数 -->
    <section class="space-y-2">
      <div class="flex items-center justify-between gap-2">
        <h3 class="text-sm font-medium text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('merchant.products.media.attributes') }}
        </h3>
        <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ attributes.length }} / {{ PRODUCT_MAX_ATTRIBUTES }}
        </span>
      </div>
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('merchant.products.media.attributesHint') }}
      </p>

      <div
        v-for="(attribute, index) in attributes"
        :key="index"
        class="flex items-center gap-2"
        :data-testid="`merchant-product-attribute-row-${index}`"
      >
        <md-outlined-text-field
          class="w-32 shrink-0"
          :data-testid="`merchant-product-attribute-name-${index}`"
          :label="t('merchant.products.media.attributeName')"
          :value="attribute.name"
          :maxlength="PRODUCT_ATTRIBUTE_NAME_MAX_LENGTH"
          @input="updateAttribute(index, { name: valueFromEvent($event) })"
        />
        <md-outlined-text-field
          class="min-w-0 flex-1"
          :data-testid="`merchant-product-attribute-value-${index}`"
          :label="t('merchant.products.media.attributeValue')"
          :value="attribute.value"
          :maxlength="PRODUCT_ATTRIBUTE_VALUE_MAX_LENGTH"
          @input="updateAttribute(index, { value: valueFromEvent($event) })"
        />
        <md-icon-button
          :data-testid="`merchant-product-attribute-remove-${index}`"
          :aria-label="t('merchant.products.media.remove')"
          @click="removeAttribute(index)"
        >
          <UIcon name="i-lucide-trash-2" class="size-4" />
        </md-icon-button>
      </div>

      <md-text-button
        data-testid="merchant-product-attribute-add"
        :disabled="!canAddAttribute || undefined"
        @click="addAttribute"
      >
        <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- the Material Web custom element reads the native slot. -->
        <UIcon slot="icon" name="i-lucide-plus" class="size-4" />
        {{ t('merchant.products.media.addAttribute') }}
      </md-text-button>
    </section>
  </div>
</template>
