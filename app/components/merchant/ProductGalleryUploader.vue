<script setup lang="ts">
/**
 * 商品主图可视化网格上传与排序组件。
 *
 * 统一「封面主图」与「商品图册」为同一组有序图片：第 1 张自动作为商品封面（coverUrl），
 * 支持本地多文件上传、从个人媒体库多选添加、设为首图及左右调序。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import MediaAssetLibraryDialog from '../content/editor/MediaAssetLibraryDialog.vue'
import { useFileUpload } from '../../composables/ui/useFileUpload'
import type { MediaAssetSummary } from '../../features/content/model/media-asset'
import { PRODUCT_MAX_IMAGES } from '../../features/commerce/model/product'
import { extractMediaAssetId, mediaAssetContentUrl } from '../../utils/media-asset-url'
import { resolveErrorMessage } from '../../utils/error-message'
import { safeImageUrl } from '../../utils/safe-url'

const props = withDefaults(defineProps<{
  modelValue: string[]
  disabled?: boolean
}>(), {
  disabled: false
})

const emit = defineEmits<{
  'update:modelValue': [value: string[]]
  'uploading-change': [uploading: boolean]
}>()

const { t } = useI18n()
const { upload, accept } = useFileUpload()

const fileInput = ref<HTMLInputElement | null>(null)
const libraryOpen = ref(false)
const pendingUploads = ref(0)
const uploadError = ref<string | null>(null)
const brokenUrls = ref<Record<string, boolean>>({})

const remainingSlots = computed(() => Math.max(0, PRODUCT_MAX_IMAGES - props.modelValue.length))
const canAddMore = computed(() => remainingSlots.value > 0 && !props.disabled)
const isUploading = computed(() => pendingUploads.value > 0)

watch(isUploading, (val) => {
  emit('uploading-change', val)
})

const usedAssetIds = computed(() => {
  const ids: string[] = []
  for (const url of props.modelValue) {
    const id = extractMediaAssetId(url)
    if (id) ids.push(id)
  }
  return ids
})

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

function triggerLocalUpload() {
  if (!canAddMore.value) return
  uploadError.value = null
  fileInput.value?.click()
}

async function onFilesSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const selected = Array.from(input.files ?? []).slice(0, remainingSlots.value)
  input.value = ''
  if (!selected.length) return

  uploadError.value = null
  pendingUploads.value += selected.length
  const uploaded: string[] = []

  for (const file of selected) {
    try {
      const url = await upload(file, { visibility: 'public' })
      uploaded.push(url)
    } catch (err) {
      uploadError.value = resolveErrorMessage(err, t, 'merchant.products.editor.gallery.uploadFailed')
    } finally {
      pendingUploads.value = Math.max(0, pendingUploads.value - 1)
    }
  }

  if (uploaded.length) appendUniqueUrls(uploaded)
}

function openLibrary() {
  if (!canAddMore.value) return
  uploadError.value = null
  libraryOpen.value = true
}

function onLibrarySelectMany(assets: MediaAssetSummary[]) {
  appendUniqueUrls(assets.map(asset => mediaAssetContentUrl(asset.id)))
}

function onLibrarySelectSingle(asset: MediaAssetSummary) {
  appendUniqueUrls([mediaAssetContentUrl(asset.id)])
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
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          {{ t('merchant.products.editor.gallery.title') }}
          <span class="ml-1.5 text-xs font-normal tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
            ({{ modelValue.length }} / {{ PRODUCT_MAX_IMAGES }})
          </span>
        </h3>
        <p class="mt-0.5 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('merchant.products.editor.gallery.hint', { max: PRODUCT_MAX_IMAGES }) }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="product-gallery-upload-btn"
          :disabled="!canAddMore || undefined"
          class="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-surface)] transition-colors hover:border-[var(--md-sys-color-primary)] hover:text-[var(--md-sys-color-primary)] disabled:pointer-events-none disabled:opacity-45"
          @click="triggerLocalUpload"
        >
          <UIcon name="i-lucide-upload" class="size-3.5" />
          {{ isUploading ? t('merchant.products.editor.gallery.uploadingCount', { count: pendingUploads }) : t('merchant.products.editor.gallery.uploadLocal') }}
        </button>
        <button
          type="button"
          data-testid="product-gallery-library-btn"
          :disabled="!canAddMore || undefined"
          class="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-surface)] transition-colors hover:border-[var(--md-sys-color-primary)] hover:text-[var(--md-sys-color-primary)] disabled:pointer-events-none disabled:opacity-45"
          @click="openLibrary"
        >
          <UIcon name="i-lucide-images" class="size-3.5" />
          {{ t('merchant.products.editor.gallery.pickFromLibrary') }}
        </button>
      </div>
    </div>

    <div class="grid grid-cols-3 gap-2.5 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8">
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
              class="grid size-6 cursor-pointer place-items-center rounded text-white transition-colors hover:bg-[var(--md-sys-color-error)]"
              @click="removeImage(index)"
            >
              <UIcon name="i-lucide-trash-2" class="size-3.5" />
            </button>
          </div>
        </div>
      </div>

      <button
        v-if="canAddMore"
        type="button"
        data-testid="merchant-product-image-add-tile"
        class="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[var(--md-sys-shape-medium)] border border-dashed border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]/60 p-3 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:border-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-primary-container)]/20 hover:text-[var(--md-sys-color-primary)]"
        @click="triggerLocalUpload"
      >
        <span
          v-if="isUploading"
          class="size-5 animate-spin rounded-full border-2 border-current border-r-transparent"
          aria-hidden="true"
        />
        <UIcon v-else name="i-lucide-plus" class="size-6" />
        <span>{{ isUploading ? t('merchant.products.editor.gallery.uploadingCount', { count: pendingUploads }) : t('merchant.products.editor.gallery.uploadLocal') }}</span>
      </button>
    </div>

    <p v-if="uploadError" role="alert" data-testid="product-gallery-upload-error" class="text-xs text-[var(--md-sys-color-error)]">
      {{ uploadError }}
    </p>

    <input
      ref="fileInput"
      type="file"
      multiple
      :accept="accept"
      class="hidden"
      data-testid="product-gallery-file-input"
      @change="onFilesSelected"
    >

    <MediaAssetLibraryDialog
      v-model:open="libraryOpen"
      kind="IMAGE"
      multiple
      :max="remainingSlots"
      :used-ids="usedAssetIds"
      purpose="add"
      @select="onLibrarySelectSingle"
      @select-many="onLibrarySelectMany"
    />
  </div>
</template>
