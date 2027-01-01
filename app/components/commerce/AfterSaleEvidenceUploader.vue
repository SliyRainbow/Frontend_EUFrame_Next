<script setup lang="ts">
/**
 * 售后私有凭证图片上传组件（买家申请、买家申诉、店主拒绝反证共用）。
 *
 * <p>严格以 `PRIVATE_IMAGE` 走 `/api/v1/media/uploads` 分片上传管线，绝不使用 `PUBLIC_IMAGE`：
 * 快递面单与包装照片常含买家手机号和收货地址，仅允许订单买家、店铺与平台管理员鉴权访问。
 * 前端预检与后端 `AfterSaleEvidenceMediaPort` 保持一致：最多 6 张、单张不超过 15 MB、
 * 仅允许 JPEG / PNG / WebP。</p>
 */
import { computed, onScopeDispose, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useMediaUpload } from '../../composables/media/useMediaUpload'
import { useImageLightbox } from '../../composables/ui/useImageLightbox'
import {
  AFTER_SALE_EVIDENCE_ALLOWED_MIME_TYPES,
  AFTER_SALE_EVIDENCE_MAX_BYTES,
  AFTER_SALE_MAX_EVIDENCE_IMAGES
} from '../../features/commerce/model/afterSale'
import type { UploadTask } from '../../runtime/mediaUpload.client'
import { batchUploadSlots } from '../../runtime/mediaUploadSlots.client'
import { resolveErrorMessage } from '../../utils/errorMessage'
import { mediaAssetContentUrl } from '../../utils/mediaAssetUrl'
import { safeImageUrl } from '../../utils/safeUrl'

const MAX_MB = Math.round(AFTER_SALE_EVIDENCE_MAX_BYTES / (1024 * 1024))
const ALLOWED_MIME_SET = new Set<string>(AFTER_SALE_EVIDENCE_ALLOWED_MIME_TYPES)
const ACCEPT_ATTRIBUTE = AFTER_SALE_EVIDENCE_ALLOWED_MIME_TYPES.join(',')

const props = withDefaults(defineProps<{
  /** 已上传并按提交顺序排列的私有媒体资产 ID 列表。 */
  modelValue: string[]
  disabled?: boolean
  max?: number
  label?: string
  hint?: string
  testIdPrefix?: string
}>(), {
  disabled: false,
  max: AFTER_SALE_MAX_EVIDENCE_IMAGES,
  label: undefined,
  hint: undefined,
  testIdPrefix: 'after-sale-evidence'
})

const emit = defineEmits<{
  'update:modelValue': [value: string[]]
  'uploading-change': [uploading: boolean]
}>()

const { t } = useI18n()
const { openImageLightbox } = useImageLightbox()
const uploader = useMediaUpload({ storage: null })

const fileInput = ref<HTMLInputElement | null>(null)
const dragOver = ref(false)
const pendingUploads = ref(0)
const uploadError = ref<string | null>(null)
const brokenIds = ref<Record<string, boolean>>({})
let disposed = false
onScopeDispose(() => {
  disposed = true
})

const activeTasks = computed(() =>
  uploader.tasks.value.filter(task =>
    ['initializing', 'uploading', 'completing'].includes(task.status)
  )
)
const isUploading = computed(() => uploader.activeCount.value > 0 || pendingUploads.value > 0)
const remainingSlots = computed(() => Math.max(0, props.max - props.modelValue.length - Math.max(activeTasks.value.length, pendingUploads.value)))
const canAddMore = computed(() => remainingSlots.value > 0 && !props.disabled)

watch(isUploading, (val) => {
  emit('uploading-change', val)
})

watch(() => props.modelValue.length, (length) => {
  if (length === 0 && !isUploading.value) {
    uploadError.value = null
  }
})

const resolvedLabel = computed(() => props.label ?? t('pages.afterSales.evidence.label'))
const resolvedHint = computed(() => props.hint ?? t('pages.afterSales.evidence.hint', { max: props.max, maxMb: MAX_MB }))

function previewSrc(assetId: string): string {
  const safe = safeImageUrl(mediaAssetContentUrl(assetId))
  return safe && !brokenIds.value[assetId] ? safe : ''
}

function markBroken(assetId: string) {
  brokenIds.value = { ...brokenIds.value, [assetId]: true }
}

function triggerFilePick() {
  if (!canAddMore.value) return
  uploadError.value = null
  fileInput.value?.click()
}

