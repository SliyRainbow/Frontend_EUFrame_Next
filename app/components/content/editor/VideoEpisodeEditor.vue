<script setup lang="ts">
/**
 * 视频分集与多语字幕直传编辑器。
 *
 * 每集支持按播放顺序编排视频文件、可选分集海报，以及基于对象存储直传的多语言字幕轨
 * （严格对齐 Artplayer 原生支持的 VTT / SRT / ASS / SSA 四种字幕格式），并支持就地配置各项媒体下载条件。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import UMdSelect from '../../ui/UMdSelect.vue'
import MediaAssetField from './MediaAssetField.vue'
import {
  SUBTITLE_LANGUAGE_CODES,
  createVideoEpisode,
  createVideoSubtitle,
  inferSubtitleMetadataFromFilename,
  type ContentDraftValidationIssue,
  type VideoEpisodeDraft,
  type VideoSubtitleDraft
} from '../../../features/content/model/draft'
import {
  DOWNLOAD_POLICIES,
  isDownloadPolicy,
  resolveAssetDownloadPolicy,
  type ContentDownloadSettings,
  type DownloadPolicy
} from '../../../features/content/model/downloadSettings'

const props = withDefaults(defineProps<{
  episodes: VideoEpisodeDraft[]
  issues?: ContentDraftValidationIssue[]
  downloadSettings?: ContentDownloadSettings
}>(), {
  issues: () => [],
  downloadSettings: undefined
})

const emit = defineEmits<{
  'update:episodes': [episodes: VideoEpisodeDraft[]]
  'update:downloadPolicy': [assetId: string, policy: DownloadPolicy]
}>()

const { t } = useI18n()

const downloadOptions = computed(() => DOWNLOAD_POLICIES.map(value => ({
  value,
  label: t(`download.settings.policies.${value}`)
})))

function policyOf(assetId: string | undefined): DownloadPolicy {
  return resolveAssetDownloadPolicy(props.downloadSettings, assetId)
}

function setPolicy(assetId: string | undefined, next: string) {
  if (assetId && isDownloadPolicy(next)) {
    emit('update:downloadPolicy', assetId, next)
  }
}

function defaultLabelForLanguage(languageTag: string): string {
  const matched = SUBTITLE_LANGUAGE_CODES.find(code => code.toLowerCase() === languageTag.trim().toLowerCase())
  if (!matched || matched === 'und') return ''
  return t(`creator.video.subtitles.languages.${matched}`)
}

function languageOptionsFor(currentTag: string): Array<{ value: string, label: string }> {
  const options: Array<{ value: string, label: string }> = SUBTITLE_LANGUAGE_CODES.map(code => ({
    value: code,
    label: t(`creator.video.subtitles.languages.${code}`)
  }))
  const trimmed = currentTag.trim()
  if (trimmed && !options.some(option => option.value.toLowerCase() === trimmed.toLowerCase())) {
    options.unshift({ value: trimmed, label: trimmed })
  }
  return options
}

function addEpisode() {
  emit('update:episodes', [...props.episodes, createVideoEpisode()])
}

function removeEpisode(index: number) {
  emit('update:episodes', props.episodes.filter((_, episodeIndex) => episodeIndex !== index))
}

function moveEpisode(index: number, direction: -1 | 1) {
  const target = index + direction
  if (target < 0 || target >= props.episodes.length) return
  const next = [...props.episodes]
  const current = next[index]
  const replacement = next[target]
  if (!current || !replacement) return
  next[index] = replacement
  next[target] = current
  emit('update:episodes', next)
}

function updateEpisode(index: number, patch: Partial<VideoEpisodeDraft>) {
  emit('update:episodes', props.episodes.map((episode, episodeIndex) => episodeIndex === index ? { ...episode, ...patch } : episode))
}

function addSubtitle(episodeIndex: number) {
  const episode = props.episodes[episodeIndex]
  if (!episode) return
  const created = createVideoSubtitle(episode.subtitles)
  created.label = defaultLabelForLanguage(created.languageTag)
  updateEpisode(episodeIndex, { subtitles: [...episode.subtitles, created] })
}

function removeSubtitle(episodeIndex: number, subtitleIndex: number) {
  const episode = props.episodes[episodeIndex]
  if (!episode) return
  const remaining = episode.subtitles.filter((_, index) => index !== subtitleIndex)
  if (remaining.length > 0 && !remaining.some(item => item.defaultSubtitle)) {
    const first = remaining[0]
    if (first) remaining[0] = { ...first, defaultSubtitle: true }
  }
  updateEpisode(episodeIndex, { subtitles: remaining })
}

function patchSubtitle(episodeIndex: number, subtitleIndex: number, patch: Partial<VideoSubtitleDraft>) {
  const episode = props.episodes[episodeIndex]
  if (!episode) return
  updateEpisode(episodeIndex, {
    subtitles: episode.subtitles.map((item, index) => index === subtitleIndex ? { ...item, ...patch } : item)
  })
}

function toggleDefaultSubtitle(episodeIndex: number, subtitleIndex: number) {
  const episode = props.episodes[episodeIndex]
  const target = episode?.subtitles[subtitleIndex]
  if (!episode || !target) return
  const nextDefault = !target.defaultSubtitle
  updateEpisode(episodeIndex, {
    subtitles: episode.subtitles.map((item, index) => ({
      ...item,
      defaultSubtitle: index === subtitleIndex ? nextDefault : false
    }))
  })
}

function updateSubtitleLanguage(episodeIndex: number, subtitleIndex: number, nextLanguage: string) {
  const episode = props.episodes[episodeIndex]
  const current = episode?.subtitles[subtitleIndex]
  if (!current) return
  const previousAutoLabel = defaultLabelForLanguage(current.languageTag)
  const shouldSyncLabel = !current.label.trim() || current.label.trim() === previousAutoLabel
  patchSubtitle(episodeIndex, subtitleIndex, {
    languageTag: nextLanguage,
    ...(shouldSyncLabel ? { label: defaultLabelForLanguage(nextLanguage) } : {})
  })
}

function onSubtitlePicked(
  episodeIndex: number,
  subtitleIndex: number,
  picked: { id: string, originalFilename: string }
) {
  const episode = props.episodes[episodeIndex]
  const current = episode?.subtitles[subtitleIndex]
  if (!episode || !current) return
  const inferred = inferSubtitleMetadataFromFilename(picked.originalFilename)
  const previousAutoLabel = defaultLabelForLanguage(current.languageTag)
  const canReplaceLabel = !current.label.trim() || current.label.trim() === previousAutoLabel
  const targetLanguage = inferred.languageTag ?? current.languageTag
  let nextLabel = current.label
  if (canReplaceLabel) {
    nextLabel = inferred.bilingual
      ? t('creator.video.subtitles.bilingualZhEn')
      : defaultLabelForLanguage(targetLanguage)
  }
  patchSubtitle(episodeIndex, subtitleIndex, {
    assetId: picked.id,
    ...(inferred.format ? { format: inferred.format } : {}),
    languageTag: targetLanguage,
    label: nextLabel
  })
}

function subtitleIssueMessage(episodeIndex: number, subtitleIndex: number): string {
  const prefix = `video.episodes.${episodeIndex}.subtitles.${subtitleIndex}`
  const found = props.issues.find(issue => issue.path === prefix || issue.path.startsWith(`${prefix}.`))
  if (!found) return ''
  if (found.path.endsWith('.assetId') && found.code === 'required') return t('creator.video.subtitles.issues.fileRequired')
  if (found.code === 'duplicate') return t('creator.video.subtitles.issues.duplicate')
  return t(`creator.validation.${found.code}`)
}

function updateValue(event: Event): string {
  return (event.target as HTMLInputElement | HTMLSelectElement).value
}
</script>

<template>
  <section data-testid="video-episode-editor" class="space-y-4">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-base font-semibold">
          {{ t('creator.video.section') }}
        </h2>
        <p class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('creator.video.description') }}
        </p>
      </div>
      <button data-testid="add-video-episode" type="button" class="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--md-sys-color-secondary-container)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-secondary-container)]" @click="addEpisode">
        <UIcon name="i-lucide-plus" class="size-4" />
        {{ t('creator.video.addEpisode') }}
      </button>
    </header>

    <div v-if="episodes.length" class="divide-y divide-[var(--md-sys-color-surface-container-highest)]">
      <article v-for="(episode, index) in episodes" :key="episode.episodeId ?? `episode-${index}`" :data-testid="`video-episode-${index}`" class="py-5 first:pt-0 last:pb-0">
        <div class="mb-3 flex min-h-10 flex-wrap items-center gap-3">
          <h3 class="shrink-0 text-sm font-semibold">
            {{ t('creator.video.episodeNumber', { number: index + 1 }) }}
          </h3>
          <label class="order-last w-full min-w-0 sm:order-none sm:w-auto sm:flex-1">
            <span class="sr-only">{{ t('creator.video.episodeTitle') }}</span>
            <input :value="episode.title" :aria-label="t('creator.video.episodeTitle')" :placeholder="t('creator.video.episodeTitle')" maxlength="200" required class="h-10 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="updateEpisode(index, { title: updateValue($event) })">
          </label>
          <div class="ml-auto flex shrink-0 items-center gap-1">
            <button type="button" class="grid size-9 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40" :disabled="index === 0" :title="t('creator.editor.moveUp')" :aria-label="t('creator.editor.moveUp')" @click="moveEpisode(index, -1)">
              <UIcon name="i-lucide-arrow-up" class="size-4" />
            </button>
            <button type="button" class="grid size-9 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40" :disabled="index === episodes.length - 1" :title="t('creator.editor.moveDown')" :aria-label="t('creator.editor.moveDown')" @click="moveEpisode(index, 1)">
              <UIcon name="i-lucide-arrow-down" class="size-4" />
            </button>
            <button type="button" class="grid size-9 place-items-center rounded-full text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]" :title="t('creator.video.removeEpisode')" :aria-label="t('creator.video.removeEpisode')" @click="removeEpisode(index)">
              <UIcon name="i-lucide-trash-2" class="size-4" />
            </button>
          </div>
        </div>

        <div class="grid items-start gap-3 md:grid-cols-2">
          <MediaAssetField
            :model-value="episode.videoAssetId"
            :label="t('creator.video.videoAsset')"
            kind="video"
            layout="row"
            required
            show-download-policy
            :download-policy="policyOf(episode.videoAssetId)"
            :test-id="`video-asset-${index}`"
            @update:model-value="updateEpisode(index, { videoAssetId: $event })"
            @update:download-policy="setPolicy(episode.videoAssetId, $event)"
          />
          <MediaAssetField
            :model-value="episode.posterAssetId"
            :label="t('creator.video.posterAsset')"
            kind="image"
            layout="row"
            show-download-policy
            :download-policy="policyOf(episode.posterAssetId)"
            :test-id="`video-poster-${index}`"
            @update:model-value="updateEpisode(index, { posterAssetId: $event })"
            @update:download-policy="setPolicy(episode.posterAssetId, $event)"
          />
        </div>

        <div
          :data-testid="`video-subtitles-section-${index}`"
          :class="episode.subtitles.length
            ? 'mt-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/70 bg-[var(--md-sys-color-surface-container-lowest)] p-3.5'
            : 'mt-2 flex items-center justify-between gap-2 rounded-lg bg-[var(--md-sys-color-surface-container-low)]/70 px-3 py-1.5'"
        >
          <div class="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <UIcon name="i-lucide-captions" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
                <span class="text-xs font-medium sm:text-sm">{{ t('creator.video.subtitles.title') }}</span>
                <span v-if="episode.subtitles.length" class="inline-flex h-5 items-center rounded-full bg-[var(--md-sys-color-secondary-container)] px-2 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)] tabular-nums">
                  {{ episode.subtitles.length }}
                </span>
              </div>
              <p v-if="episode.subtitles.length" class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('creator.video.subtitles.hint') }}
              </p>
            </div>
            <button
              :data-testid="`add-video-subtitle-${index}`"
              type="button"
              class="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-secondary-container)] px-3 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)] hover:opacity-90"
              @click="addSubtitle(index)"
            >
              <UIcon name="i-lucide-plus" class="size-3.5" />
              {{ t('creator.video.subtitles.add') }}
            </button>
          </div>

          <div v-if="episode.subtitles.length" class="mt-3 space-y-3">
            <div
              v-for="(subtitle, subIndex) in episode.subtitles"
              :key="subtitle.subtitleId ?? `sub-${subIndex}`"
              :data-testid="`video-subtitle-${index}-${subIndex}`"
              class="rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-3"
            >
              <div class="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
                <MediaAssetField
                  :model-value="subtitle.assetId"
                  :label="t('creator.video.subtitles.file')"
                  kind="subtitle"
                  layout="row"
                  required
                  :test-id="`video-subtitle-asset-${index}-${subIndex}`"
                  @update:model-value="patchSubtitle(index, subIndex, { assetId: $event })"
                  @asset-picked="onSubtitlePicked(index, subIndex, $event)"
                />

                <div class="space-y-3">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span
                      :data-testid="`video-subtitle-format-${index}-${subIndex}`"
                      class="inline-flex h-6 items-center rounded-md bg-[var(--md-sys-color-surface-container-highest)] px-2 text-xs font-semibold tracking-wide text-[var(--md-sys-color-on-surface-variant)]"
                    >
                      {{ subtitle.format }}
                    </span>

                    <div class="flex items-center gap-1.5">
                      <button
                        :data-testid="`video-subtitle-default-${index}-${subIndex}`"
                        type="button"
                        :aria-pressed="subtitle.defaultSubtitle"
                        class="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors"
                        :class="subtitle.defaultSubtitle
                          ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                          : 'border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)]'"
                        @click="toggleDefaultSubtitle(index, subIndex)"
                      >
                        <UIcon :name="subtitle.defaultSubtitle ? 'i-lucide-check' : 'i-lucide-circle'" class="size-3.5" />
                        {{ t('creator.video.subtitles.default') }}
                      </button>

                      <button
                        :data-testid="`video-subtitle-remove-${index}-${subIndex}`"
                        type="button"
                        class="grid size-8 place-items-center rounded-full text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]"
                        :title="t('creator.video.subtitles.remove')"
                        :aria-label="t('creator.video.subtitles.remove')"
                        @click="removeSubtitle(index, subIndex)"
                      >
                        <UIcon name="i-lucide-trash-2" class="size-4" />
                      </button>
                    </div>
                  </div>

                  <div class="grid gap-2.5 sm:grid-cols-3">
                    <UMdSelect
                      size="sm"
                      :model-value="subtitle.languageTag"
                      :options="languageOptionsFor(subtitle.languageTag)"
                      :label="t('creator.video.subtitles.language')"
                      :test-id="`video-subtitle-lang-${index}-${subIndex}`"
                      @update:model-value="updateSubtitleLanguage(index, subIndex, $event)"
                    />

                    <label class="block space-y-1">
                      <span class="block text-xs font-medium leading-4 text-[var(--md-sys-color-on-surface-variant)]">{{ t('creator.video.subtitles.label') }}</span>
                      <input
                        :data-testid="`video-subtitle-label-${index}-${subIndex}`"
                        :value="subtitle.label"
                        maxlength="100"
                        :placeholder="t('creator.video.subtitles.labelPlaceholder')"
                        class="h-10 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]"
                        @input="patchSubtitle(index, subIndex, { label: updateValue($event) })"
                      >
                    </label>

                    <UMdSelect
                      size="sm"
                      :disabled="!subtitle.assetId"
                      :model-value="policyOf(subtitle.assetId)"
                      :options="downloadOptions"
                      :label="t('download.settings.permission')"
                      :test-id="`video-subtitle-policy-${index}-${subIndex}`"
                      @update:model-value="setPolicy(subtitle.assetId, $event)"
                    />
                  </div>
                </div>
              </div>

              <p v-if="subtitleIssueMessage(index, subIndex)" role="alert" class="mt-2 text-xs text-[var(--md-sys-color-error)]">
                {{ subtitleIssueMessage(index, subIndex) }}
              </p>
            </div>
          </div>
        </div>
      </article>
    </div>

    <button v-else data-testid="video-empty-add" type="button" class="flex min-h-24 w-full items-center justify-center gap-2 rounded-lg bg-[var(--md-sys-color-surface-container-low)] px-4 text-sm font-semibold text-[var(--md-sys-color-primary)]" @click="addEpisode">
      <UIcon name="i-lucide-circle-plus" class="size-5" />
      {{ t('creator.video.empty') }}
    </button>
  </section>
</template>
