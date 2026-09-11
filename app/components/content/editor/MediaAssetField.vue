<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { lookupMediaAssets } from '../../../features/content/api/content-media-assets'
import {
  MEDIA_ASSET_KIND_BY_FIELD,
  type MediaAssetFieldKind,
  type MediaAssetSummary
} from '../../../features/content/model/media-asset'
import { useMediaUpload, type MediaUploadTaskView } from '../../../composables/content/useMediaUpload'
import MediaAssetLibraryDialog from './MediaAssetLibraryDialog.vue'
import MediaAssetPreview from './MediaAssetPreview.vue'

const props = withDefaults(defineProps<{
  modelValue: string
  label: string
  kind?: MediaAssetFieldKind
  required?: boolean
  testId?: string
}>(), {
  kind: 'image',
  required: false,
  testId: 'media-asset-field'
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const { t } = useI18n()
const config = useRuntimeConfig()
const input = ref<HTMLInputElement | null>(null)
const libraryOpen = ref(false)
const selectedAsset = shallowRef<MediaAssetSummary | null>(null)
const restoring = ref(false)
const restoreFailed = ref(false)
const { tasks, pending, createTask, recover } = useMediaUpload()
const currentTaskId = ref<string | null>(null)
const current = computed(() => tasks.value.find(task => task.id === currentTaskId.value) ?? null)
const acceptedTypes = computed(() => ({
  image: 'image/jpeg,image/png,image/gif,image/webp',
  video: 'video/mp4,video/webm,video/ogg,video/quicktime',
  audio: 'audio/mpeg,audio/mp4,audio/flac,audio/ogg,audio/wav,audio/x-wav,audio/aac',
  subtitle: '.vtt,.srt,.ttml,text/plain',
  lyrics: '.lrc,.ttml,text/plain'
}[props.kind]))
const mediaKind = computed(() => MEDIA_ASSET_KIND_BY_FIELD[props.kind])
const uploadBusy = computed(() => Boolean(current.value && ['initializing', 'uploading', 'completing', 'canceling'].includes(current.value.status)))
let restoreGeneration = 0

function optimisticAsset(task: MediaUploadTaskView, assetId: string): MediaAssetSummary {
  return {
    id: assetId,
    originalFilename: task.fileName,
    kind: mediaKind.value,
    mimeType: task.task.file.type || 'application/octet-stream',
    byteSize: task.byteSize,
    width: null,
    height: null,
    durationMs: null,
    status: 'READY',
    createdAt: new Date().toISOString(),
    previewable: false
  }
}

function chooseFile(): void {
  input.value?.click()
}

function openLibrary(): void {
  libraryOpen.value = true
}

async function restoreAsset(assetId: string, optimistic?: MediaAssetSummary): Promise<void> {
  const generation = ++restoreGeneration
  selectedAsset.value = optimistic ?? null
  restoring.value = !optimistic
  restoreFailed.value = false
  try {
    const [asset] = await lookupMediaAssets([assetId], {
      apiBase: config.public.apiBase as string | undefined
    })
    if (generation !== restoreGeneration || props.modelValue !== assetId) return
    if (asset) selectedAsset.value = asset
    else if (!optimistic) restoreFailed.value = true
  } catch {
    if (generation !== restoreGeneration || props.modelValue !== assetId) return
    if (!optimistic) restoreFailed.value = true
  } finally {
    if (generation === restoreGeneration) restoring.value = false
  }
}

async function completeTask(task: MediaUploadTaskView): Promise<void> {
  const assetId = task.task.completion?.assetId ?? task.task.session?.assetId
  if (!assetId) return
  const optimistic = optimisticAsset(task, assetId)
  selectedAsset.value = optimistic
  emit('update:modelValue', assetId)
  await restoreAsset(assetId, optimistic)
}

async function selected(event: Event): Promise<void> {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''
  if (!file) return

  const recoverable = pending.value.find(record =>
    record.fingerprint.name === file.name
    && record.fingerprint.size === file.size
    && record.fingerprint.lastModified === file.lastModified
  )
  const task = recoverable
    ? recover(file, recoverable, mediaKind.value)
    : createTask(file, mediaKind.value)
  currentTaskId.value = task.id
  try {
    await task.start()
    const view = tasks.value.find(item => item.id === task.id)
    if (view) await completeTask(view)
  } catch {
    // UploadTask exposes a sanitized error and keeps retry controls available below.
  }
}

function retry(task: MediaUploadTaskView): void {
  void task.task.start().then(async () => {
    const view = tasks.value.find(item => item.id === task.id) ?? task
    await completeTask(view)
  }).catch(() => undefined)
}

function selectFromLibrary(asset: MediaAssetSummary): void {
  restoreGeneration += 1
  selectedAsset.value = asset
  restoreFailed.value = false
  currentTaskId.value = null
  emit('update:modelValue', asset.id)
}

function remove(): void {
  restoreGeneration += 1
  selectedAsset.value = null
  restoreFailed.value = false
  currentTaskId.value = null
  emit('update:modelValue', '')
}

watch(() => props.modelValue, (assetId) => {
  if (!assetId) {
    restoreGeneration += 1
    selectedAsset.value = null
    restoring.value = false
    restoreFailed.value = false
    return
  }
  if (selectedAsset.value?.id === assetId) return
  void restoreAsset(assetId)
}, { immediate: true })
</script>

<template>
  <div :data-testid="props.testId" class="space-y-1.5">
    <label class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
      {{ label }}<span v-if="required" aria-hidden="true" class="text-[var(--md-sys-color-error)]"> *</span>
    </label>
    <input ref="input" type="file" class="sr-only" :accept="acceptedTypes" @change="selected">

    <div v-if="selectedAsset" class="overflow-hidden rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]">
      <MediaAssetPreview :asset="selectedAsset" />
      <div class="flex items-center justify-end gap-1 border-t border-[var(--md-sys-color-outline-variant)] px-2 py-1.5">
        <button type="button" data-testid="media-asset-replace-upload" :disabled="uploadBusy" class="grid size-9 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40" :title="t('creator.mediaAsset.replaceUpload')" :aria-label="t('creator.mediaAsset.replaceUpload')" @click="chooseFile">
          <UIcon name="i-lucide-upload" class="size-4" />
        </button>
        <button type="button" data-testid="media-asset-replace-library" :disabled="uploadBusy" class="grid size-9 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40" :title="t('creator.mediaAsset.replaceLibrary')" :aria-label="t('creator.mediaAsset.replaceLibrary')" @click="openLibrary">
          <UIcon name="i-lucide-library" class="size-4" />
        </button>
        <button type="button" data-testid="media-asset-remove" class="grid size-9 place-items-center rounded-full text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]" :title="t('creator.mediaAsset.remove')" :aria-label="t('creator.mediaAsset.remove')" @click="remove">
          <UIcon name="i-lucide-trash-2" class="size-4" />
        </button>
      </div>
    </div>

    <div v-else-if="restoring" data-testid="media-asset-restoring" class="flex min-h-32 items-center justify-center gap-2 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] text-sm text-[var(--md-sys-color-on-surface-variant)]">
      <span class="size-5 animate-spin rounded-full border-2 border-current border-r-transparent" />
      {{ t('creator.mediaAsset.restoring') }}
    </div>

    <div v-else class="grid min-h-32 place-items-center rounded-lg border border-dashed border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-low)] px-3 py-4 text-center">
      <div>
        <UIcon :name="kind === 'image' ? 'i-lucide-image-plus' : kind === 'video' ? 'i-lucide-file-video' : kind === 'audio' ? 'i-lucide-file-audio' : 'i-lucide-file-plus'" class="mx-auto size-7 text-[var(--md-sys-color-on-surface-variant)]" />
        <p v-if="restoreFailed" role="alert" class="mt-2 text-xs text-[var(--md-sys-color-error)]">{{ t('creator.mediaAsset.restoreFailed') }}</p>
        <div class="mt-3 flex flex-wrap justify-center gap-2">
          <button type="button" data-testid="media-asset-upload" :disabled="uploadBusy" class="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--md-sys-color-primary)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-primary)] disabled:opacity-40" @click="chooseFile">
            <UIcon name="i-lucide-upload" class="size-4" />
            {{ t('creator.mediaAsset.upload') }}
          </button>
          <button type="button" data-testid="media-asset-library" :disabled="uploadBusy" class="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--md-sys-color-outline)] px-4 text-sm font-semibold text-[var(--md-sys-color-primary)] disabled:opacity-40" @click="openLibrary">
            <UIcon name="i-lucide-library" class="size-4" />
            {{ t('creator.mediaAsset.chooseLibrary') }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="current && current.status !== 'completed'" class="space-y-1" data-testid="media-upload-task">
      <div class="h-1.5 overflow-hidden rounded-full bg-[var(--md-sys-color-surface-container-highest)]">
        <div class="h-full bg-[var(--md-sys-color-primary)] transition-[width]" :style="{ width: `${Math.round(current.progress * 100)}%` }" />
      </div>
      <div class="flex min-h-8 items-center justify-between gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
        <span class="min-w-0 truncate">{{ current.fileName }} · {{ Math.round(current.progress * 100) }}%</span>
        <div class="flex shrink-0 items-center gap-1">
          <button v-if="current.status === 'uploading'" type="button" class="grid size-8 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)]" :title="t('content.uploader.actions.pause')" :aria-label="t('content.uploader.actions.pause')" @click="current.task.pause()"><UIcon name="i-lucide-pause" class="size-3.5" /></button>
          <button v-if="current.status === 'paused'" type="button" class="grid size-8 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)]" :title="t('content.uploader.actions.resume')" :aria-label="t('content.uploader.actions.resume')" @click="current.task.resume()"><UIcon name="i-lucide-play" class="size-3.5" /></button>
          <button v-if="current.status === 'failed'" type="button" class="grid size-8 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)]" :title="t('content.uploader.actions.retry')" :aria-label="t('content.uploader.actions.retry')" @click="retry(current)"><UIcon name="i-lucide-refresh-cw" class="size-3.5" /></button>
          <button v-if="!['completed', 'canceled'].includes(current.status)" type="button" class="grid size-8 place-items-center rounded-full text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]" :title="t('content.uploader.actions.cancel')" :aria-label="t('content.uploader.actions.cancel')" @click="current.task.cancel()"><UIcon name="i-lucide-x" class="size-3.5" /></button>
        </div>
      </div>
      <p v-if="current.error" role="alert" class="text-xs text-[var(--md-sys-color-error)]">{{ current.error.message }}</p>
    </div>

    <MediaAssetLibraryDialog
      :open="libraryOpen"
      :kind="mediaKind"
      :selected="selectedAsset"
      @update:open="libraryOpen = $event"
      @select="selectFromLibrary"
    />
  </div>
</template>
