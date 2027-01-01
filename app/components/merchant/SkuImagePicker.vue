<script setup lang="ts">
/**
 * 商品规格专属图片选择器。
 *
 * 支持三种高效配图路径：本地上传、从个人媒体库单选、直接点选当前商品已上传的主图。
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import { useFileUpload } from '../../composables/ui/useFileUpload'
import type { MediaAssetSummary } from '../../features/media/model/asset'
import { mediaAssetContentUrl } from '../../utils/mediaAssetUrl'
import { resolveErrorMessage } from '../../utils/errorMessage'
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
const { upload, uploading, accept } = useFileUpload()

const dialogOpen = ref(false)
const libraryOpen = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const error = ref<string | null>(null)
const broken = ref(false)

watch(uploading, (val) => {
  emit('uploading-change', val)
})

const previewUrl = computed(() => {
  const safe = safeImageUrl(props.modelValue)
  return safe && !broken.value ? safe : ''
})

watch(() => props.modelValue, () => {
  broken.value = false
})

const validGalleryUrls = computed(() =>
  [...new Set(props.galleryUrls.map(url => safeImageUrl(url)).filter(Boolean))]
)

function openPicker() {
  if (props.disabled) return
  error.value = null
  dialogOpen.value = true
}

function triggerUpload() {
  error.value = null
  fileInput.value?.click()
}

async function onFilePicked(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  error.value = null
  try {
    const url = await upload(file, { visibility: 'public' })
    emit('update:modelValue', url)
    dialogOpen.value = false
  } catch (err) {
    error.value = resolveErrorMessage(err, t, 'merchant.products.editor.gallery.uploadFailed')
  }
}

function openMediaLibrary() {
  dialogOpen.value = false
  libraryOpen.value = true
}

function onLibraryPicked(asset: MediaAssetSummary) {
  emit('update:modelValue', mediaAssetContentUrl(asset.id))
}

function pickGalleryUrl(url: string) {
  emit('update:modelValue', url)
  dialogOpen.value = false
}

function clearImage() {
  emit('update:modelValue', '')
  dialogOpen.value = false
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

    <ModalDialog
      :open="dialogOpen"
      icon="i-lucide-image-plus"
      max-width="28rem"
      :title="t('merchant.products.editor.skuImage.dialogTitle')"
      :data-testid="`${testId}-dialog`"
      @close="dialogOpen = false"
    >
      <div class="ui-dialog-form">
        <p class="ui-dialog-lead">
          {{ t('merchant.products.editor.skuImage.dialogHint') }}
        </p>

        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            :data-testid="`${testId}-upload`"
            :disabled="uploading"
            class="ui-dialog-btn ui-dialog-btn--tonal"
            @click="triggerUpload"
          >
            {{ uploading ? t('common.loading') : t('merchant.products.editor.skuImage.uploadLocal') }}
          </button>
          <button
            type="button"
            :data-testid="`${testId}-library`"
            :disabled="uploading"
            class="ui-dialog-btn ui-dialog-btn--text"
            @click="openMediaLibrary"
          >
            {{ t('merchant.products.editor.skuImage.pickFromLibrary') }}
          </button>
          <button
            v-if="modelValue"
            type="button"
            :data-testid="`${testId}-clear`"
            :disabled="uploading"
            class="ui-dialog-btn ui-dialog-btn--text !text-[var(--md-sys-color-error)]"
            @click="clearImage"
          >
            {{ t('merchant.products.editor.skuImage.clear') }}
          </button>
        </div>

        <div v-if="validGalleryUrls.length" class="space-y-2 border-t border-[var(--md-sys-color-outline-variant)]/55 pt-3">
          <p class="ui-dialog-field-label m-0">
            {{ t('merchant.products.editor.skuImage.pickFromGallery') }}
          </p>
          <div class="grid grid-cols-5 gap-2">
            <button
              v-for="(url, index) in validGalleryUrls"
              :key="url"
              type="button"
              :data-testid="`${testId}-gallery-${index}`"
              :aria-label="t('merchant.products.editor.skuImage.selectGalleryImage', { index: index + 1 })"
              :aria-pressed="modelValue === url"
              class="aspect-square cursor-pointer overflow-hidden rounded-[var(--md-sys-shape-small)] border transition-colors"
              :class="modelValue === url
                ? 'border-[var(--md-sys-color-primary)] ring-2 ring-[var(--md-sys-color-primary)]/40'
                : 'border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-primary)]'"
              @click="pickGalleryUrl(url)"
            >
              <img :src="url" alt="" class="size-full object-cover" loading="lazy">
            </button>
          </div>
        </div>

        <p v-if="error" role="alert" class="ui-dialog-error">
          {{ error }}
        </p>
      </div>

      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="dialogOpen = false">
          {{ t('common.cancel') }}
        </button>
      </template>
    </ModalDialog>

    <input
      ref="fileInput"
      type="file"
      :accept="accept"
      class="hidden"
      :data-testid="`${testId}-file`"
      @change="onFilePicked"
    >

    <MediaAssetLibraryDialog
      v-if="libraryOpen"
      v-model:open="libraryOpen"
      kind="IMAGE"
      purpose="select"
      @select="onLibraryPicked"
    />
  </div>
</template>
