<script setup lang="ts">
/**
 * 商品主图与主图视频一体化网格上传组件。
 *
 * 将可选的单条主图介绍视频与有序商品主图（最多 20 张，第 1 张自动作为封面 coverUrl）收纳于同一方格网格，
 * 上传与「从我的文件选择」入口直接内聚在对应添加方格及已传媒体悬浮栏内，避免顶部工具栏与网格入口重复。
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import { useMediaUpload } from '../../composables/media/useMediaUpload'
import { useUploadPolicy } from '../../composables/system/useUploadPolicy'
import { useFileUpload } from '../../composables/ui/useFileUpload'
import type { MediaAssetKind, MediaAssetSummary } from '../../features/media/model/asset'
import { PRODUCT_MAX_IMAGES } from '../../features/commerce/model/product'
import { extractMediaAssetId, mediaAssetContentUrl } from '../../utils/mediaAssetUrl'
import { isAbortError } from '../../utils/abortError'
import { resolveErrorMessage } from '../../utils/errorMessage'
import { safeImageUrl, safeMediaUrl } from '../../utils/safeUrl'
import { batchUploadSlots } from '../../runtime/mediaUploadSlots.client'

const MediaAssetLibraryDialog = defineAsyncComponent(() => import('../content/editor/MediaAssetLibraryDialog.vue'))
const ShowcaseVideoPlayer = defineAsyncComponent(() => import('../media/ShowcaseVideoPlayer.vue'))

const props = withDefaults(defineProps<{
  modelValue: string[]
  videoUrl?: string
  productTitle?: string
  disabled?: boolean
}>(), {
  videoUrl: '',
  productTitle: '',
  disabled: false
})

const emit = defineEmits<{
  'update:modelValue': [value: string[]]
  'update:videoUrl': [value: string]
  'uploading-change': [uploading: boolean]
}>()

const { t } = useI18n()
const { upload, accept: imageAccept } = useFileUpload()
const policy = useUploadPolicy()
const videoUploader = useMediaUpload({ storage: null })

const fileInput = ref<HTMLInputElement | null>(null)
const videoFileInput = ref<HTMLInputElement | null>(null)
const libraryOpen = ref(false)
const libraryKind = ref<MediaAssetKind>('IMAGE')
const videoPreviewOpen = ref(false)
const imageDragOver = ref(false)
const videoDragOver = ref(false)
const pendingImageUploads = ref(0)
const uploadError = ref<string | null>(null)
const brokenUrls = ref<Record<string, boolean>>({})

const remainingSlots = computed(() => Math.max(0, PRODUCT_MAX_IMAGES - props.modelValue.length))
const canAddMoreImages = computed(() => remainingSlots.value > 0 && !props.disabled)

const activeVideoTask = computed(() => videoUploader.tasks.value[0] ?? null)
const isImageUploading = computed(() => pendingImageUploads.value > 0)
const isVideoUploading = computed(() => videoUploader.activeCount.value > 0)
const isAnyUploading = computed(() => isImageUploading.value || isVideoUploading.value)

watch(isAnyUploading, (val) => {
  emit('uploading-change', val)
})

const videoAccept = computed(() => policy.accept('video'))
const videoUploadClosed = computed(() => policy.closed('video'))
const canEditVideo = computed(() => !props.disabled && !isVideoUploading.value)

const safeVideoSrc = computed(() => safeMediaUrl(props.videoUrl))
const videoPosterSrc = computed(() => {
  const first = props.modelValue[0]
  return first ? previewSrc(first) : ''
})

const rulesSummary = computed(() => {
  const parts: string[] = []
  const imgHint = policy.hint('siteImage')
  const vidHint = policy.hint('video')
  if (imgHint) parts.push(`${t('merchant.products.editor.gallery.imageRulePrefix')}${imgHint}`)
  if (vidHint) parts.push(`${t('merchant.products.editor.gallery.videoRulePrefix')}${vidHint}`)
  return parts.join(' · ')
})

const usedImageAssetIds = computed(() => {
  const ids: string[] = []
  for (const url of props.modelValue) {
    const id = extractMediaAssetId(url)
    if (id) ids.push(id)
  }
  return ids
})

const usedVideoAssetIds = computed(() => {
  const id = extractMediaAssetId(props.videoUrl)
  return id ? [id] : []
})

const activeUsedIds = computed(() =>
  libraryKind.value === 'VIDEO' ? usedVideoAssetIds.value : usedImageAssetIds.value
)

function appendUniqueUrls(urls: string[]) {
  const next = [...props.modelValue]
  for (const raw of urls) {
    const cleaned = raw.trim()
    if (!cleaned || next.includes(cleaned)) continue
    if (next.length >= PRODUCT_MAX_IMAGES) break
    next.push(cleaned)
  }
  emit('update:modelValue', next)
}

function triggerLocalImageUpload() {
  if (!canAddMoreImages.value || isImageUploading.value) return
  uploadError.value = null
  fileInput.value?.click()
}

async function uploadImageBatch(files: File[]) {
  const selected = files.slice(0, remainingSlots.value)
  if (!selected.length) return

  uploadError.value = null
  pendingImageUploads.value += selected.length
  const results = Array.from<string | null>({ length: selected.length }).fill(null)

  await Promise.all(selected.map((file, index) =>
    batchUploadSlots.run(async () => {
      try {
        results[index] = await upload(file, { visibility: 'public' })
      } catch (err) {
        if (!isAbortError(err)) {
          uploadError.value = resolveErrorMessage(err, t, 'merchant.products.editor.gallery.uploadFailed')
        }
      } finally {
        pendingImageUploads.value = Math.max(0, pendingImageUploads.value - 1)
      }
    })
  ))

  const uploaded = results.filter((url): url is string => url !== null)
  if (uploaded.length) appendUniqueUrls(uploaded)
}

function onImageFilesSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const selected = Array.from(input.files ?? [])
  input.value = ''
  if (selected.length) void uploadImageBatch(selected)
}

function onImageDrop(event: DragEvent) {
  imageDragOver.value = false
  if (!canAddMoreImages.value || isImageUploading.value) return
  const dropped = Array.from(event.dataTransfer?.files ?? [])
  if (dropped.length) void uploadImageBatch(dropped)
}

function triggerLocalVideoUpload() {
  if (!canEditVideo.value || videoUploadClosed.value) return
  uploadError.value = null
  videoFileInput.value?.click()
}

async function startVideoUpload(file: File) {
  if (!canEditVideo.value) return
  const problem = policy.problem(file, 'video')
  if (problem) {
    uploadError.value = problem
    return
  }
  uploadError.value = null
  videoUploader.clearFinished()
  const task = videoUploader.createTask(file, 'VIDEO')
  try {
    await task.start()
    const assetId = task.completion?.assetId
    if (task.status === 'completed' && assetId) {
      emit('update:videoUrl', mediaAssetContentUrl(assetId))
      videoUploader.removeTask(task)
    } else if (task.status !== 'canceled') {
      uploadError.value = resolveErrorMessage(task.error, t, 'merchant.products.editor.video.uploadFailed')
      videoUploader.removeTask(task)
    }
  } catch (err) {
    if (task.status !== 'canceled') {
      uploadError.value = resolveErrorMessage(err, t, 'merchant.products.editor.video.uploadFailed')
    }
    videoUploader.removeTask(task)
  }
}

function onVideoFileSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) void startVideoUpload(file)
}

function onVideoDrop(event: DragEvent) {
  videoDragOver.value = false
  if (!canEditVideo.value || videoUploadClosed.value) return
  const file = event.dataTransfer?.files?.[0]
  if (file) void startVideoUpload(file)
}

function cancelVideoUpload() {
  const current = activeVideoTask.value
  if (current) videoUploader.removeTask(current.task)
}

function removeVideo() {
  if (!canEditVideo.value) return
  uploadError.value = null
  videoPreviewOpen.value = false
  emit('update:videoUrl', '')
}

function openImageLibrary() {
  if (!canAddMoreImages.value) return
  uploadError.value = null
  libraryKind.value = 'IMAGE'
  libraryOpen.value = true
}

function openVideoLibrary() {
  if (!canEditVideo.value) return
  uploadError.value = null
  libraryKind.value = 'VIDEO'
  libraryOpen.value = true
}

function onLibrarySelectMany(assets: MediaAssetSummary[]) {
  if (libraryKind.value !== 'IMAGE') return
  appendUniqueUrls(assets.map(asset => mediaAssetContentUrl(asset.id)))
}

function onLibrarySelectSingle(asset: MediaAssetSummary) {
  if (libraryKind.value === 'VIDEO') {
    emit('update:videoUrl', mediaAssetContentUrl(asset.id))
  } else {
    appendUniqueUrls([mediaAssetContentUrl(asset.id)])
  }
}

function setAsCover(index: number) {
  if (index <= 0 || index >= props.modelValue.length || props.disabled) return
  const next = [...props.modelValue]
  const [picked] = next.splice(index, 1)
  if (picked) {
    next.unshift(picked)
    emit('update:modelValue', next)
  }
}

function moveImage(index: number, delta: -1 | 1) {
  const target = index + delta
  if (props.disabled || target < 0 || target >= props.modelValue.length) return
  const next = [...props.modelValue]
  const current = next[index]!
  next[index] = next[target]!
  next[target] = current
  emit('update:modelValue', next)
}

function removeImage(index: number) {
  if (props.disabled || index < 0 || index >= props.modelValue.length) return
  emit('update:modelValue', props.modelValue.filter((_, idx) => idx !== index))
}

function previewSrc(url: string): string {
  const safe = safeImageUrl(url)
  return safe && !brokenUrls.value[safe] ? safe : ''
}

function markBroken(url: string) {
  const safe = safeImageUrl(url)
  if (safe) brokenUrls.value = { ...brokenUrls.value, [safe]: true }
}
</script>

<template>
  <div data-testid="product-gallery-uploader" class="space-y-3">
    <div>
      <h3 class="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
        <span>{{ t('merchant.products.editor.gallery.title') }}</span>
        <span class="text-xs font-normal tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
          ({{ modelValue.length }} / {{ PRODUCT_MAX_IMAGES }})
        </span>
        <span
          v-if="safeVideoSrc"
          class="rounded-full bg-[var(--md-sys-color-secondary-container)] px-2 py-0.5 text-[11px] font-medium text-[var(--md-sys-color-on-secondary-container)]"
        >
          {{ t('merchant.products.editor.video.configuredBadge') }}
        </span>
      </h3>
      <p class="mt-0.5 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('merchant.products.editor.gallery.hint', { max: PRODUCT_MAX_IMAGES }) }}
      </p>
    </div>

    <div class="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
      <!-- 主图视频方格（上传中） -->
      <div
        v-if="isVideoUploading && activeVideoTask"
        data-testid="product-video-uploading-card"
        class="flex aspect-square flex-col items-center justify-center gap-2 rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-primary)]/60 bg-[var(--md-sys-color-surface-container)] p-3 text-center"
      >
        <UIcon name="i-lucide-loader-circle" class="size-5 animate-spin text-[var(--md-sys-color-primary)]" />
        <span class="w-full truncate text-xs font-medium tabular-nums text-[var(--md-sys-color-on-surface)]">
          {{ Math.round(activeVideoTask.progress) }}%
        </span>
        <div class="h-1.5 w-full overflow-hidden rounded-full bg-[var(--md-sys-color-surface-container-highest)]">
          <div
            class="h-full rounded-full bg-[var(--md-sys-color-primary)] transition-[width] duration-200"
            :style="{ width: `${Math.min(100, Math.max(4, activeVideoTask.progress))}%` }"
          />
        </div>
        <button
          type="button"
          data-testid="product-video-cancel-upload"
          class="cursor-pointer text-[11px] font-medium text-[var(--md-sys-color-error)] hover:underline"
          @click="cancelVideoUpload"
        >
          {{ t('merchant.products.editor.video.cancelUpload') }}
        </button>
      </div>

      <!-- 主图视频方格（已配置） -->
      <div
        v-else-if="safeVideoSrc"
        data-testid="product-video-preview-card"
        class="group relative aspect-square overflow-hidden rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-primary)]/70 bg-black"
      >
        <img
          v-if="videoPosterSrc"
          :src="videoPosterSrc"
          alt=""
          loading="lazy"
          decoding="async"
          class="size-full object-cover opacity-80"
        >
        <div
          v-else
          class="grid size-full place-items-center bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]"
          aria-hidden="true"
        >
          <UIcon name="i-lucide-film" class="size-7 opacity-70" />
        </div>

        <button
          type="button"
          data-testid="product-video-open-preview"
          :aria-label="t('merchant.products.editor.video.previewTitle')"
          class="absolute inset-0 grid cursor-pointer place-items-center bg-black/20 transition-colors hover:bg-black/35 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
          @click="videoPreviewOpen = true"
        >
          <span class="grid size-10 place-items-center rounded-full border border-white/30 bg-black/65 text-white shadow-sm backdrop-blur-xs transition-transform group-hover:scale-105">
            <UIcon name="i-lucide-play" class="ml-0.5 size-4 fill-current" />
          </span>
        </button>

        <span class="pointer-events-none absolute top-2 left-2 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-xs">
          {{ t('merchant.products.editor.video.tileBadge') }}
        </span>

        <div
          v-if="!disabled"
          class="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-2 pt-5 pb-1.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
        >
          <div class="flex items-center gap-1">
            <button
              v-if="!videoUploadClosed"
              type="button"
              data-testid="product-video-upload-btn"
              class="cursor-pointer rounded bg-white/20 px-1.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-xs transition-colors hover:bg-white/35"
              @click="triggerLocalVideoUpload"
            >
              {{ t('merchant.products.editor.video.replaceUploadShort') }}
            </button>
            <button
              type="button"
              data-testid="product-video-library-btn"
              class="cursor-pointer rounded bg-white/20 px-1.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-xs transition-colors hover:bg-white/35"
              @click="openVideoLibrary"
            >
              {{ t('merchant.products.editor.video.pickShort') }}
            </button>
          </div>
          <button
            type="button"
            data-testid="product-video-remove-btn"
            :aria-label="t('merchant.products.editor.video.remove')"
            class="grid size-6 cursor-pointer place-items-center rounded text-white transition-colors hover:bg-[var(--md-sys-color-error)] hover:text-[var(--md-sys-color-on-error)]"
            @click="removeVideo"
          >
            <UIcon name="i-lucide-trash-2" class="size-3.5" />
          </button>
        </div>
      </div>

      <!-- 商品主图方格列表 -->
      <div
        v-for="(url, index) in modelValue"
        :key="`${index}-${url}`"
        :data-testid="`merchant-product-image-tile-${index}`"
        class="group relative aspect-square overflow-hidden rounded-[var(--md-sys-shape-medium)] border bg-[var(--md-sys-color-surface-container)] transition-colors"
        :class="index === 0
          ? 'border-[var(--md-sys-color-primary)] ring-1 ring-[var(--md-sys-color-primary)]/40'
          : 'border-[var(--md-sys-color-outline-variant)]/75'"
      >
        <img
          v-if="previewSrc(url)"
          :src="previewSrc(url)"
          alt=""
          loading="lazy"
          decoding="async"
          class="size-full object-cover"
          @error="markBroken(url)"
        >
        <div
          v-else
          class="grid size-full place-items-center text-[var(--md-sys-color-on-surface-variant)]"
          aria-hidden="true"
        >
          <UIcon name="i-lucide-image-off" class="size-6 opacity-65" />
        </div>

        <span
          v-if="index === 0"
          data-testid="merchant-product-cover-badge"
          class="absolute top-2 left-2 rounded-full bg-[var(--md-sys-color-primary)] px-2 py-0.5 text-[11px] font-semibold text-[var(--md-sys-color-on-primary)] shadow-sm"
        >
          {{ t('merchant.products.editor.gallery.coverBadge') }}
        </span>
        <span
          v-else
          class="absolute top-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium tabular-nums text-white"
        >
          {{ index + 1 }}
        </span>

        <div
          v-if="!disabled"
          class="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-gradient-to-t from-black/75 via-black/45 to-transparent px-2 pt-5 pb-1.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
        >
          <button
            v-if="index > 0"
            type="button"
            :data-testid="`merchant-product-image-cover-${index}`"
            class="cursor-pointer rounded bg-white/20 px-1.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-xs transition-colors hover:bg-white/35"
            @click="setAsCover(index)"
          >
            {{ t('merchant.products.editor.gallery.setAsCover') }}
          </button>
          <span v-else class="w-1" />

          <div class="flex items-center gap-0.5">
            <button
              type="button"
              :data-testid="`merchant-product-image-up-${index}`"
              :disabled="index === 0 || undefined"
              :aria-label="t('merchant.products.editor.gallery.moveLeft')"
              class="grid size-6 cursor-pointer place-items-center rounded text-white transition-colors hover:bg-white/25 disabled:pointer-events-none disabled:opacity-35"
              @click="moveImage(index, -1)"
            >
              <UIcon name="i-lucide-chevron-left" class="size-3.5" />
            </button>
            <button
              type="button"
              :data-testid="`merchant-product-image-down-${index}`"
              :disabled="index === modelValue.length - 1 || undefined"
              :aria-label="t('merchant.products.editor.gallery.moveRight')"
              class="grid size-6 cursor-pointer place-items-center rounded text-white transition-colors hover:bg-white/25 disabled:pointer-events-none disabled:opacity-35"
              @click="moveImage(index, 1)"
            >
              <UIcon name="i-lucide-chevron-right" class="size-3.5" />
            </button>
            <button
              type="button"
              :data-testid="`merchant-product-image-remove-${index}`"
              :aria-label="t('merchant.products.editor.gallery.remove')"
              class="grid size-6 cursor-pointer place-items-center rounded text-white transition-colors hover:bg-[var(--md-sys-color-error)] hover:text-[var(--md-sys-color-on-error)]"
              @click="removeImage(index)"
            >
              <UIcon name="i-lucide-trash-2" class="size-3.5" />
            </button>
          </div>
        </div>
      </div>

      <!-- 添加商品图片方格（上半区直传 / 拖放，底栏从我的文件选择） -->
      <div
        v-if="canAddMoreImages"
        data-testid="merchant-product-image-add-tile"
        class="flex aspect-square flex-col overflow-hidden rounded-[var(--md-sys-shape-medium)] border border-dashed transition-colors"
        :class="imageDragOver
          ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/25'
          : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]/50'"
        @dragover.prevent="imageDragOver = true"
        @dragleave.prevent="imageDragOver = false"
        @drop.prevent="onImageDrop"
      >
        <button
          type="button"
          data-testid="product-gallery-upload-btn"
          :disabled="isImageUploading || undefined"
          class="flex flex-1 cursor-pointer flex-col items-center justify-center gap-1 px-2 text-center text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-primary-container)]/15 hover:text-[var(--md-sys-color-primary)] disabled:pointer-events-none disabled:opacity-60"
          @click="triggerLocalImageUpload"
        >
          <span
            v-if="isImageUploading"
            class="size-5 animate-spin rounded-full border-2 border-current border-r-transparent"
            aria-hidden="true"
          />
          <UIcon v-else name="i-lucide-image-plus" class="size-5" />
          <span>{{ isImageUploading ? t('merchant.products.editor.gallery.uploadingCount', { count: pendingImageUploads }) : t('merchant.products.editor.gallery.uploadLocal') }}</span>
        </button>
        <button
          type="button"
          data-testid="product-gallery-library-btn"
          class="flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1 border-t border-dashed border-[var(--md-sys-color-outline-variant)]/75 px-2 text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-secondary-container)]/50 hover:text-[var(--md-sys-color-on-secondary-container)]"
          @click="openImageLibrary"
        >
          <UIcon name="i-lucide-folder-open" class="size-3.5 shrink-0" />
          <span class="truncate">{{ t('merchant.products.editor.gallery.pickFromLibrary') }}</span>
        </button>
      </div>

      <!-- 添加主图视频方格（未配置时并列展示：上半区直传 / 拖放，底栏从我的文件选择） -->
      <div
        v-if="!safeVideoSrc && !isVideoUploading && !disabled"
        data-testid="product-video-dropzone"
        class="flex aspect-square flex-col overflow-hidden rounded-[var(--md-sys-shape-medium)] border border-dashed transition-colors"
        :class="videoDragOver
          ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/25'
          : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]/40'"
        @dragover.prevent="videoDragOver = true"
        @dragleave.prevent="videoDragOver = false"
        @drop.prevent="onVideoDrop"
      >
        <button
          type="button"
          data-testid="product-video-upload-btn"
          :disabled="videoUploadClosed || undefined"
          class="flex flex-1 cursor-pointer flex-col items-center justify-center gap-1 px-2 text-center text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-primary-container)]/15 hover:text-[var(--md-sys-color-primary)] disabled:pointer-events-none disabled:opacity-50"
          @click="triggerLocalVideoUpload"
        >
          <UIcon name="i-lucide-clapperboard" class="size-5" />
          <span class="leading-tight">{{ t('merchant.products.editor.video.uploadLocal') }}</span>
          <span class="text-[11px] font-normal opacity-75">{{ t('merchant.products.editor.video.optionalBadge') }}</span>
        </button>
        <button
          type="button"
          data-testid="product-video-library-btn"
          class="flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1 border-t border-dashed border-[var(--md-sys-color-outline-variant)]/75 px-2 text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-secondary-container)]/50 hover:text-[var(--md-sys-color-on-secondary-container)]"
          @click="openVideoLibrary"
        >
          <UIcon name="i-lucide-folder-open" class="size-3.5 shrink-0" />
          <span class="truncate">{{ t('merchant.products.editor.video.pickFromLibrary') }}</span>
        </button>
      </div>
    </div>

    <p v-if="rulesSummary" class="text-[11px] leading-relaxed text-[var(--md-sys-color-on-surface-variant)]/85">
      {{ rulesSummary }}
    </p>

    <p v-if="uploadError" role="alert" data-testid="product-gallery-upload-error" class="text-xs text-[var(--md-sys-color-error)]">
      {{ uploadError }}
    </p>

    <input
      ref="fileInput"
      type="file"
      multiple
      :accept="imageAccept"
      class="hidden"
      data-testid="product-gallery-file-input"
      @change="onImageFilesSelected"
    >

    <input
      ref="videoFileInput"
      type="file"
      :accept="videoAccept"
      class="hidden"
      data-testid="product-video-file-input"
      @change="onVideoFileSelected"
    >

    <MediaAssetLibraryDialog
      v-if="libraryOpen"
      v-model:open="libraryOpen"
      :kind="libraryKind"
      :multiple="libraryKind === 'IMAGE'"
      :max="libraryKind === 'IMAGE' ? remainingSlots : 1"
      :used-ids="activeUsedIds"
      :purpose="libraryKind === 'IMAGE' ? 'add' : 'select'"
      @select="onLibrarySelectSingle"
      @select-many="onLibrarySelectMany"
    />

    <ModalDialog
      :open="videoPreviewOpen && Boolean(safeVideoSrc)"
      :title="t('merchant.products.editor.video.previewTitle')"
      icon="i-lucide-clapperboard"
      max-width="46rem"
      data-testid="product-video-preview-dialog"
      @close="videoPreviewOpen = false"
    >
      <div v-if="safeVideoSrc" class="aspect-video w-full overflow-hidden rounded-[var(--md-sys-shape-medium)] bg-black">
        <ShowcaseVideoPlayer
          :src="safeVideoSrc"
          :poster="videoPosterSrc || undefined"
          :title="productTitle || t('merchant.products.editor.video.previewTitle')"
          :active="videoPreviewOpen"
          test-id-prefix="merchant-product-video"
        />
      </div>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="videoPreviewOpen = false">
          {{ t('common.close') }}
        </button>
      </template>
    </ModalDialog>
  </div>
</template>
