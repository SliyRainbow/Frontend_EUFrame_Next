<script setup lang="ts">
/**
 * 音乐专辑元数据与单曲编辑器。
 *
 * 曲目歌词统一走对象存储文件直传（.lrc / .txt -> sourceAssetId），自动识别 LRC 时间轴与纯文本格式，
 * 支持毫秒级时间轴偏移微调及单曲音频/封面/歌词文件的就地下载条件设置；
 * 同时向下兼容老站历史内嵌文本歌词的只读展示与平滑替换。
 */
import { computed, reactive } from 'vue'
import { useI18n } from '#imports'
import UMdSelect from '../../ui/UMdSelect.vue'
import MediaAssetField from './MediaAssetField.vue'
import {
  createMusicTrack,
  inferLyricsFormatFromFilename,
  type LyricsFormat,
  type MusicLyricsDraft,
  type MusicTrackDraft
} from '../../../features/content/model/draft'
import {
  DOWNLOAD_POLICIES,
  isDownloadPolicy,
  resolveAssetDownloadPolicy,
  type ContentDownloadSettings,
  type DownloadPolicy
} from '../../../features/content/model/downloadSettings'

const props = withDefaults(defineProps<{
  albumTitle: string
  albumArtist: string
  releaseDate: string
  tracks: MusicTrackDraft[]
  downloadSettings?: ContentDownloadSettings
}>(), {
  downloadSettings: undefined
})

const emit = defineEmits<{
  'update:albumTitle': [value: string]
  'update:albumArtist': [value: string]
  'update:releaseDate': [value: string]
  'update:tracks': [tracks: MusicTrackDraft[]]
  'update:downloadPolicy': [assetId: string, policy: DownloadPolicy]
}>()

const { t } = useI18n()
const openLyrics = reactive<Record<string, boolean>>({})

const downloadOptions = computed(() => DOWNLOAD_POLICIES.map(value => ({
  value,
  label: t(`download.settings.policies.${value}`)
})))

const lyricsFormatOptions = computed(() => ([
  { value: 'LRC', label: t('creator.music.lyricsSection.formats.LRC') },
  { value: 'PLAIN', label: t('creator.music.lyricsSection.formats.PLAIN') }
]))

function policyOf(assetId: string | undefined): DownloadPolicy {
  return resolveAssetDownloadPolicy(props.downloadSettings, assetId)
}

function setPolicy(assetId: string | undefined, next: string) {
  if (assetId && isDownloadPolicy(next)) {
    emit('update:downloadPolicy', assetId, next)
  }
}

function trackKey(track: MusicTrackDraft, index: number): string {
  return track.trackId ?? `track-${index}`
}

function primaryLyrics(track: MusicTrackDraft): MusicLyricsDraft | null {
  if (!track.lyrics.length) return null
  return track.lyrics.find(item => item.defaultLyrics) ?? track.lyrics[0] ?? null
}

function hasLyrics(track: MusicTrackDraft): boolean {
  const item = primaryLyrics(track)
  return Boolean(item && (item.sourceAssetId.trim() || item.contentText.trim()))
}

function hasLegacyInlineLyrics(track: MusicTrackDraft): boolean {
  const item = primaryLyrics(track)
  return Boolean(item && !item.sourceAssetId.trim() && item.contentText.trim())
}

function isLyricsExpanded(track: MusicTrackDraft, index: number): boolean {
  const key = trackKey(track, index)
  return openLyrics[key] ?? hasLyrics(track)
}

function handleLyricsToggle(track: MusicTrackDraft, index: number, event: Event) {
  const details = event.target as HTMLDetailsElement
  openLyrics[trackKey(track, index)] = details.open
}

function lyricsSummaryBadge(track: MusicTrackDraft): string {
  const item = primaryLyrics(track)
  if (!item || (!item.sourceAssetId.trim() && !item.contentText.trim())) return ''
  if (!item.sourceAssetId.trim() && item.contentText.trim()) {
    return t('creator.music.lyricsSection.legacyBadge')
  }
  const formatLabel = item.format === 'LRC' ? 'LRC' : 'TXT'
  if (item.format === 'LRC' && item.offsetMs !== 0) {
    const sign = item.offsetMs > 0 ? '+' : ''
    return `${formatLabel} · ${sign}${item.offsetMs}ms`
  }
  return formatLabel
}

function addTrack() {
  emit('update:tracks', [...props.tracks, createMusicTrack(props.tracks.length)])
}

function removeTrack(index: number) {
  emit('update:tracks', props.tracks.filter((_, trackIndex) => trackIndex !== index))
}

