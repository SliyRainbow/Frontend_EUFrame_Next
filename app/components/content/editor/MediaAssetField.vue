<script setup lang="ts">
import { computed, defineAsyncComponent, ref, shallowRef, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { lookupMediaAssets } from '../../../features/media/api/assets'
import {
  MEDIA_ASSET_KIND_BY_FIELD,
  type MediaAssetFieldKind,
  type MediaAssetSummary
} from '../../../features/media/model/asset'
import {
  DOWNLOAD_POLICIES,
  isDownloadPolicy,
  type DownloadPolicy
} from '../../../features/content/model/downloadSettings'
import { useMediaUpload, type MediaUploadTaskView } from '../../../composables/media/useMediaUpload'
import { useUploadPolicy } from '../../../composables/system/useUploadPolicy'
import MediaAssetPreview from './MediaAssetPreview.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import UMdSelect from '../../ui/UMdSelect.vue'

const MediaAssetLibraryDialog = defineAsyncComponent(() => import('./MediaAssetLibraryDialog.vue'))

const props = withDefaults(defineProps<{
  modelValue: string
  label: string
  kind?: MediaAssetFieldKind
  required?: boolean
  layout?: 'card' | 'row'
  showDownloadPolicy?: boolean
  downloadPolicy?: DownloadPolicy
  testId?: string
}>(), {
  kind: 'image',
  required: false,
  layout: 'card',
  showDownloadPolicy: false,
  downloadPolicy: 'ALLOW',
  testId: 'media-asset-field'
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  /** 用户新选定了一个资源（上传完成或从资源库选）；游戏据文件名预填平台与架构 */
  'asset-picked': [asset: { id: string, originalFilename: string }]
  'update:downloadPolicy': [policy: DownloadPolicy]
}>()

const { t } = useI18n()
const config = useRuntimeConfig()
const input = ref<HTMLInputElement | null>(null)
const libraryOpen = ref(false)
const previewOpen = ref(false)
const selectedAsset = shallowRef<MediaAssetSummary | null>(null)
const canPreview = computed(() => selectedAsset.value?.previewable
  && ['IMAGE', 'VIDEO', 'AUDIO'].includes(selectedAsset.value.kind))
/** 选的文件不合上传设置时的原因（格式或大小），就地告诉作者 */
const rejection = ref('')
const restoring = ref(false)
const restoreFailed = ref(false)
const { tasks, pending, createTask, recover } = useMediaUpload()
const currentTaskId = ref<string | null>(null)
const current = computed(() => tasks.value.find(task => task.id === currentTaskId.value) ?? null)
// 文件框的种类与上传设置的类别同名（image、video…）
const policy = useUploadPolicy()
const downloadOptions = computed(() => DOWNLOAD_POLICIES.map(value => ({
  value,
  label: t(`download.settings.policies.${value}`)
})))
const acceptedTypes = computed(() => policy.accept(props.kind))

function onDownloadPolicyChange(next: string): void {
  if (isDownloadPolicy(next)) emit('update:downloadPolicy', next)
}
const uploadClosed = computed(() => policy.closed(props.kind))
const mediaKind = computed(() => MEDIA_ASSET_KIND_BY_FIELD[props.kind])
const uploadBusy = computed(() => Boolean(current.value && ['initializing', 'uploading', 'completing', 'canceling'].includes(current.value.status)))
const { sessionKey } = useAuthSession()
const identity = computed(() => JSON.stringify([sessionKey.value, props.kind]))
const reads = useRequestScope(identity)
const uploads = useRequestScope(identity)
watch(identity, () => {
  selectedAsset.value = null
  currentTaskId.value = null
  libraryOpen.value = restoring.value = restoreFailed.value = false
  previewOpen.value = false
  rejection.value = ''
}, { flush: 'sync' })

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
  previewOpen.value = false
  input.value?.click()
}

function openLibrary(): void {
  previewOpen.value = false
  libraryOpen.value = true
}

async function restoreAsset(assetId: string, optimistic?: MediaAssetSummary): Promise<void> {
  const request = reads.begin(true)
  selectedAsset.value = optimistic ?? null
  restoring.value = !optimistic
  restoreFailed.value = false
  try {
    const [asset] = await lookupMediaAssets([assetId], {
      apiBase: config.public.apiBase as string | undefined,
      signal: request.signal
    })
    if (!request.current() || props.modelValue !== assetId) return
    if (asset) selectedAsset.value = asset
    else if (!optimistic) restoreFailed.value = true
  } catch {
    if (!request.current() || props.modelValue !== assetId) return
    if (!optimistic) restoreFailed.value = true
  } finally {
    if (request.current()) restoring.value = false
    request.finish()
  }
}

async function completeTask(task: MediaUploadTaskView): Promise<void> {
  const assetId = task.task.completion?.assetId ?? task.task.session?.assetId
  if (!assetId) return
  const optimistic = optimisticAsset(task, assetId)
  selectedAsset.value = optimistic
  emit('update:modelValue', assetId)
  emit('asset-picked', { id: assetId, originalFilename: task.fileName })
  await restoreAsset(assetId, optimistic)
}

async function selected(event: Event): Promise<void> {
  const target = event.target as HTMLInputElement
  const chosen = target.files?.[0]
  target.value = ''
  rejection.value = ''
  if (!chosen) return
  // 选文件框的 accept 只是提示，「所有文件」里仍可能选到别的；类型由服务端按扩展名确定
  rejection.value = policy.problem(chosen, props.kind)
  if (rejection.value) return
  const file = chosen

  const recoverable = pending.value.find(record =>
    record.fingerprint.name === file.name
    && record.fingerprint.size === file.size
    && record.fingerprint.lastModified === file.lastModified
  )
  const task = recoverable
    ? recover(file, recoverable, mediaKind.value)
    : createTask(file, mediaKind.value)
  currentTaskId.value = task.id
  const request = uploads.begin(true)
  try {
    await task.start()
    if (!request.current() || currentTaskId.value !== task.id) return
    const view = tasks.value.find(item => item.id === task.id)
    if (view) await completeTask(view)
  } catch {
    // UploadTask exposes a sanitized error and keeps retry controls available below.
  } finally { request.finish() }
}

async function retry(task: MediaUploadTaskView): Promise<void> {
  const request = uploads.begin(true)
  try {
    await task.task.start()
    if (!request.current() || currentTaskId.value !== task.id) return
    const view = tasks.value.find(item => item.id === task.id) ?? task
    await completeTask(view)
  } catch {
    // UploadTask owns retry/error presentation.
  } finally { request.finish() }
}

function selectFromLibrary(asset: MediaAssetSummary): void {
  reads.invalidate()
  uploads.invalidate()
  selectedAsset.value = asset
  restoring.value = false
  restoreFailed.value = false
  currentTaskId.value = null
  emit('update:modelValue', asset.id)
  emit('asset-picked', { id: asset.id, originalFilename: asset.originalFilename })
}

function remove(): void {
  previewOpen.value = false
  reads.invalidate()
  uploads.invalidate()
  selectedAsset.value = null
  restoring.value = false
  restoreFailed.value = false
  currentTaskId.value = null
  emit('update:modelValue', '')
}

watch(() => props.modelValue, (assetId) => {
  previewOpen.value = false
  if (!assetId) {
    reads.invalidate()
    uploads.invalidate()
    currentTaskId.value = null
    selectedAsset.value = null
    restoring.value = false
    restoreFailed.value = false
    return
  }
  if (selectedAsset.value?.id === assetId) return
  uploads.invalidate()
  currentTaskId.value = null
  void restoreAsset(assetId)
}, { immediate: true })
</script>

<template>
  <div :data-testid="props.testId" class="media-asset-field min-w-0 space-y-1.5" :class="{ 'media-asset-field--row': layout === 'row' }">
    <div class="flex min-h-5 items-center justify-between gap-2">
      <label class="min-w-0 truncate text-sm font-medium leading-5 text-[var(--md-sys-color-on-surface)]">
        {{ label }}<span v-if="required" aria-hidden="true" class="text-[var(--md-sys-color-error)]"> *</span>
      </label>
      <div v-if="showDownloadPolicy && modelValue" class="-my-0.5 flex shrink-0 items-center gap-1">
        <UIcon name="i-lucide-download" class="size-3.5 text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />
        <UMdSelect
          size="xs"
          :model-value="downloadPolicy"
          :options="downloadOptions"
          :aria-label="t('download.settings.permissionFor', { name: label })"
          :test-id="`${props.testId}-policy`"
          @update:model-value="onDownloadPolicyChange"
        />
      </div>
    </div>
    <input ref="input" type="file" class="sr-only" :accept="acceptedTypes" @change="selected">

    <div v-if="selectedAsset" class="media-asset-field__control media-asset-field__selection overflow-hidden rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]">
      <MediaAssetPreview class="min-w-0 flex-1" :asset="selectedAsset" :layout="layout" defer />
      <div class="media-asset-field__actions flex shrink-0 items-center justify-end gap-1 px-2 py-1.5">
        <button v-if="layout === 'row' && canPreview" type="button" data-testid="media-asset-open-preview" class="grid size-9 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)]" :title="t('creator.mediaAsset.openPreview')" :aria-label="t('creator.mediaAsset.openPreview')" @click="previewOpen = true">
          <UIcon name="i-lucide-eye" class="size-4" />
        </button>
        <button type="button" data-testid="media-asset-replace-upload" :disabled="uploadBusy || uploadClosed" class="grid size-9 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40" :title="t('creator.mediaAsset.replaceUpload')" :aria-label="t('creator.mediaAsset.replaceUpload')" @click="chooseFile">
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

    <div v-else-if="restoring" data-testid="media-asset-restoring" class="media-asset-field__control flex items-center justify-center gap-2 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] text-sm text-[var(--md-sys-color-on-surface-variant)]" :class="{ 'min-h-32': layout === 'card' }">
      <span class="size-5 animate-spin rounded-full border-2 border-current border-r-transparent" />
      {{ t('creator.mediaAsset.restoring') }}
    </div>

    <div v-else class="media-asset-field__control media-asset-field__empty grid place-items-center rounded-lg border border-dashed border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-low)] px-3 py-3 text-center" :class="{ 'min-h-32': layout === 'card' }">
      <div :class="{ 'w-full': layout === 'row' }">
        <UIcon v-if="layout === 'card'" :name="kind === 'image' ? 'i-lucide-image-plus' : kind === 'video' ? 'i-lucide-file-video' : kind === 'audio' ? 'i-lucide-file-audio' : kind === 'archive' ? 'i-lucide-file-archive' : 'i-lucide-file-plus'" class="mx-auto size-7 text-[var(--md-sys-color-on-surface-variant)]" />
        <div class="media-asset-field__choices flex flex-wrap justify-center gap-2" :class="{ 'mt-3': layout === 'card' }">
          <button type="button" data-testid="media-asset-upload" :disabled="uploadBusy || uploadClosed" class="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--md-sys-color-primary)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-primary)] disabled:opacity-40" @click="chooseFile">
            <UIcon name="i-lucide-upload" class="size-4" />
            {{ t('creator.mediaAsset.upload') }}
          </button>
          <button type="button" data-testid="media-asset-library" :disabled="uploadBusy" class="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--md-sys-color-outline)] px-4 text-sm font-semibold text-[var(--md-sys-color-primary)] disabled:opacity-40" @click="openLibrary">
            <UIcon name="i-lucide-library" class="size-4" />
            {{ t('creator.mediaAsset.chooseLibrary') }}
          </button>
        </div>
        <p v-if="layout === 'card'" data-testid="media-asset-rules" class="mt-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ policy.hint(kind) }}
        </p>
      </div>
    </div>

    <p v-if="layout === 'row' && !selectedAsset && !restoring" data-testid="media-asset-rules" class="px-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
      {{ policy.hint(kind) }}
    </p>
    <p v-if="!selectedAsset && restoreFailed" role="alert" class="text-xs text-[var(--md-sys-color-error)]">
      {{ t('creator.mediaAsset.restoreFailed') }}
    </p>
    <p v-if="rejection" role="alert" data-testid="media-asset-rejection" class="text-xs text-[var(--md-sys-color-error)]">
      {{ rejection }}
    </p>

    <div v-if="current && current.status !== 'completed'" class="space-y-1" data-testid="media-upload-task">
      <div class="h-1.5 overflow-hidden rounded-full bg-[var(--md-sys-color-surface-container-highest)]">
        <div class="h-full bg-[var(--md-sys-color-primary)] transition-[width]" :style="{ width: `${Math.round(current.progress * 100)}%` }" />
      </div>
      <div class="flex min-h-8 items-center justify-between gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
        <span class="min-w-0 truncate">{{ current.fileName }} · {{ Math.round(current.progress * 100) }}%</span>
        <div class="flex shrink-0 items-center gap-1">
          <button v-if="current.status === 'uploading'" type="button" class="grid size-8 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)]" :title="t('uploader.actions.pause')" :aria-label="t('uploader.actions.pause')" @click="current.task.pause()">
            <UIcon name="i-lucide-pause" class="size-3.5" />
          </button>
          <button v-if="current.status === 'paused'" type="button" class="grid size-8 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)]" :title="t('uploader.actions.resume')" :aria-label="t('uploader.actions.resume')" @click="current.task.resume()">
            <UIcon name="i-lucide-play" class="size-3.5" />
          </button>
          <button v-if="current.status === 'failed'" type="button" class="grid size-8 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)]" :title="t('uploader.actions.retry')" :aria-label="t('uploader.actions.retry')" @click="retry(current)">
            <UIcon name="i-lucide-refresh-cw" class="size-3.5" />
          </button>
          <button v-if="!['completed', 'canceled'].includes(current.status)" type="button" class="grid size-8 place-items-center rounded-full text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]" :title="t('uploader.actions.cancel')" :aria-label="t('uploader.actions.cancel')" @click="current.task.cancel()">
            <UIcon name="i-lucide-x" class="size-3.5" />
          </button>
        </div>
      </div>
      <p v-if="current.error" role="alert" class="text-xs text-[var(--md-sys-color-error)]">
        {{ current.error.message }}
      </p>
    </div>

    <MediaAssetLibraryDialog
      v-if="libraryOpen"
      :open="libraryOpen"
      :kind="mediaKind"
      :selected="selectedAsset"
      @update:open="libraryOpen = $event"
      @select="selectFromLibrary"
    />
    <ModalDialog :open="previewOpen" :title="t('creator.mediaAsset.openPreview')" max-width="56rem" data-testid="media-asset-preview-dialog" @close="previewOpen = false">
      <MediaAssetPreview v-if="previewOpen && selectedAsset" :key="selectedAsset.id" :asset="selectedAsset" layout="preview">
        <template #actions>
          <button type="button" class="h-8 rounded-full px-3 text-sm font-medium text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-highest)]" @click="previewOpen = false">
            {{ t('common.close') }}
          </button>
        </template>
      </MediaAssetPreview>
    </ModalDialog>
  </div>
</template>

<style scoped>
.media-asset-field__actions { border-top: 1px solid var(--md-sys-color-outline-variant); }
.media-asset-field--row .media-asset-field__control { min-height: 6rem; }
.media-asset-field--row .media-asset-field__selection { display: flex; align-items: center; }
.media-asset-field--row .media-asset-field__actions { border-top: 0; gap: 0; padding-inline: 0 0.25rem; }
.media-asset-field--row .media-asset-field__choices { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); max-width: 22rem; margin-inline: auto; }
.media-asset-field--row .media-asset-field__choices button { height: auto; min-height: 2.5rem; justify-content: center; padding: 0.375rem 0.5rem; line-height: 1.25rem; }
</style>
