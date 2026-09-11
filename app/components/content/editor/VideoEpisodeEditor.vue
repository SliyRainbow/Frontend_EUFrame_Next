<script setup lang="ts">
import { useI18n } from '#imports'
import MediaAssetField from './MediaAssetField.vue'
import { createVideoEpisode, type VideoEpisodeDraft } from '../../../features/content/model/content-draft'

const props = defineProps<{ episodes: VideoEpisodeDraft[] }>()
const emit = defineEmits<{ 'update:episodes': [episodes: VideoEpisodeDraft[]] }>()
const { t } = useI18n()

function addEpisode() {
  emit('update:episodes', [...props.episodes, createVideoEpisode(props.episodes.length)])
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

function updateValue(event: Event): string {
  return (event.target as HTMLInputElement).value
}
</script>

<template>
  <section data-testid="video-episode-editor" class="space-y-4">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-base font-semibold">{{ t('creator.video.section') }}</h2>
        <p class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('creator.video.description') }}</p>
      </div>
      <button data-testid="add-video-episode" type="button" class="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--md-sys-color-secondary-container)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-secondary-container)]" @click="addEpisode">
        <UIcon name="i-lucide-plus" class="size-4" />
        {{ t('creator.video.addEpisode') }}
      </button>
    </header>

    <div v-if="episodes.length" class="divide-y divide-[var(--md-sys-color-surface-container-highest)]">
      <article v-for="(episode, index) in episodes" :key="episode.episodeId ?? `episode-${index}`" :data-testid="`video-episode-${index}`" class="py-5 first:pt-0 last:pb-0">
        <div class="mb-4 flex min-h-10 items-center justify-between gap-3">
          <h3 class="min-w-0 truncate text-sm font-semibold">{{ t('creator.video.episodeNumber', { number: index + 1 }) }}</h3>
          <div class="flex shrink-0 items-center gap-1">
            <button type="button" class="grid size-9 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40" :disabled="index === 0" :title="t('creator.editor.moveUp')" :aria-label="t('creator.editor.moveUp')" @click="moveEpisode(index, -1)"><UIcon name="i-lucide-arrow-up" class="size-4" /></button>
            <button type="button" class="grid size-9 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40" :disabled="index === episodes.length - 1" :title="t('creator.editor.moveDown')" :aria-label="t('creator.editor.moveDown')" @click="moveEpisode(index, 1)"><UIcon name="i-lucide-arrow-down" class="size-4" /></button>
            <button type="button" class="grid size-9 place-items-center rounded-full text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]" :title="t('creator.video.removeEpisode')" :aria-label="t('creator.video.removeEpisode')" @click="removeEpisode(index)"><UIcon name="i-lucide-trash-2" class="size-4" /></button>
          </div>
        </div>

        <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(14rem,.7fr)_minmax(14rem,.7fr)]">
          <label class="space-y-1.5 md:col-span-2 xl:col-span-1">
            <span class="text-sm font-medium">{{ t('creator.video.episodeTitle') }} *</span>
            <input :value="episode.title" maxlength="200" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="updateEpisode(index, { title: updateValue($event) })">
          </label>
          <MediaAssetField :model-value="episode.videoAssetId" :label="t('creator.video.videoAsset')" kind="video" required :test-id="`video-asset-${index}`" @update:model-value="updateEpisode(index, { videoAssetId: $event })" />
          <MediaAssetField :model-value="episode.posterAssetId" :label="t('creator.video.posterAsset')" kind="image" :test-id="`video-poster-${index}`" @update:model-value="updateEpisode(index, { posterAssetId: $event })" />
        </div>

        <label class="mt-4 inline-flex min-h-10 cursor-pointer items-center gap-3 text-sm font-medium">
          <input :checked="episode.preview" type="checkbox" class="size-4 accent-[var(--md-sys-color-primary)]" @change="updateEpisode(index, { preview: ($event.target as HTMLInputElement).checked })">
          {{ t('creator.video.preview') }}
        </label>
      </article>
    </div>

    <button v-else data-testid="video-empty-add" type="button" class="flex min-h-24 w-full items-center justify-center gap-2 rounded-lg bg-[var(--md-sys-color-surface-container-low)] px-4 text-sm font-semibold text-[var(--md-sys-color-primary)]" @click="addEpisode">
      <UIcon name="i-lucide-circle-plus" class="size-5" />
      {{ t('creator.video.empty') }}
    </button>
  </section>
</template>