function moveTrack(index: number, direction: -1 | 1) {
  const target = index + direction
  if (target < 0 || target >= props.tracks.length) return
  const next = [...props.tracks]
  const current = next[index]
  const replacement = next[target]
  if (!current || !replacement) return
  next[index] = replacement
  next[target] = current
  emit('update:tracks', next)
}

function updateTrack(index: number, patch: Partial<MusicTrackDraft>) {
  emit('update:tracks', props.tracks.map((track, trackIndex) => trackIndex === index ? { ...track, ...patch } : track))
}

function upsertPrimaryLyrics(index: number, patch: Partial<MusicLyricsDraft>) {
  const track = props.tracks[index]
  if (!track) return
  const current = primaryLyrics(track)
  const merged: MusicLyricsDraft = {
    ...(current?.lyricsId ? { lyricsId: current.lyricsId } : {}),
    languageTag: current?.languageTag || 'und',
    format: current?.format ?? 'LRC',
    contentText: current?.contentText ?? '',
    sourceAssetId: current?.sourceAssetId ?? '',
    offsetMs: current?.offsetMs ?? 0,
    defaultLyrics: true,
    ...patch
  }
  if (!merged.sourceAssetId.trim() && !merged.contentText.trim()) {
    updateTrack(index, { lyrics: [] })
    return
  }
  const rest = current ? track.lyrics.filter(item => item !== current) : []
  updateTrack(index, { lyrics: [merged, ...rest] })
}

function updateLyricsAsset(index: number, assetId: string) {
  const trimmed = assetId.trim()
  if (!trimmed) {
    removePrimaryLyrics(index)
    return
  }
  upsertPrimaryLyrics(index, { sourceAssetId: trimmed, contentText: '' })
}

/** Remove only the selected language. Other lyric languages and their credits remain intact. */
function removePrimaryLyrics(index: number) {
  const track = props.tracks[index]
  const current = track ? primaryLyrics(track) : null
  if (!track || !current) return
  const lyrics = track.lyrics.filter(item => item !== current)
  if (lyrics.length > 0 && !lyrics.some(item => item.defaultLyrics)) {
    const [first, ...rest] = lyrics
    lyrics.splice(0, lyrics.length, { ...first!, defaultLyrics: true }, ...rest)
  }
  updateTrack(index, { lyrics })
}

function onLyricsPicked(index: number, picked: { id: string, originalFilename: string }) {
  const format = inferLyricsFormatFromFilename(picked.originalFilename)
  upsertPrimaryLyrics(index, {
    sourceAssetId: picked.id,
    format,
    contentText: '',
    ...(format !== 'LRC' ? { offsetMs: 0 } : {})
  })
}

function updateLyricsFormat(index: number, format: LyricsFormat) {
  upsertPrimaryLyrics(index, {
    format,
    ...(format !== 'LRC' ? { offsetMs: 0 } : {})
  })
}

function updateLyricsOffset(index: number, event: Event) {
  const parsed = Number.parseInt((event.target as HTMLInputElement).value, 10)
  const clamped = Number.isFinite(parsed) ? Math.max(-60_000, Math.min(60_000, parsed)) : 0
  upsertPrimaryLyrics(index, { offsetMs: clamped })
}

function clearLegacyLyrics(index: number) {
  removePrimaryLyrics(index)
}

function value(event: Event): string {
  return (event.target as HTMLInputElement | HTMLSelectElement).value
}

function numberValue(event: Event): number {
  return Number.parseInt((event.target as HTMLInputElement).value, 10) || 1
}
</script>

