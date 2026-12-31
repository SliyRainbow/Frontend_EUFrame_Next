<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import UMdSelect from '../../ui/UMdSelect.vue'
import GalleryImageCard from './GalleryImageCard.vue'
import MediaAssetLibraryDialog from './MediaAssetLibraryDialog.vue'
import {
  GALLERY_LAYOUTS,
  GALLERY_MAX_IMAGES,
  createGalleryImage,
  type ContentDraftValidationIssue,
  type GalleryImageDraft,
  type GalleryLayout
} from '../../../features/content/model/draft'
import {
  DOWNLOAD_POLICIES,
  isDownloadPolicy,
  resolveAssetDownloadPolicy,
  type ContentDownloadSettings,
  type DownloadPolicy
} from '../../../features/content/model/downloadSettings'
import type { MediaAssetSummary } from '../../../features/media/model/asset'
import { useUploadPolicy } from '../../../composables/system/useUploadPolicy'
import { siteImageSrc, transferFiles } from '../../../features/content/editor/richTextImage'
import { useGalleryImageUploads } from '../../../composables/content/useGalleryImageUploads'
import { useRadiogroup } from '../../../composables/ui/useRadiogroup'

const props = defineProps<{
  images: GalleryImageDraft[]
  layout: GalleryLayout
  coverAssetId: string
  issues: ContentDraftValidationIssue[]
  downloadSettings?: ContentDownloadSettings
}>()

const emit = defineEmits<{
  'update:images': [images: GalleryImageDraft[]]
  'update:layout': [layout: GalleryLayout]
  'update:coverAssetId': [assetId: string]
  'update:downloadPolicy': [assetId: string, policy: DownloadPolicy]
  'update:batchDownloadPolicy': [assetIds: string[], policy: DownloadPolicy]
}>()

const { t, locale } = useI18n()
const {
  radiogroupRef: layoutRadiogroupRef,
  radiogroupAttrs: layoutRadiogroupAttrs,
  optionAttrs: layoutOptionAttrs,
  onKeydown: onLayoutKeydown
} = useRadiogroup<GalleryLayout>({
  keys: GALLERY_LAYOUTS,
  activeKey: () => props.layout,
  onSelect: option => emit('update:layout', option)
})
const fileInput = ref<HTMLInputElement | null>(null)
const libraryOpen = ref(false)
const selectedIndex = ref<number | null>(null)
const dragFrom = ref<number | null>(null)
const dragTarget = ref<number | null>(null)
const notice = ref('')
const uploadPolicy = useUploadPolicy()
const accept = computed(() => uploadPolicy.accept('image'))

// 上传交付与用户操作可能落在同一轮里：以最近一次提交的列表为准，而不是还没随父组件刷新的 props
let latest = props.images
watch(() => props.images, (images) => { latest = images })

function commit(next: GalleryImageDraft[]): void {
  latest = next
  emit('update:images', next)
}

const uploads = useGalleryImageUploads({
  remaining: () => GALLERY_MAX_IMAGES - latest.length,
  onUploaded: assetIds => commit([...latest, ...assetIds.map(createGalleryImage)])
})

const selected = computed(() => selectedIndex.value === null ? null : props.images[selectedIndex.value] ?? null)
const listIssue = computed(() => props.issues.find(issue => issue.path === 'gallery.images'))
const downloadOptions = computed(() => DOWNLOAD_POLICIES.map(value => ({
  value,
  label: t(`download.settings.policies.${value}`)
})))
const batchPolicyValue = computed<string>(() => {
  if (!props.images.length) return 'ALLOW'
  const first = resolveAssetDownloadPolicy(props.downloadSettings, props.images[0]?.assetId)
  return props.images.every(image => resolveAssetDownloadPolicy(props.downloadSettings, image.assetId) === first)
    ? first
    : 'MIXED'
})
const batchDownloadOptions = computed(() => (
  batchPolicyValue.value === 'MIXED'
    ? [{ value: 'MIXED', label: t('creator.gallery.mixedDownloadPolicy') }, ...downloadOptions.value]
    : downloadOptions.value
))

function policyOf(assetId: string | undefined): DownloadPolicy {
  return resolveAssetDownloadPolicy(props.downloadSettings, assetId)
}

function updateSelectedPolicy(next: string) {
  if (!selected.value?.assetId || !isDownloadPolicy(next)) return
  emit('update:downloadPolicy', selected.value.assetId, next)
}

