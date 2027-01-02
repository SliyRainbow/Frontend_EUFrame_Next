<script setup lang="ts">
/**
 * 商品规格专属图片选择器。
 *
 * 支持三种高效配图路径：本地上传、从个人媒体库单选、直接点选当前商品已上传的主图。
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useI18n } from '#imports'
import SkuImagePickerDialog from './SkuImagePickerDialog.vue'
import type { MediaAssetSummary } from '../../features/media/model/asset'
import { mediaAssetContentUrl } from '../../utils/mediaAssetUrl'
import { safeImageUrl } from '../../utils/safeUrl'

const MediaAssetLibraryDialog = defineAsyncComponent(() => import('../content/editor/MediaAssetLibraryDialog.vue'))

const props = withDefaults(defineProps<{
  modelValue: string
  galleryUrls?: readonly string[]
  disabled?: boolean
  testId?: string
}>(), {
  galleryUrls: () => [],
  disabled: false,
  testId: 'sku-image-picker'
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'uploading-change': [uploading: boolean]
}>()

const { t } = useI18n()

const dialogOpen = ref(false)
const libraryOpen = ref(false)
const broken = ref(false)

const previewUrl = computed(() => {
  const safe = safeImageUrl(props.modelValue)
  return safe && !broken.value ? safe : ''
})

watch(() => props.modelValue, () => {
  broken.value = false
})

function openPicker() {
  if (props.disabled) return
  dialogOpen.value = true
}

function openMediaLibrary() {
  dialogOpen.value = false
  libraryOpen.value = true
}

function onLibraryPicked(asset: MediaAssetSummary) {
  emit('update:modelValue', mediaAssetContentUrl(asset.id))
}
</script>

<template>
  <div class="inline-flex items-center">
    <button
      type="button"
      :data-testid="testId"
      :disabled="disabled || undefined"
      class="group relative size-11 shrink-0 cursor-pointer overflow-hidden rounded-[var(--md-sys-shape-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] transition-colors hover:border-[var(--md-sys-color-primary)] disabled:pointer-events-none disabled:opacity-45"
      :aria-label="modelValue ? t('merchant.products.editor.skuImage.change') : t('merchant.products.editor.skuImage.add')"
      :title="modelValue ? t('merchant.products.editor.skuImage.change') : t('merchant.products.editor.skuImage.add')"
      @click="openPicker"
    >
      <img
        v-if="previewUrl"
        :src="previewUrl"
        alt=""
        loading="lazy"
        decoding="async"
        class="size-full object-cover"
        @error="broken = true"
      >
      <span
        v-else
        class="flex size-full flex-col items-center justify-center gap-0.5 text-[10px] text-[var(--md-sys-color-on-surface-variant)] group-hover:text-[var(--md-sys-color-primary)]"
      >
        <UIcon name="i-lucide-image-plus" class="size-4" aria-hidden="true" />
      </span>
    </button>

    <SkuImagePickerDialog
      v-if="dialogOpen"
      :model-value="modelValue"
      :gallery-urls="galleryUrls"
      :test-id="testId"
      @update:model-value="emit('update:modelValue', $event)"
      @uploading-change="emit('uploading-change', $event)"
      @open-library="openMediaLibrary"
      @close="dialogOpen = false"
    />

    <MediaAssetLibraryDialog
      v-if="libraryOpen"
      v-model:open="libraryOpen"
      kind="IMAGE"
      purpose="select"
      @select="onLibraryPicked"
    />
  </div>
</template>