<template>
  <section data-testid="music-track-editor" class="space-y-5">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-base font-semibold">
          {{ t('creator.music.section') }}
        </h2>
        <p class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('creator.music.description') }}
        </p>
      </div>
      <button data-testid="add-music-track" type="button" class="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--md-sys-color-secondary-container)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-secondary-container)]" @click="addTrack">
        <UIcon name="i-lucide-plus" class="size-4" />
        {{ t('creator.music.addTrack') }}
      </button>
    </header>

    <div class="grid gap-4 md:grid-cols-3">
      <label class="block space-y-1.5">
        <span class="block text-sm font-medium leading-5">{{ t('creator.music.albumTitle') }}</span>
        <input data-testid="music-album-title" :value="albumTitle" maxlength="200" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="emit('update:albumTitle', value($event))">
      </label>
      <label class="block space-y-1.5">
        <span class="block text-sm font-medium leading-5">{{ t('creator.music.albumArtist') }}</span>
        <input :value="albumArtist" maxlength="200" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="emit('update:albumArtist', value($event))">
      </label>
      <label class="block space-y-1.5">
        <span class="block text-sm font-medium leading-5">{{ t('creator.music.releaseDate') }}</span>
        <input :value="releaseDate" type="date" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="emit('update:releaseDate', value($event))">
      </label>
    </div>

    <div v-if="tracks.length" class="divide-y divide-[var(--md-sys-color-surface-container-highest)]">
      <article v-for="(track, index) in tracks" :key="track.trackId ?? `track-${index}`" :data-testid="`music-track-${index}`" class="py-5 first:pt-0 last:pb-0">
        <div class="mb-4 flex min-h-10 items-center justify-between gap-3">
          <h3 class="min-w-0 truncate text-sm font-semibold">
            {{ t('creator.music.trackNumberLabel', { number: index + 1 }) }}
          </h3>
          <div class="flex shrink-0 items-center gap-1">
            <button type="button" class="grid size-9 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40" :disabled="index === 0" :title="t('creator.editor.moveUp')" :aria-label="t('creator.editor.moveUp')" @click="moveTrack(index, -1)">
              <UIcon name="i-lucide-arrow-up" class="size-4" />
            </button>
            <button type="button" class="grid size-9 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40" :disabled="index === tracks.length - 1" :title="t('creator.editor.moveDown')" :aria-label="t('creator.editor.moveDown')" @click="moveTrack(index, 1)">
              <UIcon name="i-lucide-arrow-down" class="size-4" />
            </button>
            <button type="button" class="grid size-9 place-items-center rounded-full text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]" :title="t('creator.music.removeTrack')" :aria-label="t('creator.music.removeTrack')" @click="removeTrack(index)">
              <UIcon name="i-lucide-trash-2" class="size-4" />
            </button>
          </div>
        </div>

        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <label class="block space-y-1.5 sm:col-span-2">
            <span class="block text-sm font-medium leading-5">{{ t('creator.music.trackTitle') }} <span class="text-[var(--md-sys-color-error)]">*</span></span>
            <input :value="track.title" maxlength="200" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="updateTrack(index, { title: value($event) })">
          </label>
          <label class="block space-y-1.5 xl:col-span-1">
            <span class="block text-sm font-medium leading-5">{{ t('creator.music.artist') }}</span>
            <input :value="track.artist" maxlength="200" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="updateTrack(index, { artist: value($event) })">
          </label>
          <div class="grid grid-cols-2 gap-3">
            <label class="block space-y-1.5">
              <span class="block text-sm font-medium leading-5">{{ t('creator.music.discNumber') }}</span>
              <input :value="track.discNumber" type="number" min="1" max="1000" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="updateTrack(index, { discNumber: numberValue($event) })">
            </label>
            <label class="block space-y-1.5">
              <span class="block text-sm font-medium leading-5">{{ t('creator.music.trackNumber') }}</span>
              <input :value="track.trackNumber" type="number" min="1" max="1000" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="updateTrack(index, { trackNumber: numberValue($event) })">
            </label>
          </div>
          <MediaAssetField
            class="xl:col-span-2"
            :model-value="track.audioAssetId"
            :label="t('creator.music.audioAsset')"
            kind="audio"
            layout="row"
            required
            show-download-policy
            :download-policy="policyOf(track.audioAssetId)"
            :test-id="`music-audio-${index}`"
            @update:model-value="updateTrack(index, { audioAssetId: $event })"
            @update:download-policy="setPolicy(track.audioAssetId, $event)"
          />
          <MediaAssetField
            class="xl:col-span-2"
            :model-value="track.coverAssetId"
            :label="t('creator.music.coverAsset')"
            kind="image"
            layout="row"
            show-download-policy
            :download-policy="policyOf(track.coverAssetId)"
            :test-id="`music-cover-${index}`"
            @update:model-value="updateTrack(index, { coverAssetId: $event })"
            @update:download-policy="setPolicy(track.coverAssetId, $event)"
          />

          <details
            :open="isLyricsExpanded(track, index)"
            :data-testid="`music-lyrics-details-${index}`"
            class="group sm:col-span-2 xl:col-span-4 rounded-xl border border-[var(--md-sys-color-outline-variant)]/70 bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 py-2.5"
            @toggle="handleLyricsToggle(track, index, $event)"
          >
            <summary
              :data-testid="`music-lyrics-summary-${index}`"
              class="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-[var(--md-sys-color-on-surface)] [&::-webkit-details-marker]:hidden"
            >
              <span class="flex min-w-0 items-center gap-2">
                <UIcon name="i-lucide-file-text" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
                <span>{{ t('creator.music.lyricsOptional') }}</span>
                <span
                  v-if="lyricsSummaryBadge(track)"
                  :data-testid="`music-lyrics-badge-${index}`"
                  class="inline-flex h-5 items-center rounded-full bg-[var(--md-sys-color-secondary-container)] px-2 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)] tabular-nums"
                >
                  {{ lyricsSummaryBadge(track) }}
                </span>
              </span>
              <UIcon name="i-lucide-chevron-down" class="size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)] transition-transform group-open:rotate-180" />
            </summary>

            <div class="mt-3 grid items-start gap-3 border-t border-[var(--md-sys-color-outline-variant)]/50 pt-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
              <MediaAssetField
                :model-value="primaryLyrics(track)?.sourceAssetId ?? ''"
                :label="t('creator.music.lyricsSection.file')"
                kind="lyrics"
                layout="row"
                :test-id="`music-lyrics-asset-${index}`"
                @update:model-value="updateLyricsAsset(index, $event)"
                @asset-picked="onLyricsPicked(index, $event)"
              />

              <div class="space-y-2.5">
                <div
                  v-if="hasLegacyInlineLyrics(track)"
                  :data-testid="`music-lyrics-legacy-${index}`"
                  class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-3 py-2.5 text-xs text-[var(--md-sys-color-on-surface-variant)]"
                >
                  <span class="min-w-0 flex-1">{{ t('creator.music.lyricsSection.legacyInlineNotice') }}</span>
                  <button
                    :data-testid="`music-lyrics-clear-legacy-${index}`"
                    type="button"
                    class="shrink-0 rounded-full px-2.5 py-1 font-semibold text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]"
                    @click="clearLegacyLyrics(index)"
                  >
                    {{ t('creator.music.lyricsSection.clearLegacy') }}
                  </button>
                </div>

                <div
                  v-if="hasLyrics(track)"
                  class="grid gap-2.5"
                  :class="primaryLyrics(track)?.sourceAssetId ? 'sm:grid-cols-3' : 'sm:grid-cols-2'"
                >
                  <UMdSelect
                    size="sm"
                    :model-value="primaryLyrics(track)?.format ?? 'LRC'"
                    :options="lyricsFormatOptions"
                    :label="t('creator.music.lyricsSection.format')"
                    :test-id="`music-lyrics-format-${index}`"
                    @update:model-value="updateLyricsFormat(index, $event as LyricsFormat)"
                  />

                  <label class="block space-y-1">
                    <span class="block text-xs font-medium leading-4 text-[var(--md-sys-color-on-surface-variant)]">{{ t('creator.music.lyricsSection.offsetMs') }}</span>
                    <input
                      :data-testid="`music-lyrics-offset-${index}`"
                      :value="primaryLyrics(track)?.offsetMs ?? 0"
                      type="number"
                      step="100"
                      min="-60000"
                      max="60000"
                      :disabled="primaryLyrics(track)?.format !== 'LRC'"
                      class="h-10 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm tabular-nums outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)] disabled:opacity-50"
                      @input="updateLyricsOffset(index, $event)"
                    >
                  </label>

                  <UMdSelect
                    v-if="primaryLyrics(track)?.sourceAssetId"
                    size="sm"
                    :model-value="policyOf(primaryLyrics(track)?.sourceAssetId)"
                    :options="downloadOptions"
                    :label="t('download.settings.permission')"
                    :test-id="`music-lyrics-policy-${index}`"
                    @update:model-value="setPolicy(primaryLyrics(track)?.sourceAssetId, $event)"
                  />

                  <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]" :class="primaryLyrics(track)?.sourceAssetId ? 'sm:col-span-3' : 'sm:col-span-2'">
                    {{ t('creator.music.lyricsSection.offsetHint') }}
                  </p>
                </div>

                <p v-else class="rounded-lg bg-[var(--md-sys-color-surface-container-low)] p-3 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('creator.music.lyricsSection.emptyHint') }}
                </p>
              </div>
            </div>
          </details>
        </div>
      </article>
    </div>

    <button v-else data-testid="music-empty-add" type="button" class="flex min-h-24 w-full items-center justify-center gap-2 rounded-lg bg-[var(--md-sys-color-surface-container-low)] px-4 text-sm font-semibold text-[var(--md-sys-color-primary)]" @click="addTrack">
      <UIcon name="i-lucide-circle-plus" class="size-5" />
      {{ t('creator.music.empty') }}
    </button>
  </section>
</template>
