<script setup lang="ts">
/**
 * 审核员修订工作区 — 视频分集、分集海报与多语字幕结构化编辑器：
 * - 以分集（P1..Pn）为聚合单元，在同一张分集卡片内直观对照并管理「分集标题 + 视频片源 + 可选分集海报 + 多语字幕轨（VTT/SRT/ASS/SSA）」；
 * - 每项媒体资源右侧直接附带下载门槛选择框，上传新字幕时自动识别格式与双语/语种标签，彻底消除原先扁平媒体表与附件表的割裂感。
 */
import { computed, inject } from 'vue'
import { useI18n } from '#imports'
import { useModeratorAssetUpload } from '../../../../composables/admin/useModeratorAssetUpload'
import { MODERATOR_MEDIA_PICKER_KEY } from '../../../../composables/admin/useModeratorMediaLibrary'
import { DOWNLOAD_POLICIES, isDownloadPolicy, type DownloadPolicy } from '../../../../features/content/model/downloadSettings'
import {
  SUBTITLE_LANGUAGE_CODES,
  createVideoEpisode,
  createVideoSubtitle,
  inferSubtitleMetadataFromFilename,
  type SubtitleFormat,
  type VideoEpisodeDraft,
  type VideoSubtitleDraft
} from '../../../../features/content/model/videoDraft'

const props = withDefaults(defineProps<{
  episodes: VideoEpisodeDraft[]
  policies: Record<string, DownloadPolicy>
  assetNames: Record<string, string>
  disabled?: boolean
}>(), {
  disabled: false
})

const emit = defineEmits<{
  'update:episodes': [episodes: VideoEpisodeDraft[]]
  'update:policy': [assetId: string, policy: DownloadPolicy]
  'asset-uploaded': [asset: { assetId: string; filename: string; previewUrl?: string }]
}>()

const SECTION = 'admin.content.review.moderatorEditor.videoEpisodes'
const SUBTITLE_FORMATS: readonly SubtitleFormat[] = ['ASS', 'SRT', 'VTT', 'SSA']
const { t } = useI18n()
const { fileInput, acceptAttribute, uploading, uploadMessage, pickAndUpload, onFileSelected } = useModeratorAssetUpload()
const mediaPicker = inject(MODERATOR_MEDIA_PICKER_KEY, null)

const policyOptions = computed(() => DOWNLOAD_POLICIES.map(value => ({
  value,
  label: t(`download.settings.policies.${value}`)
})))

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

function defaultLabelForLanguage(languageTag: string): string {
  const matched = SUBTITLE_LANGUAGE_CODES.find(code => code.toLowerCase() === languageTag.trim().toLowerCase())
  if (!matched || matched === 'und') return ''
  return t(`creator.video.subtitles.languages.${matched}`)
}

function languageOptionsFor(currentTag: string): Array<{ value: string; label: string }> {
  const options: Array<{ value: string; label: string }> = SUBTITLE_LANGUAGE_CODES.map(code => ({
    value: code,
    label: t(`creator.video.subtitles.languages.${code}`)
  }))
  const trimmed = currentTag.trim()
  if (trimmed && !options.some(opt => opt.value.toLowerCase() === trimmed.toLowerCase())) {
    options.unshift({ value: trimmed, label: trimmed })
  }
  return options
}

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function updateEpisode(index: number, patch: Partial<VideoEpisodeDraft>) {
  emit('update:episodes', props.episodes.map((ep, idx) => idx === index ? { ...ep, ...patch } : ep))
}

function moveEpisode(index: number, delta: -1 | 1) {
  const target = index + delta
  if (target < 0 || target >= props.episodes.length) return
  const next = [...props.episodes]
  const current = next[index]
  const other = next[target]
  if (!current || !other) return
  next[index] = other
  next[target] = current
  emit('update:episodes', next)
}

function removeEpisode(index: number) {
  if (props.episodes.length <= 1) return
  emit('update:episodes', props.episodes.filter((_, idx) => idx !== index))
}

function applyPickedEpisodeAsset(assetId: string, filename: string) {
  const created = createVideoEpisode()
  const stem = filename.replace(/\.[^.]+$/, '').trim()
  created.title = stem || t(`${SECTION}.episodeLabel`, { number: props.episodes.length + 1 })
  created.videoAssetId = assetId
  return created
}

