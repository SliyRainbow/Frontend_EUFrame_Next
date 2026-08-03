<script setup lang="ts">
import { useI18n } from '#imports'
import type { VideoEpisodeDTO } from '../../../features/content/model/video-detail'

defineProps<{
  episodes: VideoEpisodeDTO[]
}>()

const emit = defineEmits<{
  (e: 'episode-select', episode: VideoEpisodeDTO): void
}>()

const { t } = useI18n()
</script>

<template>
  <section data-testid="video-episode-scroller" class="overflow-hidden rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:hidden">
    <div class="mb-3 flex items-center justify-between">
      <h2 class="text-base font-bold text-slate-900 dark:text-slate-100">{{ t('video.detail.episodes.title') }} <span class="text-slate-400">({{ episodes.length }})</span></h2>
      <button type="button" class="text-xs font-medium text-blue-500">{{ t('video.detail.episodes.seeAll') }}</button>
    </div>
    <div data-testid="video-episode-scroller-track" class="flex gap-2 overflow-x-auto pb-1">
      <button
        v-for="(episode, index) in episodes"
        :key="episode.id"
        data-testid="video-episode-scroller-item"
        type="button"
        class="min-w-[10rem] shrink-0 rounded-xl px-3.5 py-3 text-left transition"
        :class="episode.active ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-300' : 'bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300'"
        @click="emit('episode-select', episode)"
      >
        <div class="flex items-center gap-2 text-xs text-current/70">
          <span>{{ index + 1 }}</span>
          <span>{{ episode.duration }}</span>
        </div>
        <div class="mt-1 truncate text-sm font-semibold">{{ episode.title }}</div>
      </button>
    </div>
  </section>
</template>