function updateBatchPolicy(next: string) {
  if (!isDownloadPolicy(next) || !props.images.length) return
  emit('update:batchDownloadPolicy', props.images.map(image => image.assetId).filter(Boolean), next)
}
const rejectionMessage = computed(() => {
  const rejection = uploads.rejection.value
  if (!rejection) return ''
  const parts: string[] = []
  if (rejection.unsupported.length) parts.push(t('creator.gallery.unsupported', { names: new Intl.ListFormat(locale.value, { type: 'conjunction' }).format(rejection.unsupported), rules: uploadPolicy.hint('image') }))
  if (rejection.overflow) parts.push(t('creator.gallery.overflow', { max: GALLERY_MAX_IMAGES, count: rejection.overflow }))
  return parts.join(' ')
})

/** 排队中（还没轮到名额）、上传中、已传完但在等前面的图、失败 */
function uploadStatusKey(status: string): 'queued' | 'uploading' | 'waiting' | 'failed' {
  if (status === 'failed') return 'failed'
  if (status === 'completed') return 'waiting'
  return status === 'idle' ? 'queued' : 'uploading'
}

function imageInvalid(index: number): boolean {
  const prefix = `gallery.images.${index}.`
  return props.issues.some(issue => issue.path.startsWith(prefix))
}

function previewUrl(image: GalleryImageDraft): string {
  return uploads.previewFor(image.assetId) ?? siteImageSrc(image.assetId)
}

/** 作品说明编辑器转过来的图片走这里：图集的图片只放图集区。 */
function addFiles(files: File[], source: 'picker' | 'description' = 'picker'): void {
  uploads.add(files)
  notice.value = source === 'description' ? t('creator.gallery.movedFromDescription', { count: files.length }) : ''
}

defineExpose({ addFiles })

function filesPicked(event: Event): void {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (files.length) addFiles(files)
}

const usedAssetIds = computed(() => props.images.map(image => image.assetId))

/**
 * 资源库多选的结果按点选顺序追加。弹窗已按剩余名额限量、已在图集里的不让选；
 * 这里仍按最新列表去重、截断——弹窗开着时后台上传可能已经占了名额。
 */
function addFromLibrary(assets: MediaAssetSummary[]): void {
  const present = new Set(latest.map(image => image.assetId))
  const fresh = assets.filter(asset => !present.has(asset.id))
  const accepted = fresh.slice(0, Math.max(0, GALLERY_MAX_IMAGES - latest.length))
  const overflow = fresh.length - accepted.length
  notice.value = overflow
    ? t('creator.gallery.overflow', { max: GALLERY_MAX_IMAGES, count: overflow })
    : fresh.length < assets.length ? t('creator.gallery.alreadyAdded') : ''
  if (accepted.length) commit([...latest, ...accepted.map(asset => createGalleryImage(asset.id))])
}

function moveTo(from: number, to: number): void {
  if (from === to || from < 0 || to < 0 || from >= latest.length || to >= latest.length) return
  const next = [...latest]
  const [moved] = next.splice(from, 1)
  if (!moved) return
  next.splice(to, 0, moved)
  commit(next)
  if (selectedIndex.value === from) selectedIndex.value = to
}

function remove(index: number): void {
  const removed = latest[index]
  if (!removed) return
  commit(latest.filter((_, imageIndex) => imageIndex !== index))
  if (removed.assetId === props.coverAssetId) emit('update:coverAssetId', '')
  if (selectedIndex.value === index) selectedIndex.value = null
  else if (selectedIndex.value !== null && selectedIndex.value > index) selectedIndex.value -= 1
}

function updateSelected(patch: Partial<GalleryImageDraft>): void {
  const index = selectedIndex.value
  if (index === null || !latest[index]) return
  commit(latest.map((image, imageIndex) => imageIndex === index ? { ...image, ...patch } : image))
}

function carriesFiles(event: DragEvent): boolean {
  return Boolean(event.dataTransfer?.types.includes('Files'))
}

function startDrag(index: number, event: DragEvent): void {
  dragFrom.value = index
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(index))
  }
}

function dragOver(event: DragEvent, index: number | null): void {
  if (event.dataTransfer) event.dataTransfer.dropEffect = carriesFiles(event) ? 'copy' : 'move'
  dragTarget.value = carriesFiles(event) ? null : index
}

function drop(event: DragEvent, index: number | null): void {
  if (carriesFiles(event)) addFiles(transferFiles(event.dataTransfer))
  else if (dragFrom.value !== null && index !== null) moveTo(dragFrom.value, index)
  endDrag()
}

function endDrag(): void {
  dragFrom.value = null
  dragTarget.value = null
}