function addNewEpisode() {
  void pickAndUpload(['video'], (uploaded) => {
    emit('asset-uploaded', uploaded)
    const created = applyPickedEpisodeAsset(uploaded.assetId, uploaded.filename)
    emit('update:episodes', [...props.episodes, created])
    emit('update:policy', uploaded.assetId, 'ALLOW')
  })
}

function addEpisodesFromLibrary() {
  mediaPicker?.pickMultiple({
    kinds: ['VIDEO'],
    usedIds: props.episodes.map(ep => ep.videoAssetId).filter(Boolean),
    title: t(`${SECTION}.addEpisode`),
    onSelectMany: (picked) => {
      const next = [...props.episodes]
      for (const item of picked) {
        emit('asset-uploaded', item)
        const created = createVideoEpisode()
        const stem = item.filename.replace(/\.[^.]+$/, '').trim()
        created.title = stem || t(`${SECTION}.episodeLabel`, { number: next.length + 1 })
        created.videoAssetId = item.assetId
        next.push(created)
        emit('update:policy', item.assetId, 'ALLOW')
      }
      emit('update:episodes', next)
    }
  })
}

function replaceEpisodeVideo(episodeIndex: number) {
  const previousId = props.episodes[episodeIndex]?.videoAssetId ?? ''
  const previousPolicy = policyOf(previousId)
  void pickAndUpload(['video'], (uploaded) => {
    emit('asset-uploaded', uploaded)
    updateEpisode(episodeIndex, { videoAssetId: uploaded.assetId })
    emit('update:policy', uploaded.assetId, previousPolicy)
  })
}

function replaceEpisodeVideoFromLibrary(episodeIndex: number) {
  const previousId = props.episodes[episodeIndex]?.videoAssetId ?? ''
  const previousPolicy = policyOf(previousId)
  mediaPicker?.pickSingle({
    kinds: ['VIDEO'],
    usedIds: props.episodes.filter((_, idx) => idx !== episodeIndex).map(ep => ep.videoAssetId).filter(Boolean),
    title: t(`${SECTION}.videoSource`),
    onSelect: (picked) => {
      emit('asset-uploaded', picked)
      updateEpisode(episodeIndex, { videoAssetId: picked.assetId })
      emit('update:policy', picked.assetId, previousPolicy)
    }
  })
}

function uploadEpisodePoster(episodeIndex: number) {
  const previousId = props.episodes[episodeIndex]?.posterAssetId ?? ''
  const previousPolicy = previousId ? policyOf(previousId) : 'ALLOW'
  void pickAndUpload(['image'], (uploaded) => {
    emit('asset-uploaded', { ...uploaded, previewUrl: uploaded.previewUrl })
    updateEpisode(episodeIndex, { posterAssetId: uploaded.assetId })
    emit('update:policy', uploaded.assetId, previousPolicy)
  })
}

function pickEpisodePosterFromLibrary(episodeIndex: number) {
  const previousId = props.episodes[episodeIndex]?.posterAssetId ?? ''
  const previousPolicy = previousId ? policyOf(previousId) : 'ALLOW'
  mediaPicker?.pickSingle({
    kinds: ['IMAGE'],
    title: t(`${SECTION}.posterSource`),
    onSelect: (picked) => {
      emit('asset-uploaded', picked)
      updateEpisode(episodeIndex, { posterAssetId: picked.assetId })
      emit('update:policy', picked.assetId, previousPolicy)
    }
  })
}

function clearEpisodePoster(episodeIndex: number) {
  updateEpisode(episodeIndex, { posterAssetId: '' })
}

function buildSubtitleDraft(existingSubtitles: VideoSubtitleDraft[], assetId: string, filename: string): VideoSubtitleDraft {
  const created = createVideoSubtitle(existingSubtitles)
  const inferred = inferSubtitleMetadataFromFilename(filename)
  const targetLanguage = inferred.languageTag ?? created.languageTag
  created.assetId = assetId
  if (inferred.format) created.format = inferred.format
  created.languageTag = targetLanguage
  created.label = inferred.bilingual
    ? t('creator.video.subtitles.bilingualZhEn')
    : defaultLabelForLanguage(targetLanguage)
  return created
}

