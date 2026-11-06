<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useMediaAssetAccess } from '../../../composables/content/useMediaAssetAccess'
import type { MediaAssetSummary } from '../../../features/content/model/media-asset'

const props = withDefaults(defineProps<{
  asset: MediaAssetSummary
  defer?: boolean
  compact?: boolean
  /** Selection cards cannot contain a second interactive control inside their button. */
  interactive?: boolean
}>(), {
  defer: false,
  compact: false,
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
const fileOnly = computed(() => !['IMAGE', 'VIDEO', 'AUDIO'].includes(props.asset.kind))
const kindIcon = computed(() => ({
  IMAGE: 'i-lucide-image',
  VIDEO: 'i-lucide-film',
  AUDIO: 'i-lucide-music-2',
  ARCHIVE: 'i-lucide-file-archive'
} as Partial<Record<MediaAssetSummary['kind'], string>>)[props.asset.kind] ?? 'i-lucide-file-text')
const kindLabel = computed(() => t(`creator.mediaAsset.kind.${props.asset.kind}`))
const detailText = computed(() => {
  const details = [formatBytes(props.asset.byteSize)]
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
    <span class="grid size-11 shrink-0 place-items-center rounded-lg bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]">
      <UIcon :name="kindIcon" class="size-6" />
    </span>
    <div class="min-w-0">
      <p class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]" :title="asset.originalFilename">
        {{ asset.originalFilename }}
      </p>
      <p class="mt-0.5 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ kindLabel }} · {{ detailText }}
      </p>
    </div>
  </div>
  <div v-else ref="root" data-testid="media-asset-preview" class="min-w-0">
    <div
      class="relative grid w-full place-items-center overflow-hidden bg-[var(--md-sys-color-surface-container-high)]"
      :class="compact ? 'aspect-video min-h-24' : 'aspect-video min-h-32 max-h-72'"
      :inert="!interactive"
    >
      <img
        v-if="previewType === 'image' && access.url.value && !mediaFailed"
        :src="access.url.value"
        :alt="asset.originalFilename"
        class="size-full object-contain"
        referrerpolicy="no-referrer"
        @error="previewError"
      >
      <video
        v-else-if="previewType === 'video' && access.url.value && !mediaFailed"
        :src="access.url.value"
        class="size-full object-contain"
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

    <div class="min-w-0 px-3 py-2.5">
      <p class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]" :title="asset.originalFilename">
        {{ asset.originalFilename }}
      </p>
      <p class="mt-0.5 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ kindLabel }} · {{ asset.mimeType }}
      </p>
      <p class="mt-0.5 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ detailText }}
      </p>
    </div>
  </div>
</template>
