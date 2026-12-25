<script setup lang="ts">
/**
 * 审核员修订工作区 — 音乐曲目、单曲封面与 LRC/纯文本歌词结构化编辑器：
 * - 以单曲（#01..#Nn）为聚合单元，在同一卡片内对照管理「曲目标题/单曲艺人 + 音频源文件 + 可选单曲封面 + LRC 时间轴/纯文本歌词及偏移微调」；
 * - 就地绑定音频、封面与歌词文件的下载权限，支持老站内嵌文本歌词平滑升级替换为直传 `.lrc` 文件。
 */
import { computed, inject } from 'vue'
import { useI18n } from '#imports'
import { useModeratorAssetUpload } from '../../../../composables/admin/useModeratorAssetUpload'
import { MODERATOR_MEDIA_PICKER_KEY } from '../../../../composables/admin/useModeratorMediaLibrary'
import { DOWNLOAD_POLICIES, isDownloadPolicy, type DownloadPolicy } from '../../../../features/content/model/downloadSettings'
import {
  createMusicTrack,
  inferLyricsFormatFromFilename,
  type LyricsFormat,
  type MusicLyricsDraft,
  type MusicTrackDraft
} from '../../../../features/content/model/musicDraft'

const props = withDefaults(defineProps<{
  tracks: MusicTrackDraft[]
  policies: Record<string, DownloadPolicy>
  assetNames: Record<string, string>
  disabled?: boolean
}>(), {
  disabled: false
})

const emit = defineEmits<{
  'update:tracks': [tracks: MusicTrackDraft[]]
  'update:policy': [assetId: string, policy: DownloadPolicy]
  'asset-uploaded': [asset: { assetId: string; filename: string; previewUrl?: string }]
}>()

const SECTION = 'admin.content.review.moderatorEditor.musicTracks'
const { t } = useI18n()
const { fileInput, acceptAttribute, uploading, uploadMessage, pickAndUpload, onFileSelected } = useModeratorAssetUpload()
const mediaPicker = inject(MODERATOR_MEDIA_PICKER_KEY, null)

const policyOptions = computed(() => DOWNLOAD_POLICIES.map(value => ({
  value,
  label: t(`download.settings.policies.${value}`)
})))

const lyricsFormatOptions = computed(() => ([
  { value: 'LRC', label: t('creator.music.lyricsSection.formats.LRC') },
  { value: 'PLAIN', label: t('creator.music.lyricsSection.formats.PLAIN') }
]))

function policyOf(assetId: string): DownloadPolicy {
  return (assetId && props.policies[assetId]) || 'ALLOW'
}

function setPolicy(assetId: string, event: Event) {
  const next = valueFromEvent(event)
  if (assetId && isDownloadPolicy(next)) {
    emit('update:policy', assetId, next)
  }
}

function assetLabel(assetId: string): string {
  if (!assetId) return '—'
  return props.assetNames[assetId] || `#${assetId}`
}

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function primaryLyrics(track: MusicTrackDraft): MusicLyricsDraft | null {
  if (!track.lyrics.length) return null
  return track.lyrics.find(item => item.defaultLyrics) ?? track.lyrics[0] ?? null
}

function normalizeTrackNumbers(list: MusicTrackDraft[]): MusicTrackDraft[] {
  return list.map((track, idx) => ({
    ...track,
    discNumber: 1,
    trackNumber: idx + 1
  }))
}

function updateTrack(index: number, patch: Partial<MusicTrackDraft>) {
  emit('update:tracks', props.tracks.map((tr, idx) => idx === index ? { ...tr, ...patch } : tr))
}

function moveTrack(index: number, delta: -1 | 1) {
  const target = index + delta
  if (target < 0 || target >= props.tracks.length) return
  const next = [...props.tracks]
  const current = next[index]
  const other = next[target]
  if (!current || !other) return
  next[index] = other
  next[target] = current
  emit('update:tracks', normalizeTrackNumbers(next))
}