function validateFile(file: File): string | null {
  const normalizedMime = file.type.trim().toLowerCase()
  if (!ALLOWED_MIME_SET.has(normalizedMime)) {
    return t('pages.afterSales.evidence.invalidType')
  }
  if (file.size <= 0 || file.size > AFTER_SALE_EVIDENCE_MAX_BYTES) {
    return t('pages.afterSales.evidence.fileTooLarge', { maxMb: MAX_MB })
  }
  return null
}

function appendAssetIds(assetIds: string[]) {
  const next = [...props.modelValue]
  for (const assetId of assetIds) {
    const cleaned = assetId.trim()
    if (!cleaned || next.includes(cleaned) || next.length >= props.max) continue
    next.push(cleaned)
  }
  if (next.length > props.modelValue.length) {
    emit('update:modelValue', next)
  }
}

async function uploadBatch(files: File[]) {
  if (!files.length || props.disabled) return
  uploadError.value = null

  const validFiles: File[] = []
  let firstError: string | null = null

  for (const file of files) {
    const problem = validateFile(file)
    if (problem) {
      firstError ??= problem
      continue
    }
    validFiles.push(file)
  }

  const slots = remainingSlots.value
  if (validFiles.length > slots) {
    firstError ??= t('pages.afterSales.evidence.tooMany', { max: props.max })
  }

  const batch = validFiles.slice(0, slots)
  if (firstError) uploadError.value = firstError
  if (!batch.length) return

  pendingUploads.value += batch.length
  const results = Array.from<string | null>({ length: batch.length }).fill(null)

  await Promise.all(batch.map((file, index) =>
    batchUploadSlots.run(async () => {
      if (disposed) {
        pendingUploads.value = Math.max(0, pendingUploads.value - 1)
        return
      }
      // 严格以 PRIVATE_IMAGE 上传，绝不公开暴露面单或隐私照片
      const task = uploader.createTask(file, 'IMAGE', 'PRIVATE_IMAGE')
      try {
        await task.start()
        if (disposed) return
        const assetId = task.completion?.assetId
        if (task.status === 'completed' && assetId) {
          results[index] = assetId
        } else if (task.status !== 'canceled') {
          uploadError.value = resolveErrorMessage(task.error, t, 'pages.afterSales.evidence.uploadFailed')
        }
      } catch (err) {
        if (!disposed && task.status !== 'canceled') {
          uploadError.value = resolveErrorMessage(err, t, 'pages.afterSales.evidence.uploadFailed')
        }
      } finally {
        uploader.removeTask(task)
        pendingUploads.value = Math.max(0, pendingUploads.value - 1)
      }
    })
  ))

  if (disposed) return
  const uploaded = results.filter((assetId): assetId is string => assetId !== null)
  if (uploaded.length) appendAssetIds(uploaded)
}

function onFilesSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const selected = Array.from(input.files ?? [])
  input.value = ''
  if (selected.length) void uploadBatch(selected)
}

function onDrop(event: DragEvent) {
  dragOver.value = false
  if (!canAddMore.value) return
  const dropped = Array.from(event.dataTransfer?.files ?? [])
  if (dropped.length) void uploadBatch(dropped)
}

function cancelTask(task: UploadTask) {
  uploader.removeTask(task)
}

function removeEvidence(index: number) {
  if (props.disabled || index < 0 || index >= props.modelValue.length) return
  uploadError.value = null
  emit('update:modelValue', props.modelValue.filter((_, idx) => idx !== index))
}

function openPreview(index: number) {
  const images = props.modelValue.map((assetId, idx) => ({
    id: assetId,
    src: mediaAssetContentUrl(assetId),
    alt: t('pages.afterSales.evidence.imageAlt', { index: idx + 1 })
  }))
  openImageLightbox({
    title: resolvedLabel.value,
    images,
    index
  })
}
</script>