function addEpisodeSubtitle(episodeIndex: number) {
  const ep = props.episodes[episodeIndex]
  if (!ep) return
  void pickAndUpload(['subtitle'], (uploaded) => {
    emit('asset-uploaded', uploaded)
    const created = buildSubtitleDraft(ep.subtitles, uploaded.assetId, uploaded.filename)
    updateEpisode(episodeIndex, { subtitles: [...ep.subtitles, created] })
    emit('update:policy', uploaded.assetId, 'ALLOW')
  })
}

function addEpisodeSubtitlesFromLibrary(episodeIndex: number) {
  const ep = props.episodes[episodeIndex]
  if (!ep) return
  mediaPicker?.pickMultiple({
    kinds: ['SUBTITLE'],
    usedIds: ep.subtitles.map(sub => sub.assetId).filter(Boolean),
    title: t(`${SECTION}.subtitlesHeading`),
    onSelectMany: (picked) => {
      const latest = props.episodes[episodeIndex]
      if (!latest) return
      const nextSubtitles = [...latest.subtitles]
      for (const item of picked) {
        emit('asset-uploaded', item)
        nextSubtitles.push(buildSubtitleDraft(nextSubtitles, item.assetId, item.filename))
        emit('update:policy', item.assetId, 'ALLOW')
      }
      updateEpisode(episodeIndex, { subtitles: nextSubtitles })
    }
  })
}

function applyReplacedSubtitle(episodeIndex: number, subtitleIndex: number, assetId: string, filename: string, previousPolicy: DownloadPolicy) {
  const current = props.episodes[episodeIndex]?.subtitles[subtitleIndex]
  if (!current) return
  const inferred = inferSubtitleMetadataFromFilename(filename)
  const previousAutoLabel = defaultLabelForLanguage(current.languageTag)
  const canReplaceLabel = !current.label.trim() || current.label.trim() === previousAutoLabel
  const targetLanguage = inferred.languageTag ?? current.languageTag
  const nextLabel = canReplaceLabel
    ? (inferred.bilingual ? t('creator.video.subtitles.bilingualZhEn') : defaultLabelForLanguage(targetLanguage))
    : current.label
  patchSubtitle(episodeIndex, subtitleIndex, {
    assetId,
    ...(inferred.format ? { format: inferred.format } : {}),
    languageTag: targetLanguage,
    label: nextLabel
  })
  emit('update:policy', assetId, previousPolicy)
}

function replaceEpisodeSubtitle(episodeIndex: number, subtitleIndex: number) {
  const ep = props.episodes[episodeIndex]
  const current = ep?.subtitles[subtitleIndex]
  if (!ep || !current) return
  const previousPolicy = policyOf(current.assetId)
  void pickAndUpload(['subtitle'], (uploaded) => {
    emit('asset-uploaded', uploaded)
    applyReplacedSubtitle(episodeIndex, subtitleIndex, uploaded.assetId, uploaded.filename, previousPolicy)
  })
}

function replaceEpisodeSubtitleFromLibrary(episodeIndex: number, subtitleIndex: number) {
  const ep = props.episodes[episodeIndex]
  const current = ep?.subtitles[subtitleIndex]
  if (!ep || !current) return
  const previousPolicy = policyOf(current.assetId)
  mediaPicker?.pickSingle({
    kinds: ['SUBTITLE'],
    usedIds: ep.subtitles.filter((_, idx) => idx !== subtitleIndex).map(sub => sub.assetId).filter(Boolean),
    title: t(`${SECTION}.replaceSubtitle`),
    onSelect: (picked) => {
      emit('asset-uploaded', picked)
      applyReplacedSubtitle(episodeIndex, subtitleIndex, picked.assetId, picked.filename, previousPolicy)
    }
  })
}

function patchSubtitle(episodeIndex: number, subtitleIndex: number, patch: Partial<VideoSubtitleDraft>) {
  const ep = props.episodes[episodeIndex]
  if (!ep) return
  updateEpisode(episodeIndex, {
    subtitles: ep.subtitles.map((sub, idx) => idx === subtitleIndex ? { ...sub, ...patch } : sub)
  })
}

function updateSubtitleLanguage(episodeIndex: number, subtitleIndex: number, nextLang: string) {
  const current = props.episodes[episodeIndex]?.subtitles[subtitleIndex]
  if (!current) return
  const prevAuto = defaultLabelForLanguage(current.languageTag)
  const syncLabel = !current.label.trim() || current.label.trim() === prevAuto
  patchSubtitle(episodeIndex, subtitleIndex, {
    languageTag: nextLang,
    ...(syncLabel ? { label: defaultLabelForLanguage(nextLang) } : {})
  })
}