function removeTrack(index: number) {
  if (props.tracks.length <= 1) return
  emit('update:tracks', normalizeTrackNumbers(props.tracks.filter((_, idx) => idx !== index)))
}

function addNewTrack() {
  void pickAndUpload(['audio'], (uploaded) => {
    emit('asset-uploaded', uploaded)
    const created = createMusicTrack(props.tracks.length)
    created.title = uploaded.filename.replace(/\.[^.]+$/, '').trim() || `#${props.tracks.length + 1}`
    created.audioAssetId = uploaded.assetId
    emit('update:tracks', normalizeTrackNumbers([...props.tracks, created]))
    emit('update:policy', uploaded.assetId, 'ALLOW')
  })
}

function addTracksFromLibrary() {
  mediaPicker?.pickMultiple({
    kinds: ['AUDIO'],
    usedIds: props.tracks.map(tr => tr.audioAssetId).filter(Boolean),
    title: t(`${SECTION}.addTrack`),
    onSelectMany: (picked) => {
      const next = [...props.tracks]
      for (const item of picked) {
        emit('asset-uploaded', item)
        const created = createMusicTrack(next.length)
        created.title = item.filename.replace(/\.[^.]+$/, '').trim() || `#${next.length + 1}`
        created.audioAssetId = item.assetId
        next.push(created)
        emit('update:policy', item.assetId, 'ALLOW')
      }
      emit('update:tracks', normalizeTrackNumbers(next))
    }
  })
}

function replaceTrackAudio(trackIndex: number) {
  const previousId = props.tracks[trackIndex]?.audioAssetId ?? ''
  const previousPolicy = policyOf(previousId)
  void pickAndUpload(['audio'], (uploaded) => {
    emit('asset-uploaded', uploaded)
    updateTrack(trackIndex, { audioAssetId: uploaded.assetId })
    emit('update:policy', uploaded.assetId, previousPolicy)
  })
}

function replaceTrackAudioFromLibrary(trackIndex: number) {
  const previousId = props.tracks[trackIndex]?.audioAssetId ?? ''
  const previousPolicy = policyOf(previousId)
  mediaPicker?.pickSingle({
    kinds: ['AUDIO'],
    usedIds: props.tracks.filter((_, idx) => idx !== trackIndex).map(tr => tr.audioAssetId).filter(Boolean),
    title: t(`${SECTION}.audioSource`),
    onSelect: (picked) => {
      emit('asset-uploaded', picked)
      updateTrack(trackIndex, { audioAssetId: picked.assetId })
      emit('update:policy', picked.assetId, previousPolicy)
    }
  })
}

function uploadTrackCover(trackIndex: number) {
  const previousId = props.tracks[trackIndex]?.coverAssetId ?? ''
  const previousPolicy = previousId ? policyOf(previousId) : 'ALLOW'
  void pickAndUpload(['image'], (uploaded) => {
    emit('asset-uploaded', uploaded)
    updateTrack(trackIndex, { coverAssetId: uploaded.assetId })
    emit('update:policy', uploaded.assetId, previousPolicy)
  })
}

function pickTrackCoverFromLibrary(trackIndex: number) {
  const previousId = props.tracks[trackIndex]?.coverAssetId ?? ''
  const previousPolicy = previousId ? policyOf(previousId) : 'ALLOW'
  mediaPicker?.pickSingle({
    kinds: ['IMAGE'],
    title: t(`${SECTION}.trackCover`),
    onSelect: (picked) => {
      emit('asset-uploaded', picked)
      updateTrack(trackIndex, { coverAssetId: picked.assetId })
      emit('update:policy', picked.assetId, previousPolicy)
    }
  })
}

function clearTrackCover(trackIndex: number) {
  updateTrack(trackIndex, { coverAssetId: '' })
}

