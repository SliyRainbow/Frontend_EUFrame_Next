<script setup lang="ts">
/**
 * 系统设置通用图片配置项控件：
 * - 支持「从个人媒体库选择」、「本地文件分片直传」与「手动填写站内/HTTPS 地址」三种方式；
 * - 预览台采用自适应透明棋盘格与原始比例防拉伸容器（小尺寸图标保持 1:1 锐利显示，横幅与竖幅插画按比例完整收纳不裁切），并支持灯箱大图检视。
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useFileUpload } from '../../../composables/ui/useFileUpload'
import { useImageLightbox } from '../../../composables/ui/useImageLightbox'
import type { MediaAssetSummary } from '../../../features/media/model/asset'
import { isAbortError } from '../../../utils/abortError'
import { resolveErrorMessage } from '../../../utils/errorMessage'
import { extractMediaAssetId, mediaAssetContentUrl } from '../../../utils/mediaAssetUrl'
import { safeImageUrl } from '../../../utils/safeUrl'

const MediaAssetLibraryDialog = defineAsyncComponent(
  () => import('../../content/editor/MediaAssetLibraryDialog.vue')
)

const props = withDefaults(defineProps<{
  modelValue: string
  label: string
  supportingText?: string
  testId?: string
  disabled?: boolean
}>(), {
  supportingText: '',
  testId: undefined,
  disabled: false
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const { t } = useI18n()
const uploader = useFileUpload()
const feedback = useFeedback()
const { openImageLightbox } = useImageLightbox()

const fileInput = ref<HTMLInputElement | null>(null)
const libraryOpen = ref(false)
const previewFailed = ref(false)
const naturalDimensions = ref('')

const hasValue = computed(() => Boolean(props.modelValue?.trim()))

const previewUrl = computed(() => {
  const trimmed = props.modelValue?.trim()
  if (!trimmed || previewFailed.value) return ''
  return safeImageUrl(trimmed, '')
})

const usedAssetIds = computed<readonly string[]>(() => {
  const id = extractMediaAssetId(props.modelValue)
  return id ? [id] : []
})

const formatBadge = computed(() => {
  const raw = props.modelValue?.trim().toLowerCase() || ''
  if (raw.endsWith('.svg')) return 'SVG'
  return naturalDimensions.value
})

watch(() => props.modelValue, () => {
  previewFailed.value = false
  naturalDimensions.value = ''
})

function onPreviewLoad(event: Event) {
  const img = event.target as HTMLImageElement | null
  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    naturalDimensions.value = `${img.naturalWidth}×${img.naturalHeight}`
  }
}

function onPreviewError() {
  previewFailed.value = true
  naturalDimensions.value = ''
}

function onTextInput(event: Event) {
  const value = (event.target as EventTarget & { value?: string }).value ?? ''
  emit('update:modelValue', value)
}

function openLibrary() {
  if (props.disabled || uploader.uploading.value) return
  libraryOpen.value = true
}

function onLibrarySelect(asset: MediaAssetSummary) {
  previewFailed.value = false
  naturalDimensions.value = ''
  emit('update:modelValue', mediaAssetContentUrl(asset.id))
}

function triggerFilePick() {
  if (props.disabled || uploader.uploading.value) return
  fileInput.value?.click()
}

async function onFileSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    const uploadedUrl = await uploader.upload(file, { visibility: 'public' })
    previewFailed.value = false
    naturalDimensions.value = ''
    emit('update:modelValue', uploadedUrl)
  } catch (err) {
    if (isAbortError(err)) return
    feedback.error(resolveErrorMessage(err, t, 'admin.common.operationFailed'))
  }
}

function openZoomPreview() {
  if (!previewUrl.value) return
  openImageLightbox({
    title: props.label,
    images: [{
      id: previewUrl.value,
      src: previewUrl.value,
      alt: props.label
    }]
  })
}

function clearValue() {
  if (props.disabled || uploader.uploading.value) return
  emit('update:modelValue', '')
}
</script>

<template>
  <div class="rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container)] p-3.5 sm:p-4">
    <div class="flex flex-col gap-3.5 sm:flex-row sm:items-center">
      <div
        data-testid="settings-image-preview"
        class="settings-image-stage relative flex h-24 w-full shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[var(--md-sys-color-outline-variant)] p-3 sm:h-28 sm:w-44"
      >
        <template v-if="previewUrl">
          <img
            :key="previewUrl"
            :src="previewUrl"
            :alt="label"
            decoding="async"
            class="block h-auto max-h-full w-auto max-w-full rounded-md object-contain"
            @load="onPreviewLoad"
            @error="onPreviewError"
          >
          <span
            v-if="formatBadge"
            class="pointer-events-none absolute right-1.5 bottom-1.5 rounded-md bg-[var(--md-sys-color-inverse-surface)]/75 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[var(--md-sys-color-inverse-on-surface)] backdrop-blur-xs"
          >
            {{ formatBadge }}
          </span>
        </template>
        <div
          v-else
          class="flex flex-col items-center justify-center gap-1 text-center text-[var(--md-sys-color-on-surface-variant)]"
        >
          <UIcon
            :name="hasValue ? 'i-lucide-image-off' : 'i-lucide-image'"
            class="size-5 opacity-55"
          />
          <span class="text-[11px] opacity-75">
            {{ t(hasValue ? 'admin.system.imageField.unavailable' : 'admin.system.imageField.empty') }}
          </span>
        </div>
      </div>

      <div class="min-w-0 flex-1 space-y-2.5">
        <md-outlined-text-field
          class="w-full"
          type="text"
          :label="label"
          :value="modelValue"
          :data-testid="testId"
          :disabled="disabled || uploader.uploading.value"
          :supporting-text="supportingText"
          @input="onTextInput"
        />

        <div class="flex flex-wrap items-center gap-2">
          <input
            ref="fileInput"
            type="file"
            :accept="uploader.accept.value || 'image/*'"
            class="hidden"
            @change="onFileSelected"
          >

          <md-filled-tonal-button
            type="button"
            class="settings-image-btn"
            :data-testid="testId ? `${testId}-library` : undefined"
            :disabled="disabled || uploader.uploading.value"
            @click="openLibrary"
          >
            <span class="inline-flex items-center gap-1.5">
              <UIcon name="i-lucide-library" class="size-3.5" />
              <span>{{ t('admin.system.imageField.pickLibrary') }}</span>
            </span>
          </md-filled-tonal-button>

          <md-outlined-button
            type="button"
            class="settings-image-btn"
            :data-testid="testId ? `${testId}-upload` : undefined"
            :disabled="disabled || uploader.uploading.value"
            @click="triggerFilePick"
          >
            <span class="inline-flex items-center gap-1.5">
              <UIcon
                :name="uploader.uploading.value ? 'i-lucide-loader-2' : 'i-lucide-upload'"
                :class="['size-3.5', uploader.uploading.value ? 'animate-spin' : '']"
              />
              <span>
                {{
                  uploader.uploading.value
                    ? t('common.saving')
                    : t(hasValue ? 'admin.system.imageField.replaceUpload' : 'admin.system.imageField.upload')
                }}
              </span>
            </span>
          </md-outlined-button>

          <md-text-button
            v-if="previewUrl"
            type="button"
            class="settings-image-btn"
            :data-testid="testId ? `${testId}-zoom` : undefined"
            :disabled="uploader.uploading.value"
            @click="openZoomPreview"
          >
            <span class="inline-flex items-center gap-1">
              <UIcon name="i-lucide-maximize-2" class="size-3.5" />
              <span>{{ t('admin.system.imageField.zoom') }}</span>
            </span>
          </md-text-button>

          <md-text-button
            v-if="hasValue"
            type="button"
            class="settings-image-btn"
            :data-testid="testId ? `${testId}-clear` : undefined"
            :disabled="disabled || uploader.uploading.value"
            @click="clearValue"
          >
            <span class="inline-flex items-center gap-1">
              <UIcon name="i-lucide-x" class="size-3.5" />
              <span>{{ t('admin.system.imageField.clear') }}</span>
            </span>
          </md-text-button>
        </div>
      </div>
    </div>

    <MediaAssetLibraryDialog
      v-if="libraryOpen"
      v-model:open="libraryOpen"
      kind="IMAGE"
      :used-ids="usedAssetIds"
      :title-override="`${label} · ${t('admin.system.imageField.pickLibrary')}`"
      @select="onLibrarySelect"
    />
  </div>
</template>

<style scoped>
.settings-image-stage {
  --checker-tile: color-mix(in srgb, var(--md-sys-color-on-surface) 4.5%, transparent);
  background-color: var(--md-sys-color-surface-container-lowest);
  background-image:
    linear-gradient(45deg, var(--checker-tile) 25%, transparent 25%),
    linear-gradient(-45deg, var(--checker-tile) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, var(--checker-tile) 75%),
    linear-gradient(-45deg, transparent 75%, var(--checker-tile) 75%);
  background-size: 14px 14px;
  background-position: 0 0, 0 7px, 7px -7px, -7px 0;
}

.settings-image-btn {
  --md-filled-tonal-button-container-height: 34px;
  --md-filled-tonal-button-leading-space: 14px;
  --md-filled-tonal-button-trailing-space: 14px;
  --md-filled-tonal-button-label-text-size: 0.78125rem;
  --md-outlined-button-container-height: 34px;
  --md-outlined-button-leading-space: 14px;
  --md-outlined-button-trailing-space: 14px;
  --md-outlined-button-label-text-size: 0.78125rem;
  --md-text-button-container-height: 34px;
  --md-text-button-leading-space: 12px;
  --md-text-button-trailing-space: 12px;
  --md-text-button-label-text-size: 0.78125rem;
}
</style>