function toggleDefaultSubtitle(episodeIndex: number, subtitleIndex: number) {
  const ep = props.episodes[episodeIndex]
  const target = ep?.subtitles[subtitleIndex]
  if (!ep || !target) return
  const nextDefault = !target.defaultSubtitle
  updateEpisode(episodeIndex, {
    subtitles: ep.subtitles.map((sub, idx) => ({
      ...sub,
      defaultSubtitle: idx === subtitleIndex ? nextDefault : (sub.languageTag.toLowerCase() === target.languageTag.toLowerCase() ? false : sub.defaultSubtitle)
    }))
  })
}

function removeSubtitle(episodeIndex: number, subtitleIndex: number) {
  const ep = props.episodes[episodeIndex]
  if (!ep) return
  const remaining = ep.subtitles.filter((_, idx) => idx !== subtitleIndex)
  if (remaining.length > 0 && !remaining.some(item => item.defaultSubtitle)) {
    remaining[0] = { ...remaining[0]!, defaultSubtitle: true }
  }
  updateEpisode(episodeIndex, { subtitles: remaining })
}
</script>

<!-- Material Web components use native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section class="editor-card" data-testid="review-editor-video-episodes">
    <input ref="fileInput" class="sr-only" type="file" :accept="acceptAttribute" @change="onFileSelected">

    <header class="editor-card__header">
      <div class="flex min-w-0 flex-[1_1_16rem] items-center gap-2.5">
        <span class="editor-card__badge"><UIcon name="i-lucide-clapperboard" class="size-4" /></span>
        <div class="flex min-w-0 flex-1 items-center gap-2">
          <h3>{{ t(`${SECTION}.heading`) }}</h3>
          <span class="subtitles-panel__count">{{ episodes.length }}</span>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <md-filled-tonal-button
          v-if="mediaPicker"
          data-testid="review-video-add-episode-library"
          :disabled="disabled || uploading || undefined"
          @click="addEpisodesFromLibrary"
        >
          <UIcon slot="icon" name="i-lucide-library" class="size-4" />
          {{ t('admin.content.review.moderatorEditor.mediaLibrary.pickAction') }}
        </md-filled-tonal-button>
        <md-outlined-button
          data-testid="review-video-add-episode"
          :disabled="disabled || uploading || undefined"
          @click="addNewEpisode"
        >
          <UIcon slot="icon" name="i-lucide-upload" class="size-4" />
          {{ t(`${SECTION}.addEpisode`) }}
        </md-outlined-button>
      </div>
    </header>

    <div class="episode-stack">
      <article
        v-for="(episode, epIdx) in episodes"
        :key="episode.episodeId || `ep-${epIdx}`"
        class="episode-unit"
        :data-testid="`review-video-episode-${epIdx}`"
      >
        <div class="episode-unit__top">
          <div class="episode-unit__title-wrap">
            <span class="episode-unit__pill">P{{ epIdx + 1 }}</span>
            <md-outlined-text-field
              class="episode-unit__title-field"
              :data-testid="`review-video-episode-title-${epIdx}`"
              :label="t(`${SECTION}.episodeTitle`)"
              required
              :value="episode.title"
              :disabled="disabled || undefined"
              @input="updateEpisode(epIdx, { title: valueFromEvent($event).slice(0, 200) })"
            />
          </div>
          <div v-if="episodes.length > 1" class="episode-unit__actions">
            <md-icon-button
              type="button"
              :disabled="disabled || epIdx === 0 || undefined"
              :aria-label="t('common.moveUp')"
              @click="moveEpisode(epIdx, -1)"
            >
              <UIcon name="i-lucide-arrow-up" class="size-4" />
            </md-icon-button>
            <md-icon-button
              type="button"
              :disabled="disabled || epIdx === episodes.length - 1 || undefined"
              :aria-label="t('common.moveDown')"
              @click="moveEpisode(epIdx, 1)"
            >
              <UIcon name="i-lucide-arrow-down" class="size-4" />
            </md-icon-button>
            <md-icon-button
              type="button"
              :data-testid="`review-video-episode-remove-${epIdx}`"
              :disabled="disabled || episodes.length <= 1 || undefined"
              :title="episodes.length <= 1 ? t(`${SECTION}.minOneEpisode`) : t(`${SECTION}.removeEpisode`)"
              :aria-label="t(`${SECTION}.removeEpisode`)"
              @click="removeEpisode(epIdx)"
            >
              <UIcon name="i-lucide-trash-2" class="size-4" />
            </md-icon-button>
          </div>
        </div>

        <!-- 紧凑单行资源轨：视频片源 + 可选分集海报 + 按需展开的多语字幕轨 -->
        <div class="resource-list">
          <div class="resource-row">
            <div class="resource-row__info">
              <span class="resource-slot__icon"><UIcon name="i-lucide-video" class="size-4" /></span>
              <div class="min-w-0 flex-1">
                <span class="resource-slot__eyebrow">{{ t(`${SECTION}.videoSource`) }}</span>
                <strong class="resource-slot__filename" :title="assetLabel(episode.videoAssetId)">
                  {{ assetLabel(episode.videoAssetId) }}
                </strong>
              </div>
            </div>
            <div class="resource-row__controls">
              <md-outlined-select
                v-if="episode.videoAssetId"
                class="inline-policy-select"
                :data-testid="`review-video-policy-${epIdx}`"
                menu-positioning="fixed"
                :label="t('download.settings.permission')"
                :value="policyOf(episode.videoAssetId)"
                :disabled="disabled || undefined"
                @change="setPolicy(episode.videoAssetId, $event)"
              >
                <md-select-option v-for="opt in policyOptions" :key="opt.value" :value="opt.value" :display-text="opt.label">
                  <div slot="headline">{{ opt.label }}</div>
                </md-select-option>
              </md-outlined-select>
              <md-icon-button
                v-if="mediaPicker"
                type="button"
                :data-testid="`review-video-library-${epIdx}`"
                :disabled="disabled || uploading || undefined"
                :title="t('creator.mediaAsset.replaceLibrary')"
                :aria-label="t('creator.mediaAsset.replaceLibrary')"
                @click="replaceEpisodeVideoFromLibrary(epIdx)"
              >
                <UIcon name="i-lucide-library" class="size-4" />
              </md-icon-button>
              <md-outlined-button
                class="compact-btn"
                :data-testid="`review-video-replace-${epIdx}`"
                :disabled="disabled || uploading || undefined"
                @click="replaceEpisodeVideo(epIdx)"
              >
                <UIcon slot="icon" name="i-lucide-upload" class="size-3.5" />
                {{ episode.videoAssetId ? t(`${SECTION}.replaceVideo`) : t(`${SECTION}.uploadVideo`) }}
              </md-outlined-button>
            </div>
          </div>

          <div class="resource-row">
            <div class="resource-row__info">
              <span class="resource-slot__icon"><UIcon name="i-lucide-image" class="size-4" /></span>
              <div v-if="episode.posterAssetId" class="min-w-0 flex-1">
                <span class="resource-slot__eyebrow">{{ t(`${SECTION}.posterSource`) }}</span>
                <strong class="resource-slot__filename" :title="assetLabel(episode.posterAssetId)">
                  {{ assetLabel(episode.posterAssetId) }}
                </strong>
              </div>
              <div v-else class="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <strong class="text-xs font-semibold">{{ t(`${SECTION}.posterSource`) }}</strong>
                <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${SECTION}.noPoster`) }}</span>
              </div>
            </div>
            <div class="resource-row__controls">
              <md-outlined-select
                v-if="episode.posterAssetId"
                class="inline-policy-select"
                menu-positioning="fixed"
                :label="t('download.settings.permission')"
                :value="policyOf(episode.posterAssetId)"
                :disabled="disabled || undefined"
                @change="setPolicy(episode.posterAssetId, $event)"
              >
                <md-select-option v-for="opt in policyOptions" :key="opt.value" :value="opt.value" :display-text="opt.label">
                  <div slot="headline">{{ opt.label }}</div>
                </md-select-option>
              </md-outlined-select>
              <md-text-button
                v-if="episode.posterAssetId"
                class="compact-btn"
                :disabled="disabled || undefined"
                @click="clearEpisodePoster(epIdx)"
              >
                {{ t(`${SECTION}.clearPoster`) }}
              </md-text-button>
              <md-icon-button
                v-if="mediaPicker"
                type="button"
                :data-testid="`review-video-poster-library-${epIdx}`"
                :disabled="disabled || uploading || undefined"
                :title="t('creator.mediaAsset.chooseLibrary')"
                :aria-label="t('creator.mediaAsset.chooseLibrary')"
                @click="pickEpisodePosterFromLibrary(epIdx)"
              >
                <UIcon name="i-lucide-library" class="size-4" />
              </md-icon-button>
              <md-outlined-button
                class="compact-btn"
                :disabled="disabled || uploading || undefined"
                @click="uploadEpisodePoster(epIdx)"
              >
                <UIcon slot="icon" name="i-lucide-upload" class="size-3.5" />
                {{ episode.posterAssetId ? t(`${SECTION}.replacePoster`) : t(`${SECTION}.uploadPoster`) }}
              </md-outlined-button>
            </div>
          </div>

          <!-- 本集关联多语字幕轨：0 条时收束为单行紧凑条，有字幕时展开列表 -->
          <div class="subtitles-panel" :class="{ 'subtitles-panel--collapsed': !episode.subtitles.length }">
            <div class="subtitles-panel__header">
              <div class="flex min-w-0 items-center gap-2.5">
                <span class="resource-slot__icon"><UIcon name="i-lucide-captions" class="size-4" /></span>
                <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                  <strong class="text-xs font-semibold">{{ t(`${SECTION}.subtitlesHeading`) }}</strong>
                  <span v-if="episode.subtitles.length" class="subtitles-panel__count">{{ episode.subtitles.length }}</span>
                  <span v-else class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${SECTION}.noSubtitles`) }}</span>
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <md-text-button
                  v-if="mediaPicker"
                  class="compact-btn"
                  :data-testid="`review-video-add-subtitle-library-${epIdx}`"
                  :disabled="disabled || uploading || undefined"
                  @click="addEpisodeSubtitlesFromLibrary(epIdx)"
                >
                  <UIcon slot="icon" name="i-lucide-library" class="size-3.5" />
                  {{ t('admin.content.review.moderatorEditor.mediaLibrary.pickShort') }}
                </md-text-button>
                <md-filled-tonal-button
                  class="compact-btn"
                  :data-testid="`review-video-add-subtitle-${epIdx}`"
                  :disabled="disabled || uploading || undefined"
                  @click="addEpisodeSubtitle(epIdx)"
                >
                  <UIcon slot="icon" name="i-lucide-upload" class="size-3.5" />
                  {{ t(`${SECTION}.addSubtitle`) }}
                </md-filled-tonal-button>
              </div>
            </div>

            <div v-if="episode.subtitles.length" class="subtitle-list">
              <div
                v-for="(sub, subIdx) in episode.subtitles"
                :key="sub.subtitleId || `sub-${epIdx}-${subIdx}`"
                class="subtitle-row"
                :data-testid="`review-video-subtitle-${epIdx}-${subIdx}`"
              >
                <div class="subtitle-row__file">
                  <span class="subtitle-format-badge">{{ sub.format }}</span>
                  <strong class="min-w-0 flex-1 truncate text-xs font-semibold" :title="assetLabel(sub.assetId)">
                    {{ assetLabel(sub.assetId) }}
                  </strong>
                  <md-filter-chip
                    class="subtitle-default-chip"
                    :label="t(`${SECTION}.defaultSubtitle`)"
                    :selected="sub.defaultSubtitle || undefined"
                    :disabled="disabled || undefined"
                    @click.prevent="toggleDefaultSubtitle(epIdx, subIdx)"
                  />
                  <md-text-button
                    v-if="mediaPicker"
                    class="compact-btn"
                    :data-testid="`review-video-subtitle-library-${epIdx}-${subIdx}`"
                    :disabled="disabled || uploading || undefined"
                    @click="replaceEpisodeSubtitleFromLibrary(epIdx, subIdx)"
                  >
                    {{ t('admin.content.review.moderatorEditor.mediaLibrary.pickShort') }}
                  </md-text-button>
                  <md-text-button
                    class="compact-btn"
                    :disabled="disabled || uploading || undefined"
                    @click="replaceEpisodeSubtitle(epIdx, subIdx)"
                  >
                    {{ t(`${SECTION}.replaceSubtitle`) }}
                  </md-text-button>
                  <md-icon-button
                    type="button"
                    :data-testid="`review-video-subtitle-remove-${epIdx}-${subIdx}`"
                    :disabled="disabled || undefined"
                    :aria-label="t(`${SECTION}.removeSubtitle`)"
                    @click="removeSubtitle(epIdx, subIdx)"
                  >
                    <UIcon name="i-lucide-trash-2" class="size-4" />
                  </md-icon-button>
                </div>

                <div class="subtitle-row__fields">
                  <md-outlined-select
                    menu-positioning="fixed"
                    :label="t(`${SECTION}.subtitleLanguage`)"
                    :value="sub.languageTag"
                    :disabled="disabled || undefined"
                    @change="updateSubtitleLanguage(epIdx, subIdx, valueFromEvent($event))"
                  >
                    <md-select-option
                      v-for="lang in languageOptionsFor(sub.languageTag)"
                      :key="lang.value"
                      :value="lang.value"
                      :display-text="lang.label"
                    >
                      <div slot="headline">{{ lang.label }}</div>
                    </md-select-option>
                  </md-outlined-select>

                  <md-outlined-text-field
                    :label="t(`${SECTION}.subtitleLabel`)"
                    :value="sub.label"
                    :disabled="disabled || undefined"
                    @input="patchSubtitle(epIdx, subIdx, { label: valueFromEvent($event).slice(0, 100) })"
                  />

                  <md-outlined-select
                    menu-positioning="fixed"
                    :label="t(`${SECTION}.subtitleFormat`)"
                    :value="sub.format"
                    :disabled="disabled || undefined"
                    @change="patchSubtitle(epIdx, subIdx, { format: valueFromEvent($event) as SubtitleFormat })"
                  >
                    <md-select-option v-for="fmt in SUBTITLE_FORMATS" :key="fmt" :value="fmt" :display-text="fmt">
                      <div slot="headline">{{ fmt }}</div>
                    </md-select-option>
                  </md-outlined-select>

                  <md-outlined-select
                    menu-positioning="fixed"
                    :label="t('download.settings.permission')"
                    :value="policyOf(sub.assetId)"
                    :disabled="disabled || undefined"
                    @change="setPolicy(sub.assetId, $event)"
                  >
                    <md-select-option v-for="opt in policyOptions" :key="opt.value" :value="opt.value" :display-text="opt.label">
                      <div slot="headline">{{ opt.label }}</div>
                    </md-select-option>
                  </md-outlined-select>
                </div>
              </div>
            </div>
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

