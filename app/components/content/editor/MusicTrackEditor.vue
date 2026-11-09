<script setup lang="ts">
import { useI18n } from '#imports'
import MediaAssetField from './MediaAssetField.vue'
import { createMusicTrack, type MusicTrackDraft } from '../../../features/content/model/content-draft'

const props = defineProps<{
  albumTitle: string
  albumArtist: string
  releaseDate: string
  tracks: MusicTrackDraft[]
}>()

const emit = defineEmits<{
  'update:albumTitle': [value: string]
  'update:albumArtist': [value: string]
  'update:releaseDate': [value: string]
  'update:tracks': [tracks: MusicTrackDraft[]]
}>()

const { t } = useI18n()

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

function value(event: Event): string {
  return (event.target as HTMLInputElement).value
}

function numberValue(event: Event): number {
  return Number.parseInt((event.target as HTMLInputElement).value, 10) || 1
}
</script>

<template>
  <section data-testid="music-track-editor" class="space-y-5">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-base font-semibold">{{ t('creator.music.section') }}</h2>
        <p class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('creator.music.description') }}</p>
      </div>
      <button data-testid="add-music-track" type="button" class="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--md-sys-color-secondary-container)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-secondary-container)]" @click="addTrack">
        <UIcon name="i-lucide-plus" class="size-4" />
        {{ t('creator.music.addTrack') }}
      </button>
    </header>

    <div class="grid gap-4 md:grid-cols-3">
      <label class="space-y-1.5">
        <span class="text-sm font-medium">{{ t('creator.music.albumTitle') }}</span>
        <input data-testid="music-album-title" :value="albumTitle" maxlength="200" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="emit('update:albumTitle', value($event))">
      </label>
      <label class="space-y-1.5">
        <span class="text-sm font-medium">{{ t('creator.music.albumArtist') }}</span>
        <input :value="albumArtist" maxlength="200" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="emit('update:albumArtist', value($event))">
      </label>
      <label class="space-y-1.5">
        <span class="text-sm font-medium">{{ t('creator.music.releaseDate') }}</span>
        <input :value="releaseDate" type="date" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="emit('update:releaseDate', value($event))">
      </label>
    </div>

    <div v-if="tracks.length" class="divide-y divide-[var(--md-sys-color-surface-container-highest)]">
      <article v-for="(track, index) in tracks" :key="track.trackId ?? `track-${index}`" :data-testid="`music-track-${index}`" class="py-5 first:pt-0 last:pb-0">
        <div class="mb-4 flex min-h-10 items-center justify-between gap-3">
          <h3 class="min-w-0 truncate text-sm font-semibold">{{ t('creator.music.trackNumberLabel', { number: index + 1 }) }}</h3>
          <div class="flex shrink-0 items-center gap-1">
            <button type="button" class="grid size-9 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40" :disabled="index === 0" :title="t('creator.editor.moveUp')" :aria-label="t('creator.editor.moveUp')" @click="moveTrack(index, -1)"><UIcon name="i-lucide-arrow-up" class="size-4" /></button>
            <button type="button" class="grid size-9 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40" :disabled="index === tracks.length - 1" :title="t('creator.editor.moveDown')" :aria-label="t('creator.editor.moveDown')" @click="moveTrack(index, 1)"><UIcon name="i-lucide-arrow-down" class="size-4" /></button>
            <button type="button" class="grid size-9 place-items-center rounded-full text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]" :title="t('creator.music.removeTrack')" :aria-label="t('creator.music.removeTrack')" @click="removeTrack(index)"><UIcon name="i-lucide-trash-2" class="size-4" /></button>
          </div>
        </div>

        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <label class="space-y-1.5 sm:col-span-2">
            <span class="text-sm font-medium">{{ t('creator.music.trackTitle') }} *</span>
            <input :value="track.title" maxlength="200" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="updateTrack(index, { title: value($event) })">
          </label>
          <label class="space-y-1.5 sm:col-span-2 xl:col-span-1">
            <span class="text-sm font-medium">{{ t('creator.music.artist') }}</span>
            <input :value="track.artist" maxlength="200" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="updateTrack(index, { artist: value($event) })">
          </label>
          <div class="grid grid-cols-2 gap-3">
            <label class="space-y-1.5">
              <span class="text-sm font-medium">{{ t('creator.music.discNumber') }}</span>
              <input :value="track.discNumber" type="number" min="1" max="1000" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="updateTrack(index, { discNumber: numberValue($event) })">
            </label>
            <label class="space-y-1.5">
              <span class="text-sm font-medium">{{ t('creator.music.trackNumber') }}</span>
              <input :value="track.trackNumber" type="number" min="1" max="1000" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="updateTrack(index, { trackNumber: numberValue($event) })">
            </label>
          </div>
          <MediaAssetField class="xl:col-span-2" :model-value="track.audioAssetId" :label="t('creator.music.audioAsset')" kind="audio" layout="row" required :test-id="`music-audio-${index}`" @update:model-value="updateTrack(index, { audioAssetId: $event })" />
          <MediaAssetField class="xl:col-span-2" :model-value="track.coverAssetId" :label="t('creator.music.coverAsset')" kind="image" layout="row" :test-id="`music-cover-${index}`" @update:model-value="updateTrack(index, { coverAssetId: $event })" />
          <details class="sm:col-span-2 xl:col-span-4">
            <summary class="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-[var(--md-sys-color-on-surface-variant)]">
              <UIcon name="i-lucide-file-text" class="size-4" />
              {{ t('creator.music.lyricsOptional') }}
            </summary>
            <p class="pb-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('creator.music.lyricsDeferred') }}</p>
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