function upsertLyrics(trackIndex: number, patch: Partial<MusicLyricsDraft>) {
  const track = props.tracks[trackIndex]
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
    updateTrack(trackIndex, { lyrics: [] })
    return
  }
  const rest = current ? track.lyrics.filter(item => item !== current) : []
  updateTrack(trackIndex, { lyrics: [merged, ...rest] })
}

function applyPickedLyrics(trackIndex: number, assetId: string, filename: string, previousPolicy: DownloadPolicy) {
  const format = inferLyricsFormatFromFilename(filename)
  upsertLyrics(trackIndex, {
    sourceAssetId: assetId,
    format,
    contentText: '',
    ...(format !== 'LRC' ? { offsetMs: 0 } : {})
  })
  emit('update:policy', assetId, previousPolicy)
}

function uploadTrackLyrics(trackIndex: number) {
  const track = props.tracks[trackIndex]
  const current = track ? primaryLyrics(track) : null
  const previousPolicy = current?.sourceAssetId ? policyOf(current.sourceAssetId) : 'ALLOW'
  void pickAndUpload(['lyrics'], (uploaded) => {
    emit('asset-uploaded', uploaded)
    applyPickedLyrics(trackIndex, uploaded.assetId, uploaded.filename, previousPolicy)
  })
}

function pickTrackLyricsFromLibrary(trackIndex: number) {
  const track = props.tracks[trackIndex]
  const current = track ? primaryLyrics(track) : null
  const previousPolicy = current?.sourceAssetId ? policyOf(current.sourceAssetId) : 'ALLOW'
  mediaPicker?.pickSingle({
    kinds: ['LYRICS'],
    title: t(`${SECTION}.lyricsHeading`),
    onSelect: (picked) => {
      emit('asset-uploaded', picked)
      applyPickedLyrics(trackIndex, picked.assetId, picked.filename, previousPolicy)
    }
  })
}

function clearTrackLyrics(trackIndex: number) {
  updateTrack(trackIndex, { lyrics: [] })
}

function updateLyricsOffset(trackIndex: number, raw: string) {
  const parsed = Number.parseInt(raw, 10)
  upsertLyrics(trackIndex, { offsetMs: Number.isFinite(parsed) ? Math.max(-600000, Math.min(600000, parsed)) : 0 })
}
</script>

