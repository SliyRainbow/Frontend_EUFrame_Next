<script setup lang="ts">
/**
 * 游戏投稿的宣传视频与实机截图编辑区（选填）：
 * 支持混合拖放或上传视频与图片、从媒体资源库多选导入、拖拽排序、视频弹窗/统一灯箱预览及一键将截图设为作品封面。
 * 详情页首屏会自动将宣传视频置于最前，随后衔接作品封面与其余截图。
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import GameShowcaseCard from './GameShowcaseCard.vue'
import {
  createGameShowcaseMedia,
  type ContentDraftValidationIssue,
  type GameShowcaseMediaDraft,
  type GameShowcaseMediaKind
} from '../../../features/content/model/draft'
import { GAME_LIMITS } from '../../../features/content/model/game'
import type { MediaAssetSummary } from '../../../features/media/model/asset'
import { useMediaAssetAccess } from '../../../composables/media/useMediaAssetAccess'
import { useUploadPolicy } from '../../../composables/system/useUploadPolicy'
import { useGameShowcaseUploads } from '../../../composables/content/useGameShowcaseUploads'
import type { LightboxImageItem } from '../../../composables/ui/useImageLightbox'
import { transferFiles } from '../../../features/content/editor/richTextImage'
import { mediaAssetContentUrl } from '../../../utils/mediaAssetUrl'
import { safeImageUrl, safeMediaUrl } from '../../../utils/safeUrl'

const ImageLightbox = defineAsyncComponent(() => import('../common/ImageLightbox.vue'))
const MediaAssetLibraryDialog = defineAsyncComponent(() => import('./MediaAssetLibraryDialog.vue'))

const props = defineProps<{
  media: GameShowcaseMediaDraft[]
  coverAssetId: string
  issues: ContentDraftValidationIssue[]
}>()

const emit = defineEmits<{
  'update:media': [media: GameShowcaseMediaDraft[]]
  'update:coverAssetId': [assetId: string]
}>()

const { t, locale } = useI18n()
const fileInput = ref<HTMLInputElement | null>(null)
const libraryOpen = ref(false)
const libraryKind = ref<GameShowcaseMediaKind>('IMAGE')
const dragFrom = ref<number | null>(null)
const dragTarget = ref<number | null>(null)
const notice = ref('')
const videoPreview = ref<{ url: string, title: string } | null>(null)
const imagePreview = ref<{ images: LightboxImageItem[], index: number } | null>(null)
const mediaAccess = useMediaAssetAccess()

const uploadPolicy = useUploadPolicy()
const accept = computed(() => [uploadPolicy.accept('image'), uploadPolicy.accept('video')].filter(Boolean).join(','))

let latest = props.media
watch(() => props.media, (media) => { latest = media })

function commit(next: GameShowcaseMediaDraft[]): void {
  latest = next
  emit('update:media', next)
}

const videoCount = computed(() => props.media.filter(item => item.kind === 'VIDEO').length)
const remainingTotal = () => GAME_LIMITS.media - latest.length
const remainingVideos = () => GAME_LIMITS.videos - latest.filter(item => item.kind === 'VIDEO').length

const uploads = useGameShowcaseUploads({
  remainingTotal,
  remainingVideos,
  onUploaded: items => commit([
    ...latest,
    ...items.map(({ assetId, kind }) => createGameShowcaseMedia(assetId, kind))
  ])
})

const listIssue = computed(() => props.issues.find(issue => issue.path === 'game.media'))
const usedAssetIds = computed(() => props.media.map(item => item.assetId))
const libraryMax = computed(() => {
  const totalSlots = Math.max(0, GAME_LIMITS.media - props.media.length)
  if (libraryKind.value === 'VIDEO') {
    return Math.min(totalSlots, Math.max(0, GAME_LIMITS.videos - videoCount.value))
  }
  return totalSlots
})

const dropRulesHint = computed(() => [uploadPolicy.hint('image'), uploadPolicy.hint('video')].filter(Boolean).join('；'))

const rejectionMessage = computed(() => {
  const rejection = uploads.rejection.value
  if (!rejection) return ''
  const parts: string[] = []
  if (rejection.unsupported.length) {
    parts.push(t('creator.game.showcase.unsupported', {
      names: new Intl.ListFormat(locale.value, { type: 'conjunction' }).format(rejection.unsupported),
      rules: dropRulesHint.value
    }))
  }
  if (rejection.videoOverflow) {
    parts.push(t('creator.game.showcase.videoOverflow', { max: GAME_LIMITS.videos, count: rejection.videoOverflow }))
  }
  if (rejection.overflow) {
    parts.push(t('creator.game.showcase.overflow', { max: GAME_LIMITS.media, count: rejection.overflow }))
  }
  return parts.join(' ')
})

function uploadStatusKey(status: string): 'queued' | 'uploading' | 'waiting' | 'failed' {
  if (status === 'failed') return 'failed'
  if (status === 'completed') return 'waiting'
  return status === 'idle' ? 'queued' : 'uploading'
}

function itemInvalid(index: number): boolean {
  const prefix = `game.media.${index}.`
  return props.issues.some(issue => issue.path.startsWith(prefix))
}

function filesPicked(event: Event): void {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (files.length) uploads.add(files)
}

function openLibrary(kind: GameShowcaseMediaKind): void {
  libraryKind.value = kind
  libraryOpen.value = true
}

function addFromLibrary(assets: MediaAssetSummary[]): void {
  const present = new Set(latest.map(item => item.assetId))
  const fresh = assets.filter(asset => !present.has(asset.id))
  let totalBudget = Math.max(0, GAME_LIMITS.media - latest.length)
  let videoBudget = Math.max(0, GAME_LIMITS.videos - latest.filter(item => item.kind === 'VIDEO').length)

  const accepted: GameShowcaseMediaDraft[] = []
  let overflow = 0
  let videoOverflow = 0

  for (const asset of fresh) {
    const kind: GameShowcaseMediaKind = asset.kind === 'VIDEO' ? 'VIDEO' : 'IMAGE'
    if (totalBudget <= 0) {
      overflow += 1
      continue
    }
    if (kind === 'VIDEO' && videoBudget <= 0) {
      videoOverflow += 1
      continue
    }
    totalBudget -= 1
    if (kind === 'VIDEO') videoBudget -= 1
    accepted.push(createGameShowcaseMedia(asset.id, kind))
  }

  if (videoOverflow) {
    notice.value = t('creator.game.showcase.videoOverflow', { max: GAME_LIMITS.videos, count: videoOverflow })
  } else if (overflow) {
    notice.value = t('creator.game.showcase.overflow', { max: GAME_LIMITS.media, count: overflow })
  } else if (fresh.length < assets.length) {
    notice.value = t('creator.game.showcase.alreadyAdded')
  } else {
    notice.value = ''
  }

  if (accepted.length) commit([...latest, ...accepted])
}

function moveTo(from: number, to: number): void {
  if (from === to || from < 0 || to < 0 || from >= latest.length || to >= latest.length) return
  const next = [...latest]
  const [moved] = next.splice(from, 1)
  if (!moved) return
  next.splice(to, 0, moved)
  commit(next)
}

function remove(index: number): void {
  if (!latest[index]) return
  commit(latest.filter((_, itemIndex) => itemIndex !== index))
}

function updateLabel(index: number, label: string): void {
  if (!latest[index]) return
  commit(latest.map((item, itemIndex) => itemIndex === index ? { ...item, label } : item))
}

function showcaseItemTitle(item: GameShowcaseMediaDraft, index: number): string {
  return item.label.trim() || t('creator.game.showcase.itemNumber', { number: index + 1 })
}

function openPreview(item: GameShowcaseMediaDraft, index: number, url: string): void {
  if (item.kind === 'VIDEO') {
    const safeVideo = safeMediaUrl(url, { allowBlob: true })
    if (!safeVideo) return
    videoPreview.value = { url: safeVideo, title: showcaseItemTitle(item, index) }
    return
  }

  const images: LightboxImageItem[] = []
  let targetIndex = 0
  props.media.forEach((entry, entryIndex) => {
    if (entry.kind !== 'IMAGE') return
    const rawUrl = entryIndex === index
      ? url
      : (uploads.previewFor(entry.assetId) || mediaAccess.peek(entry.assetId) || mediaAssetContentUrl(entry.assetId))
    const src = safeImageUrl(rawUrl)
    if (!src) return
    if (entryIndex === index) targetIndex = images.length
    const label = entry.label.trim()
    images.push({
      id: entry.key,
      src,
      alt: label || t('creator.game.showcase.itemNumber', { number: entryIndex + 1 }),
      caption: label || undefined
    })
  })
  if (!images.length) return
  imagePreview.value = { images, index: targetIndex }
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
  if (carriesFiles(event)) uploads.add(transferFiles(event.dataTransfer))
  else if (dragFrom.value !== null && index !== null) moveTo(dragFrom.value, index)
  endDrag()
}

function endDrag(): void {
  dragFrom.value = null
  dragTarget.value = null
}
</script>

<template>
  <section
    data-testid="game-showcase-editor"
    class="space-y-4"
    @dragover.prevent="dragOver($event, null)"
    @drop.prevent="drop($event, null)"
  >
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="text-base font-semibold">
            {{ t('creator.game.showcase.section') }}
          </h2>
          <span
            data-testid="game-showcase-count"
            class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2.5 py-0.5 text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]"
          >
            {{ t('creator.game.showcase.count', { count: media.length, max: GAME_LIMITS.media, videos: videoCount, maxVideos: GAME_LIMITS.videos }) }}
          </span>
        </div>
        <p class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('creator.game.showcase.description') }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          data-testid="game-showcase-upload"
          type="button"
          class="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--md-sys-color-secondary-container)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-secondary-container)] disabled:opacity-40"
          :disabled="media.length >= GAME_LIMITS.media"
          @click="fileInput?.click()"
        >
          <UIcon name="i-lucide-upload" class="size-4" />
          {{ t('creator.game.showcase.upload') }}
        </button>
        <button
          data-testid="game-showcase-library-image"
          type="button"
          class="inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40"
          :disabled="media.length >= GAME_LIMITS.media"
          @click="openLibrary('IMAGE')"
        >
          <UIcon name="i-lucide-images" class="size-4" />
          {{ t('creator.game.showcase.libraryImages') }}
        </button>
        <button
          data-testid="game-showcase-library-video"
          type="button"
          class="inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40"
          :disabled="media.length >= GAME_LIMITS.media || videoCount >= GAME_LIMITS.videos"
          @click="openLibrary('VIDEO')"
        >
          <UIcon name="i-lucide-film" class="size-4" />
          {{ t('creator.game.showcase.libraryVideos') }}
        </button>
      </div>
    </header>

    <p v-if="listIssue" data-testid="game-showcase-issue" role="alert" class="text-sm text-[var(--md-sys-color-error)]">
      {{ t(`creator.game.showcase.issues.${listIssue.code}`, { max: GAME_LIMITS.media, maxVideos: GAME_LIMITS.videos }) }}
    </p>

    <p
      v-if="notice || rejectionMessage"
      data-testid="game-showcase-notice"
      role="status"
      class="flex items-start gap-2 rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 py-2 text-sm"
    >
      <UIcon name="i-lucide-info" class="mt-0.5 size-4 shrink-0" />
      <span class="min-w-0 flex-1">{{ [notice, rejectionMessage].filter(Boolean).join(' ') }}</span>
      <button
        type="button"
        class="grid size-6 shrink-0 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)]"
        :aria-label="t('creator.game.showcase.dismiss')"
        @click="notice = ''; uploads.clearRejection()"
      >
        <UIcon name="i-lucide-x" class="size-3.5" />
      </button>
    </p>

    <button
      v-if="!media.length && !uploads.pending.value.length"
      data-testid="game-showcase-dropzone"
      type="button"
      class="flex min-h-32 w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-4 py-5 text-center text-sm text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:border-[var(--md-sys-color-primary)]"
      @click="fileInput?.click()"
    >
      <span class="inline-flex items-center gap-2 font-semibold text-[var(--md-sys-color-on-surface)]">
        <UIcon name="i-lucide-clapperboard" class="size-5 text-[var(--md-sys-color-primary)]" />
        {{ t('creator.game.showcase.empty') }}
      </span>
      <span class="text-xs">{{ t('creator.game.showcase.dropHint', { rules: dropRulesHint }) }}</span>
    </button>

    <ul v-else class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      <li
        v-for="(item, index) in media"
        :key="item.key"
        draggable="true"
        class="rounded-xl transition-transform motion-reduce:transition-none"
        :class="{
          'opacity-50': dragFrom === index,
          'ring-2 ring-[var(--md-sys-color-primary)] ring-offset-2': dragTarget === index && dragFrom !== index
        }"
        @dragstart="startDrag(index, $event)"
        @dragover.prevent.stop="dragOver($event, index)"
        @drop.prevent.stop="drop($event, index)"
        @dragend="endDrag"
      >
        <GameShowcaseCard
          :item="item"
          :index="index"
          :count="media.length"
          :local-preview-url="uploads.previewFor(item.assetId)"
          :cover="item.kind === 'IMAGE' && item.assetId === coverAssetId"
          :invalid="itemInvalid(index)"
          @move="moveTo(index, index + $event)"
          @preview="openPreview(item, index, $event)"
          @set-cover="emit('update:coverAssetId', item.assetId)"
          @remove="remove(index)"
          @update:label="updateLabel(index, $event)"
        />
      </li>

      <li
        v-for="pendingItem in uploads.pending.value"
        :key="pendingItem.id"
        :data-testid="`game-showcase-upload-${pendingItem.status}`"
        class="relative flex flex-col overflow-hidden rounded-xl bg-[var(--md-sys-color-surface-container)]"
      >
        <div class="relative aspect-video w-full overflow-hidden bg-[var(--md-sys-color-surface-container-highest)]">
          <video
            v-if="pendingItem.kind === 'VIDEO'"
            :src="pendingItem.previewUrl"
            muted
            playsinline
            preload="metadata"
            class="size-full object-cover opacity-60"
          />
          <img
            v-else
            loading="lazy"
            decoding="async"
            :src="pendingItem.previewUrl"
            alt=""
            class="size-full object-cover opacity-60"
          >
        </div>
        <div class="space-y-1.5 p-2.5 text-xs">
          <p class="truncate font-medium">
            {{ pendingItem.fileName }}
          </p>
          <div v-if="pendingItem.status !== 'failed'" class="h-1 overflow-hidden rounded-full bg-[var(--md-sys-color-surface-container-low)]">
            <div class="h-full bg-[var(--md-sys-color-primary)]" :style="{ width: `${Math.round(pendingItem.progress * 100)}%` }" />
          </div>
          <div class="flex items-center justify-between gap-2">
            <span :class="{ 'text-[var(--md-sys-color-error)]': pendingItem.status === 'failed' }">
              {{ t(`creator.gallery.uploadStatus.${uploadStatusKey(pendingItem.status)}`, { percent: Math.round(pendingItem.progress * 100) }) }}
            </span>
            <span class="flex gap-1">
              <button
                v-if="pendingItem.status === 'failed'"
                type="button"
                class="grid size-6 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)]"
                :aria-label="t('creator.gallery.retry')"
                @click="uploads.retry(pendingItem.id)"
              >
                <UIcon name="i-lucide-refresh-cw" class="size-3.5" />
              </button>
              <button
                type="button"
                class="grid size-6 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)]"
                :aria-label="t('creator.gallery.cancelUpload')"
                @click="uploads.dismiss(pendingItem.id)"
              >
                <UIcon name="i-lucide-x" class="size-3.5" />
              </button>
            </span>
          </div>
        </div>
      </li>
    </ul>

    <input
      ref="fileInput"
      data-testid="game-showcase-file-input"
      type="file"
      multiple
      :accept="accept"
      class="sr-only"
      tabindex="-1"
      aria-hidden="true"
      @change="filesPicked"
    >

    <MediaAssetLibraryDialog
      v-if="libraryOpen"
      v-model:open="libraryOpen"
      :kind="libraryKind"
      multiple
      purpose="add"
      :max="libraryMax"
      :used-ids="usedAssetIds"
      @select-many="addFromLibrary"
    />

    <ModalDialog
      :open="Boolean(videoPreview)"
      :title="videoPreview?.title ?? ''"
      max-width="56rem"
      closable
      :close-label="t('gallery.detail.close')"
      :footer="false"
      data-testid="game-showcase-video-preview"
      @close="videoPreview = null"
    >
      <div v-if="videoPreview" class="overflow-hidden rounded-xl bg-black">
        <video
          :src="videoPreview.url"
          controls
          playsinline
          class="aspect-video max-h-[72dvh] w-full bg-black object-contain"
        />
      </div>
    </ModalDialog>

    <ImageLightbox
      v-if="imagePreview"
      data-testid="game-showcase-image-preview"
      :images="imagePreview.images"
      :index="imagePreview.index"
      :title="imagePreview.images[imagePreview.index]?.alt || t('creator.game.showcase.section')"
      @select="imagePreview = { ...imagePreview, index: $event }"
      @close="imagePreview = null"
    />
  </section>
</template>