<template>
  <div :data-testid="`${testIdPrefix}-uploader`" class="space-y-2">
    <div class="flex items-center justify-between gap-2">
      <span class="ui-dialog-field-label">{{ resolvedLabel }}</span>
      <span
        :data-testid="`${testIdPrefix}-count`"
        class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]"
      >
        {{ modelValue.length }}/{{ max }}
      </span>
    </div>

    <div class="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
      <!-- 已上传凭证缩略图 -->
      <div
        v-for="(assetId, index) in modelValue"
        :key="assetId"
        :data-testid="`${testIdPrefix}-tile-${index}`"
        class="group relative aspect-square overflow-hidden rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-outline-variant)]/75 bg-[var(--md-sys-color-surface-container)]"
      >
        <button
          type="button"
          :data-testid="`${testIdPrefix}-preview-${index}`"
          :aria-label="t('pages.afterSales.evidence.previewImage', { index: index + 1 })"
          class="block size-full cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)]"
          @click="openPreview(index)"
        >
          <img
            v-if="previewSrc(assetId)"
            :src="previewSrc(assetId)"
            :alt="t('pages.afterSales.evidence.imageAlt', { index: index + 1 })"
            loading="lazy"
            decoding="async"
            class="size-full object-cover transition-transform duration-200 group-hover:scale-105"
            @error="markBroken(assetId)"
          >
          <span
            v-else
            class="grid size-full place-items-center text-[var(--md-sys-color-on-surface-variant)]"
            aria-hidden="true"
          >
            <UIcon name="i-lucide-image-off" class="size-5 opacity-65" />
          </span>
        </button>

        <button
          v-if="!disabled"
          type="button"
          :data-testid="`${testIdPrefix}-remove-${index}`"
          :aria-label="t('pages.afterSales.evidence.remove')"
          class="absolute top-1 right-1 grid size-6 cursor-pointer place-items-center rounded-full bg-black/65 text-white transition-colors hover:bg-[var(--md-sys-color-error)] hover:text-[var(--md-sys-color-on-error)]"
          @click="removeEvidence(index)"
        >
          <UIcon name="i-lucide-x" class="size-3.5" />
        </button>
      </div>

      <!-- 上传中进度卡片 -->
      <div
        v-for="item in activeTasks"
        :key="item.id"
        :data-testid="`${testIdPrefix}-uploading-card`"
        class="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-primary)]/60 bg-[var(--md-sys-color-surface-container)] p-2 text-center"
      >
        <UIcon name="i-lucide-loader-circle" class="size-4 animate-spin text-[var(--md-sys-color-primary)]" />
        <span class="text-[11px] font-medium tabular-nums text-[var(--md-sys-color-on-surface)]">
          {{ Math.round(item.progress) }}%
        </span>
        <div class="h-1 w-full overflow-hidden rounded-full bg-[var(--md-sys-color-surface-container-highest)]">
          <div
            class="h-full rounded-full bg-[var(--md-sys-color-primary)] transition-[width] duration-200"
            :style="{ width: `${Math.min(100, Math.max(4, item.progress))}%` }"
          />
        </div>
        <button
          type="button"
          :data-testid="`${testIdPrefix}-cancel-upload`"
          class="cursor-pointer text-[11px] font-medium text-[var(--md-sys-color-error)] hover:underline"
          @click="cancelTask(item.task)"
        >
          {{ t('common.cancel') }}
        </button>
      </div>

      <!-- 添加图片方格 -->
      <button
        v-if="canAddMore"
        type="button"
        :data-testid="`${testIdPrefix}-add-btn`"
        :aria-label="t('pages.afterSales.evidence.add')"
        class="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-[var(--md-sys-shape-medium)] border border-dashed px-1.5 text-center text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:border-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-primary-container)]/15 hover:text-[var(--md-sys-color-primary)]"
        :class="dragOver
          ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/25'
          : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]/50'"
        @click="triggerFilePick"
        @dragover.prevent="dragOver = true"
        @dragleave.prevent="dragOver = false"
        @drop.prevent="onDrop"
      >
        <UIcon name="i-lucide-image-plus" class="size-4" />
        <span class="leading-tight">{{ t('pages.afterSales.evidence.add') }}</span>
      </button>
    </div>

    <p class="m-0 text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">
      {{ resolvedHint }}
    </p>

    <p
      v-if="uploadError"
      role="alert"
      :data-testid="`${testIdPrefix}-error`"
      class="m-0 text-xs text-[var(--md-sys-color-error)]"
    >
      {{ uploadError }}
    </p>

    <input
      ref="fileInput"
      type="file"
      multiple
      :accept="ACCEPT_ATTRIBUTE"
      class="hidden"
      :data-testid="`${testIdPrefix}-file-input`"
      @change="onFilesSelected"
    >
  </div>
</template>