.episode-stack {
  display: grid;
  gap: 14px;
}

.episode-unit {
  display: grid;
  gap: 10px;
  padding: 14px;
  border-radius: 18px;
  background: var(--md-sys-color-surface-container);
}

.episode-unit__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.episode-unit__title-wrap {
  display: flex;
  min-width: 0;
  flex: 1 1 auto;
  align-items: center;
  gap: 10px;
}

.episode-unit__pill {
  display: inline-flex;
  height: 28px;
  min-width: 36px;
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

.episode-unit__title-field {
  flex: 1 1 auto;
  min-width: 0;
}

.episode-unit__actions {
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

.subtitles-panel {
  display: grid;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--md-sys-color-surface-container-low);
}

.subtitles-panel--collapsed {
  padding-block: 8px;
}

.subtitles-panel__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.subtitles-panel__header strong {
  font-size: 13px;
  font-weight: 700;
}

.subtitles-panel__count {
  border-radius: 9999px;
  padding: 1px 8px;
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface-variant);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.subtitle-list {
  display: grid;
  gap: 10px;
}

.subtitle-row {
  display: grid;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--md-sys-color-surface-container);
}

.subtitle-row__file {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.subtitle-format-badge {
  border-radius: 6px;
  padding: 2px 7px;
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  font-size: 11px;
  font-weight: 700;
}

.subtitle-default-chip {
  --md-filter-chip-container-height: 28px;
  --md-filter-chip-label-text-size: 11.5px;
}

.subtitle-row__fields {
  display: grid;
  grid-template-columns: minmax(120px, 1.1fr) minmax(140px, 1.4fr) minmax(96px, 0.8fr) minmax(135px, 1.1fr);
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
.subtitle-row__fields md-outlined-select {
  width: 100%;
  min-width: 0;
}

@media (max-width: 820px) {
  .subtitle-row__fields {
    grid-template-columns: 1fr;
  }

  .resource-row__controls {
    flex: 1 1 auto;
  }

  .inline-policy-select {
    flex: 1 1 124px;
    width: auto;
  }

  .episode-unit__top {
    flex-wrap: wrap;
  }
}
</style>
