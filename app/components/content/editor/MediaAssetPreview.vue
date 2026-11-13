<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useMediaAssetAccess } from '../../../composables/content/useMediaAssetAccess'
import type { MediaAssetSummary } from '../../../features/content/model/media-asset'

const props = withDefaults(defineProps<{
  asset: MediaAssetSummary
  defer?: boolean
  compact?: boolean
  layout?: 'card' | 'row' | 'preview'
  /** Selection cards cannot contain a second interactive control inside their button. */
  interactive?: boolean
}>(), {
  defer: false,
  compact: false,
  layout: 'card',
  interactive: true
})

const { t, locale } = useI18n()
const root = ref<HTMLElement | null>(null)
const active = ref(false)
const mediaFailed = ref(false)
const mounted = ref(false)
const access = useMediaAssetAccess()
let observer: IntersectionObserver | null = null

const previewType = computed<'image' | 'video' | 'audio' | null>(() => {
  if (!props.asset.previewable) return null
  if (props.asset.kind === 'IMAGE' && props.asset.mimeType.startsWith('image/')) return 'image'
  if (props.asset.kind === 'VIDEO' && props.asset.mimeType.startsWith('video/')) return 'video'
  if (props.asset.kind === 'AUDIO' && props.asset.mimeType.startsWith('audio/')) return 'audio'
  return null
})

/** 压缩包、文档、字幕这类文件没有画面可看，用一行紧凑的文件信息，不占 16:9 的预览框 */
const fileOnly = computed(() => props.layout === 'row' || !['IMAGE', 'VIDEO', 'AUDIO'].includes(props.asset.kind))
const kindIcon = computed(() => ({
  IMAGE: 'i-lucide-image',
  VIDEO: 'i-lucide-film',
  AUDIO: 'i-lucide-music-2',
  ARCHIVE: 'i-lucide-file-archive'
} as Partial<Record<MediaAssetSummary['kind'], string>>)[props.asset.kind] ?? 'i-lucide-file-text')
const kindLabel = computed(() => t(`creator.mediaAsset.kind.${props.asset.kind}`))
const detailText = computed(() => {
  const details = props.asset.byteSize > 0 ? [formatBytes(props.asset.byteSize)] : []
  if (props.asset.width != null && props.asset.height != null) {
    details.push(`${props.asset.width} x ${props.asset.height}`)
  }
  if (props.asset.durationMs != null) details.push(formatDuration(props.asset.durationMs))
  return details.join(' · ')
})

function formatBytes(bytes: number): string {
  const size = Math.max(0, bytes)
  if (size < 1024) return `${size} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = size / 1024
  let unit = units[0]!
  for (let index = 1; index < units.length && value >= 1024; index += 1) {
    value /= 1024
    unit = units[index]!
  }
  return `${new Intl.NumberFormat(locale.value, { maximumFractionDigits: value >= 10 ? 1 : 2 }).format(value)} ${unit}`
}

function formatDuration(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${minutes}:${String(seconds).padStart(2, '0')}`
}

function requestPreview(): void {
  // File rows never initialize video/audio players or request their signed URLs.
  if (props.layout === 'row' && props.asset.kind !== 'IMAGE') return
  if (!mounted.value || !active.value || !previewType.value || access.url.value || access.pending.value) return
  void access.resolve(props.asset.id).catch(() => undefined)
}

function previewError(): void {
  mediaFailed.value = true
}

watch(() => props.asset.id, () => {
  access.clear()
  mediaFailed.value = false
  requestPreview()
})
watch([active, previewType], requestPreview)

onMounted(() => {
  mounted.value = true
  if (!props.defer || typeof IntersectionObserver === 'undefined') {
    active.value = true
    requestPreview()
    return
  }
  observer = new IntersectionObserver((entries) => {
    if (!entries.some(entry => entry.isIntersecting)) return
    active.value = true
    observer?.disconnect()
    observer = null
  }, { rootMargin: '160px' })
  if (root.value) observer.observe(root.value)
})

onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div v-if="fileOnly" ref="root" data-testid="media-asset-preview" class="flex min-w-0 items-center gap-3 px-3 py-3">
    <span class="grid size-10 shrink-0 place-items-center overflow-hidden rounded-md bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]">
      <img v-if="previewType === 'image' && access.url.value && !mediaFailed" :src="access.url.value" alt="" class="size-full object-cover" loading="lazy" decoding="async" referrerpolicy="no-referrer" @error="previewError">
      <UIcon v-else :name="kindIcon" class="size-5" />
    </span>
    <div class="min-w-0">
      <p class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]" :title="asset.originalFilename">
        {{ asset.originalFilename }}
      </p>
      <p class="mt-0.5 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ kindLabel }}<template v-if="detailText"> · {{ detailText }}</template>
      </p>
    </div>
  </div>
  <div v-else ref="root" data-testid="media-asset-preview" class="min-w-0">
    <div
      class="media-preview-surface relative grid w-full place-items-center overflow-hidden bg-[var(--md-sys-color-surface-container-high)]"
      :class="{ 'media-preview-surface--audio': asset.kind === 'AUDIO', 'media-preview-surface--compact': compact, 'media-preview-surface--dialog': layout === 'preview' }"
      :inert="!interactive"
    >
      <img
        v-if="previewType === 'image' && access.url.value && !mediaFailed"
        loading="lazy"
        decoding="async"
        :src="access.url.value"
        :alt="asset.originalFilename"
        class="absolute inset-0 block size-full min-h-0 min-w-0 object-contain"
        referrerpolicy="no-referrer"
        @error="previewError"
      >
      <video
        v-else-if="previewType === 'video' && access.url.value && !mediaFailed"
        :src="access.url.value"
        class="absolute inset-0 block size-full min-h-0 min-w-0 object-contain"
        :controls="interactive"
        preload="metadata"
        @error="previewError"
      />
      <audio
        v-else-if="previewType === 'audio' && access.url.value && !mediaFailed"
        :src="access.url.value"
        class="w-[calc(100%-2rem)] max-w-lg"
        :controls="interactive"
        preload="metadata"
        @error="previewError"
      />
      <div v-else-if="access.pending.value && active" class="flex items-center gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)]" aria-live="polite">
        <span class="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
        {{ t('creator.mediaAsset.previewLoading') }}
      </div>
      <div v-else class="grid place-items-center gap-2 text-[var(--md-sys-color-on-surface-variant)]">
        <UIcon :name="kindIcon" :class="compact ? 'size-7' : 'size-9'" />
        <span v-if="mediaFailed || access.error.value" class="px-3 text-center text-xs">{{ t('creator.mediaAsset.previewFailed') }}</span>
      </div>
    </div>

    <div class="flex min-w-0 items-start gap-3 px-3 py-2.5">
      <div class="min-w-0 flex-1">
      <p class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]" :title="asset.originalFilename">
        {{ asset.originalFilename }}
      </p>
      <p class="mt-0.5 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ kindLabel }} · {{ asset.mimeType }}
      </p>
      <p v-if="detailText" class="mt-0.5 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ detailText }}
      </p>
      </div>
      <div v-if="$slots.actions" class="shrink-0"><slot name="actions" /></div>
    </div>
  </div>
</template>

<style scoped>
.media-preview-surface {
  aspect-ratio: 16 / 9;
  min-height: 8rem;
  max-height: 18rem;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
}
.media-preview-surface--compact { min-height: 6rem; max-height: none; }
/* Reserve room for the dialog title, file metadata and close action even in landscape. */
.media-preview-surface--dialog { min-height: 0; max-height: min(65dvh, calc(90dvh - 10rem)); }
.media-preview-surface--audio { aspect-ratio: auto; min-height: 5rem; max-height: none; padding-block: 0.75rem; }
</style>