function inputValue(event: Event): string {
  return (event.target as HTMLInputElement | HTMLTextAreaElement).value
}
</script>

<template>
  <section data-testid="gallery-image-editor" class="space-y-4" @dragover.prevent="dragOver($event, null)" @drop.prevent="drop($event, null)">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-base font-semibold">
          {{ t('creator.gallery.section') }}
        </h2>
        <p class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('creator.gallery.description') }}
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button data-testid="gallery-add-images" type="button" class="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--md-sys-color-secondary-container)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-secondary-container)] disabled:opacity-40" :disabled="images.length >= GALLERY_MAX_IMAGES" @click="fileInput?.click()">
          <UIcon name="i-lucide-image-plus" class="size-4" />
          {{ t('creator.gallery.add') }}
        </button>
        <button type="button" class="inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40" :disabled="images.length >= GALLERY_MAX_IMAGES" @click="libraryOpen = true">
          <UIcon name="i-lucide-library" class="size-4" />
          {{ t('creator.gallery.fromLibrary') }}
        </button>
      </div>
    </header>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <div ref="layoutRadiogroupRef" v-bind="layoutRadiogroupAttrs" :aria-label="t('creator.gallery.layout')" class="inline-flex rounded-full bg-[var(--md-sys-color-surface-container-high)] p-1" @keydown="onLayoutKeydown">
        <button v-for="option in GALLERY_LAYOUTS" :key="option" :data-testid="`gallery-layout-${option.toLowerCase()}`" type="button" v-bind="layoutOptionAttrs(option)" class="h-8 rounded-full px-3 text-sm font-medium" :class="layout === option ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]' : 'text-[var(--md-sys-color-on-surface-variant)]'" @click="emit('update:layout', option)">
          {{ t(`creator.gallery.layouts.${option}`) }}
        </button>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <div v-if="images.length" class="inline-flex h-9 items-center gap-2 rounded-full bg-[var(--md-sys-color-surface-container-low)] pl-3 pr-1.5 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
          <UIcon name="i-lucide-download" class="size-3.5 shrink-0 text-[var(--md-sys-color-primary)]" />
          <span>{{ t('creator.gallery.batchDownloadLabel') }}</span>
          <UMdSelect
            size="xs"
            :model-value="batchPolicyValue"
            :options="batchDownloadOptions"
            :aria-label="t('creator.gallery.batchDownloadLabel')"
            test-id="gallery-batch-download-policy"
            @update:model-value="updateBatchPolicy"
          />
        </div>
        <span data-testid="gallery-image-count" class="text-sm tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ t('creator.gallery.count', { count: images.length, max: GALLERY_MAX_IMAGES }) }}</span>
      </div>
    </div>

    <p v-if="listIssue" data-testid="gallery-images-issue" role="alert" class="text-sm text-[var(--md-sys-color-error)]">
      {{ t(`creator.gallery.issues.${listIssue.code}`, { max: GALLERY_MAX_IMAGES }) }}
    </p>
    <p v-if="notice || rejectionMessage" data-testid="gallery-notice" role="status" class="flex items-start gap-2 rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 py-2 text-sm">
      <UIcon name="i-lucide-info" class="mt-0.5 size-4 shrink-0" />
      <span class="min-w-0 flex-1">{{ [notice, rejectionMessage].filter(Boolean).join(' ') }}</span>
      <button type="button" class="grid size-6 shrink-0 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)]" :aria-label="t('creator.gallery.dismiss')" @click="notice = ''; uploads.clearRejection()">
        <UIcon name="i-lucide-x" class="size-3.5" />
      </button>
    </p>

    <button v-if="!images.length && !uploads.pending.value.length" data-testid="gallery-drop-zone" type="button" class="flex min-h-40 w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-4 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]" @click="fileInput?.click()">
      <UIcon name="i-lucide-images" class="size-7 text-[var(--md-sys-color-primary)]" />
      <span class="font-semibold text-[var(--md-sys-color-on-surface)]">{{ t('creator.gallery.empty') }}</span>
      <span>{{ t('creator.gallery.dropHint', { rules: uploadPolicy.hint('image') }) }}</span>
    </button>

    <ul v-else class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
      <li
        v-for="(image, index) in images"
        :key="image.imageId ?? `asset-${image.assetId}`"
        draggable="true"
        class="rounded-lg transition-transform motion-reduce:transition-none"
        :class="{ 'opacity-50': dragFrom === index, 'ring-2 ring-[var(--md-sys-color-primary)] ring-offset-2': dragTarget === index && dragFrom !== index }"
        @dragstart="startDrag(index, $event)"
        @dragover.prevent.stop="dragOver($event, index)"
        @drop.prevent.stop="drop($event, index)"
        @dragend="endDrag"
      >
        <GalleryImageCard
          :image="image"
          :index="index"
          :count="images.length"
          :preview-url="previewUrl(image)"
          :cover="image.assetId === coverAssetId"
          :selected="selectedIndex === index"
          :invalid="imageInvalid(index)"
          @select="selectedIndex = selectedIndex === index ? null : index"
          @move="moveTo(index, index + $event)"
          @set-cover="emit('update:coverAssetId', image.assetId)"
          @remove="remove(index)"
        />
      </li>
      <li v-for="item in uploads.pending.value" :key="item.id" :data-testid="`gallery-upload-${item.status}`" class="relative overflow-hidden rounded-lg bg-[var(--md-sys-color-surface-container-high)]">
        <img loading="lazy" decoding="async" :src="item.previewUrl" alt="" class="aspect-square w-full object-cover opacity-60">
        <div class="absolute inset-x-0 bottom-0 space-y-1 bg-[color-mix(in_srgb,var(--md-sys-color-surface-container-highest)_92%,transparent)] p-2 text-xs">
          <p class="truncate font-medium">
            {{ item.fileName }}
          </p>
          <div v-if="item.status !== 'failed'" class="h-1 overflow-hidden rounded-full bg-[var(--md-sys-color-surface-container-low)]">
            <div class="h-full bg-[var(--md-sys-color-primary)]" :style="{ width: `${Math.round(item.progress * 100)}%` }" />
          </div>
          <div class="flex items-center justify-between gap-2">
            <span :class="{ 'text-[var(--md-sys-color-error)]': item.status === 'failed' }">{{ t(`creator.gallery.uploadStatus.${uploadStatusKey(item.status)}`, { percent: Math.round(item.progress * 100) }) }}</span>
            <span class="flex gap-1">
              <button v-if="item.status === 'failed'" type="button" class="grid size-6 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-low)]" :aria-label="t('creator.gallery.retry')" @click="uploads.retry(item.id)"><UIcon name="i-lucide-refresh-cw" class="size-3.5" /></button>
              <button type="button" class="grid size-6 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-low)]" :aria-label="t('creator.gallery.cancelUpload')" @click="uploads.dismiss(item.id)"><UIcon name="i-lucide-x" class="size-3.5" /></button>
            </span>
          </div>
        </div>
      </li>
    </ul>

    <section v-if="selected && selectedIndex !== null" data-testid="gallery-image-details" class="grid gap-4 rounded-lg bg-[var(--md-sys-color-surface-container-low)] p-4 md:grid-cols-3">
      <h3 class="text-sm font-semibold md:col-span-3">
        {{ t('creator.gallery.details', { number: selectedIndex + 1 }) }}
      </h3>
      <label class="block space-y-1.5">
        <span class="block text-sm font-medium leading-5">{{ t('creator.gallery.imageTitle') }}</span>
        <input data-testid="gallery-image-title" :value="selected.title" maxlength="200" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="updateSelected({ title: inputValue($event) })">
      </label>
      <label class="block space-y-1.5">
        <span class="block text-sm font-medium leading-5">{{ t('creator.gallery.altText') }}</span>
        <input data-testid="gallery-image-alt" :value="selected.altText" maxlength="300" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" :placeholder="t('creator.gallery.altTextHelp')" @input="updateSelected({ altText: inputValue($event) })">
      </label>
      <UMdSelect
        size="md"
        :model-value="policyOf(selected.assetId)"
        :options="downloadOptions"
        :label="t('download.settings.permission')"
        test-id="gallery-image-download-policy"
        @update:model-value="updateSelectedPolicy"
      />
      <label class="block space-y-1.5 md:col-span-3">
        <span class="block text-sm font-medium leading-5">{{ t('creator.gallery.caption') }}</span>
        <textarea data-testid="gallery-image-caption" :value="selected.caption" maxlength="1000" rows="3" class="w-full resize-y rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="updateSelected({ caption: inputValue($event) })" />
      </label>
    </section>

    <input ref="fileInput" data-testid="gallery-file-input" type="file" multiple :accept="accept" class="sr-only" tabindex="-1" aria-hidden="true" @change="filesPicked">
    <MediaAssetLibraryDialog
      v-model:open="libraryOpen"
      kind="IMAGE"
      multiple
      purpose="add"
      :max="GALLERY_MAX_IMAGES - images.length"
      :used-ids="usedAssetIds"
      @select-many="addFromLibrary"
    />
  </section>
</template>