<!-- Material Web components use native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section class="editor-card" data-testid="review-editor-music-tracks">
    <input ref="fileInput" class="sr-only" type="file" :accept="acceptAttribute" @change="onFileSelected">

    <header class="editor-card__header">
      <div class="flex min-w-0 flex-[1_1_16rem] items-center gap-2.5">
        <span class="editor-card__badge"><UIcon name="i-lucide-music" class="size-4" /></span>
        <div class="flex min-w-0 flex-1 items-center gap-2">
          <h3>{{ t(`${SECTION}.heading`) }}</h3>
          <span class="count-pill">{{ tracks.length }}</span>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <md-filled-tonal-button
          v-if="mediaPicker"
          data-testid="review-music-add-track-library"
          :disabled="disabled || uploading || undefined"
          @click="addTracksFromLibrary"
        >
          <UIcon slot="icon" name="i-lucide-library" class="size-4" />
          {{ t('admin.content.review.moderatorEditor.mediaLibrary.pickAction') }}
        </md-filled-tonal-button>
        <md-outlined-button
          data-testid="review-music-add-track"
          :disabled="disabled || uploading || undefined"
          @click="addNewTrack"
        >
          <UIcon slot="icon" name="i-lucide-upload" class="size-4" />
          {{ t(`${SECTION}.addTrack`) }}
        </md-outlined-button>
      </div>
    </header>

    <div class="track-stack">
      <article
        v-for="(track, trIdx) in tracks"
        :key="track.trackId || `track-${trIdx}`"
        class="track-unit"
        :data-testid="`review-music-track-${trIdx}`"
      >
        <div class="track-unit__top">
          <span class="track-unit__pill">#{{ String(trIdx + 1).padStart(2, '0') }}</span>
          <div class="track-unit__meta-grid">
            <md-outlined-text-field
              :data-testid="`review-music-track-title-${trIdx}`"
              :label="t(`${SECTION}.trackTitle`)"
              required
              :value="track.title"
              :disabled="disabled || undefined"
              @input="updateTrack(trIdx, { title: valueFromEvent($event).slice(0, 200) })"
            />
            <md-outlined-text-field
              :data-testid="`review-music-track-artist-${trIdx}`"
              :label="t(`${SECTION}.trackArtist`)"
              :value="track.artist"
              :disabled="disabled || undefined"
              @input="updateTrack(trIdx, { artist: valueFromEvent($event).slice(0, 200) })"
            />
          </div>
          <div v-if="tracks.length > 1" class="track-unit__actions">
            <md-icon-button
              type="button"
              :disabled="disabled || trIdx === 0 || undefined"
              :aria-label="t('common.moveUp')"
              @click="moveTrack(trIdx, -1)"
            >
              <UIcon name="i-lucide-arrow-up" class="size-4" />
            </md-icon-button>
            <md-icon-button
              type="button"
              :disabled="disabled || trIdx === tracks.length - 1 || undefined"
              :aria-label="t('common.moveDown')"
              @click="moveTrack(trIdx, 1)"
            >
              <UIcon name="i-lucide-arrow-down" class="size-4" />
            </md-icon-button>
            <md-icon-button
              type="button"
              :data-testid="`review-music-track-remove-${trIdx}`"
              :disabled="disabled || tracks.length <= 1 || undefined"
              :title="tracks.length <= 1 ? t(`${SECTION}.minOneTrack`) : t(`${SECTION}.removeTrack`)"
              :aria-label="t(`${SECTION}.removeTrack`)"
              @click="removeTrack(trIdx)"
            >
              <UIcon name="i-lucide-trash-2" class="size-4" />
            </md-icon-button>
          </div>
        </div>

        <div class="resource-list">
          <div class="resource-row">
            <div class="resource-row__info">
              <span class="resource-slot__icon"><UIcon name="i-lucide-audio-lines" class="size-4" /></span>
              <div class="min-w-0 flex-1">
                <span class="resource-slot__eyebrow">{{ t(`${SECTION}.audioSource`) }}</span>
                <strong class="resource-slot__filename" :title="assetLabel(track.audioAssetId)">
                  {{ assetLabel(track.audioAssetId) }}
                </strong>
              </div>
            </div>
            <div class="resource-row__controls">
              <md-outlined-select
                v-if="track.audioAssetId"
                class="inline-policy-select"
                menu-positioning="fixed"
                :label="t('download.settings.permission')"
                :value="policyOf(track.audioAssetId)"
                :disabled="disabled || undefined"
                @change="setPolicy(track.audioAssetId, $event)"
              >
                <md-select-option v-for="opt in policyOptions" :key="opt.value" :value="opt.value" :display-text="opt.label">
                  <div slot="headline">{{ opt.label }}</div>
                </md-select-option>
              </md-outlined-select>
              <md-icon-button
                v-if="mediaPicker"
                type="button"
                :data-testid="`review-music-audio-library-${trIdx}`"
                :disabled="disabled || uploading || undefined"
                :title="t('creator.mediaAsset.replaceLibrary')"
                :aria-label="t('creator.mediaAsset.replaceLibrary')"
                @click="replaceTrackAudioFromLibrary(trIdx)"
              >
                <UIcon name="i-lucide-library" class="size-4" />
              </md-icon-button>
              <md-outlined-button
                class="compact-btn"
                :data-testid="`review-music-replace-audio-${trIdx}`"
                :disabled="disabled || uploading || undefined"
                @click="replaceTrackAudio(trIdx)"
              >
                <UIcon slot="icon" name="i-lucide-upload" class="size-3.5" />
                {{ track.audioAssetId ? t(`${SECTION}.replaceAudio`) : t(`${SECTION}.uploadAudio`) }}
              </md-outlined-button>
            </div>
          </div>

          <div class="resource-row">
            <div class="resource-row__info">
              <span class="resource-slot__icon"><UIcon name="i-lucide-disc-3" class="size-4" /></span>
              <div v-if="track.coverAssetId" class="min-w-0 flex-1">
                <span class="resource-slot__eyebrow">{{ t(`${SECTION}.trackCover`) }}</span>
                <strong class="resource-slot__filename" :title="assetLabel(track.coverAssetId)">
                  {{ assetLabel(track.coverAssetId) }}
                </strong>
              </div>
              <div v-else class="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <strong class="text-xs font-semibold">{{ t(`${SECTION}.trackCover`) }}</strong>
                <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${SECTION}.noCover`) }}</span>
              </div>
            </div>
            <div class="resource-row__controls">
              <md-outlined-select
                v-if="track.coverAssetId"
                class="inline-policy-select"
                menu-positioning="fixed"
                :label="t('download.settings.permission')"
                :value="policyOf(track.coverAssetId)"
                :disabled="disabled || undefined"
                @change="setPolicy(track.coverAssetId, $event)"
              >
                <md-select-option v-for="opt in policyOptions" :key="opt.value" :value="opt.value" :display-text="opt.label">
                  <div slot="headline">{{ opt.label }}</div>
                </md-select-option>
              </md-outlined-select>
              <md-text-button
                v-if="track.coverAssetId"
                class="compact-btn"
                :disabled="disabled || undefined"
                @click="clearTrackCover(trIdx)"
              >
                {{ t(`${SECTION}.clearCover`) }}
              </md-text-button>
              <md-icon-button
                v-if="mediaPicker"
                type="button"
                :data-testid="`review-music-cover-library-${trIdx}`"
                :disabled="disabled || uploading || undefined"
                :title="t('creator.mediaAsset.chooseLibrary')"
                :aria-label="t('creator.mediaAsset.chooseLibrary')"
                @click="pickTrackCoverFromLibrary(trIdx)"
              >
                <UIcon name="i-lucide-library" class="size-4" />
              </md-icon-button>
              <md-outlined-button
                class="compact-btn"
                :disabled="disabled || uploading || undefined"
                @click="uploadTrackCover(trIdx)"
              >
                <UIcon slot="icon" name="i-lucide-upload" class="size-3.5" />
                {{ track.coverAssetId ? t(`${SECTION}.replaceCover`) : t(`${SECTION}.uploadCover`) }}
              </md-outlined-button>
            </div>
          </div>

          <!-- 本曲关联歌词与时间轴偏移：无歌词时收束为单行紧凑条 -->
          <div class="lyrics-panel" :class="{ 'lyrics-panel--collapsed': !primaryLyrics(track) }">
            <div class="lyrics-panel__header">
              <div class="flex min-w-0 items-center gap-2.5">
                <span class="resource-slot__icon"><UIcon name="i-lucide-scroll-text" class="size-4" /></span>
                <div class="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <strong class="text-xs font-semibold">{{ t(`${SECTION}.lyricsHeading`) }}</strong>
                  <span v-if="!primaryLyrics(track)" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                    {{ t(`${SECTION}.noLyrics`) }}
                  </span>
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <md-text-button
                  v-if="primaryLyrics(track)"
                  class="compact-btn"
                  :data-testid="`review-music-clear-lyrics-${trIdx}`"
                  :disabled="disabled || undefined"
                  @click="clearTrackLyrics(trIdx)"
                >
                  {{ t(`${SECTION}.clearLyrics`) }}
                </md-text-button>
                <md-text-button
                  v-if="mediaPicker"
                  class="compact-btn"
                  :data-testid="`review-music-lyrics-library-${trIdx}`"
                  :disabled="disabled || uploading || undefined"
                  @click="pickTrackLyricsFromLibrary(trIdx)"
                >
                  <UIcon slot="icon" name="i-lucide-library" class="size-3.5" />
                  {{ t('admin.content.review.moderatorEditor.mediaLibrary.pickShort') }}
                </md-text-button>
                <md-filled-tonal-button
                  class="compact-btn"
                  :data-testid="`review-music-upload-lyrics-${trIdx}`"
                  :disabled="disabled || uploading || undefined"
                  @click="uploadTrackLyrics(trIdx)"
                >
                  <UIcon slot="icon" name="i-lucide-upload" class="size-3.5" />
                  {{ primaryLyrics(track)?.sourceAssetId ? t(`${SECTION}.replaceLyrics`) : t(`${SECTION}.uploadLyrics`) }}
                </md-filled-tonal-button>
              </div>
            </div>

            <template v-if="primaryLyrics(track)">
              <p v-if="!primaryLyrics(track)?.sourceAssetId && primaryLyrics(track)?.contentText" class="lyrics-panel__legacy">
                {{ t(`${SECTION}.legacyInlineLyrics`) }}
              </p>
              <div v-else class="lyrics-panel__file">
                <span class="lyrics-format-badge">{{ primaryLyrics(track)?.format }}</span>
                <strong class="min-w-0 flex-1 truncate text-xs font-semibold">
                  {{ assetLabel(primaryLyrics(track)?.sourceAssetId || '') }}
                </strong>
              </div>

              <div class="lyrics-panel__fields">
                <md-outlined-select
                  menu-positioning="fixed"
                  :label="t(`${SECTION}.lyricsFormat`)"
                  :value="primaryLyrics(track)?.format || 'LRC'"
                  :disabled="disabled || undefined"
                  @change="upsertLyrics(trIdx, { format: valueFromEvent($event) as LyricsFormat })"
                >
                  <md-select-option v-for="fmt in lyricsFormatOptions" :key="fmt.value" :value="fmt.value" :display-text="fmt.label">
                    <div slot="headline">{{ fmt.label }}</div>
                  </md-select-option>
                </md-outlined-select>

                <md-outlined-text-field
                  v-if="primaryLyrics(track)?.format === 'LRC'"
                  type="number"
                  :data-testid="`review-music-lyrics-offset-${trIdx}`"
                  :label="t(`${SECTION}.offsetMs`)"
                  :value="String(primaryLyrics(track)?.offsetMs ?? 0)"
                  :disabled="disabled || undefined"
                  @input="updateLyricsOffset(trIdx, valueFromEvent($event))"
                />

                <md-outlined-select
                  v-if="primaryLyrics(track)?.sourceAssetId"
                  menu-positioning="fixed"
                  :label="t('download.settings.permission')"
                  :value="policyOf(primaryLyrics(track)?.sourceAssetId || '')"
                  :disabled="disabled || undefined"
                  @change="setPolicy(primaryLyrics(track)?.sourceAssetId || '', $event)"
                >
                  <md-select-option v-for="opt in policyOptions" :key="opt.value" :value="opt.value" :display-text="opt.label">
                    <div slot="headline">{{ opt.label }}</div>
                  </md-select-option>
                </md-outlined-select>
              </div>
            </template>
          </div>
        </div>
      </article>
    </div>

    <p v-if="uploadMessage" class="upload-status" aria-live="polite">{{ uploadMessage }}</p>
  </section>
</template>

<style scoped>
.editor-card {
  display: grid;
  gap: 16px;
  padding: 20px 22px;
  border-radius: var(--md-sys-shape-extra-large, 24px);
  background: var(--md-sys-color-surface-container-low);
}

.editor-card__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.editor-card__badge {
  display: inline-flex;
  width: 34px;
  height: 34px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.editor-card__header h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
}

.count-pill {
  display: inline-flex;
  min-width: 22px;
  height: 20px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  padding-inline: 7px;
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.track-stack {
  display: grid;
  gap: 14px;
}

.track-unit {
  display: grid;
  gap: 10px;
  padding: 14px;
  border-radius: 18px;
  background: var(--md-sys-color-surface-container);
}

.track-unit__top {
  display: flex;
  align-items: center;
  gap: 10px;
}

.track-unit__pill {
  display: inline-flex;
  height: 28px;
  min-width: 40px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  padding-inline: 10px;
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.track-unit__meta-grid {
  display: grid;
  flex: 1 1 auto;
  min-width: 0;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.track-unit__actions {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 2px;
}

.resource-list {
  display: grid;
  gap: 8px;
}

.resource-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 12px;
  padding: 8px 12px;
  border-radius: 12px;
  background: var(--md-sys-color-surface-container-low);
}

.resource-row__info {
  display: flex;
  min-width: min(100%, 200px);
  flex: 1 1 200px;
  align-items: center;
  gap: 10px;
}

.resource-row__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.resource-row__controls md-icon-button {
  width: 34px;
  height: 34px;
  --md-icon-button-state-layer-width: 34px;
  --md-icon-button-state-layer-height: 34px;
}

.resource-slot__icon {
  display: inline-flex;
  width: 30px;
  height: 30px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  color: var(--md-sys-color-primary);
  background: color-mix(in srgb, var(--md-sys-color-primary) 12%, transparent);
}

.resource-slot__eyebrow {
  display: block;
  font-size: 11px;
  line-height: 1.2;
  color: var(--md-sys-color-on-surface-variant);
}

.resource-slot__filename {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12.5px;
  font-weight: 600;
}

.inline-policy-select {
  width: 168px;
  flex-shrink: 0;
  --md-outlined-field-top-space: 7px;
  --md-outlined-field-bottom-space: 7px;
  --md-outlined-field-leading-space: 12px;
  --md-outlined-field-trailing-space: 8px;
  --md-outlined-field-label-text-size: 11.5px;
  --md-outlined-select-text-field-input-text-size: 12.5px;
}

.lyrics-panel {
  display: grid;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--md-sys-color-surface-container-low);
}

.lyrics-panel--collapsed {
  padding-block: 8px;
}

.lyrics-panel__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.lyrics-panel__header strong {
  font-size: 13px;
  font-weight: 700;
}

.lyrics-panel__file {
  display: flex;
  align-items: center;
  gap: 8px;
}

.lyrics-format-badge {
  border-radius: 6px;
  padding: 2px 7px;
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  font-size: 11px;
  font-weight: 700;
}

.lyrics-panel__legacy {
  margin: 0;
  font-size: 12px;
  color: var(--md-sys-color-on-surface-variant);
}

.lyrics-panel__fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 8px;
}

.compact-btn {
  --md-outlined-button-container-height: 32px;
  --md-outlined-button-leading-space: 12px;
  --md-outlined-button-trailing-space: 12px;
  --md-outlined-button-label-text-size: 12px;
  --md-filled-tonal-button-container-height: 32px;
  --md-filled-tonal-button-leading-space: 12px;
  --md-filled-tonal-button-trailing-space: 12px;
  --md-filled-tonal-button-label-text-size: 12px;
  --md-text-button-container-height: 32px;
  --md-text-button-leading-space: 10px;
  --md-text-button-trailing-space: 10px;
  --md-text-button-label-text-size: 12px;
}

.upload-status {
  margin: 0;
  padding: 10px 14px;
  border-radius: 12px;
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  font-size: 12px;
  font-weight: 500;
}

.editor-card md-outlined-text-field,
.lyrics-panel__fields md-outlined-select {
  width: 100%;
  min-width: 0;
}

@media (max-width: 820px) {
  .track-unit__top {
    flex-wrap: wrap;
  }

  .resource-row__controls {
    flex: 1 1 auto;
  }

  .inline-policy-select {
    flex: 1 1 124px;
    width: auto;
  }

  .track-unit__meta-grid {
    grid-template-columns: 1fr;
  }
}
</style>
