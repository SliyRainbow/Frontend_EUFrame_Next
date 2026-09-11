<script setup lang="ts">
import type { AudioPlayerController } from '../../../composables/content/useAudioPlayer'
import type { MusicMediaSource } from '../../../features/content/model/music-detail'
import type { MusicLyricsSource } from '../../../types/music'
import MusicPlayerPanel from './MusicPlayerPanel.vue'
import MusicSourcePlaceholderCard from './MusicSourcePlaceholderCard.vue'

defineProps<{
  articleId: string
  title: string
  artist: string
  album: string
  coverUrl: string
  dominantColor?: string
  audioSources: MusicMediaSource[]
  lyricsSource?: MusicLyricsSource | null
  player: AudioPlayerController
  loading?: boolean
}>()
</script>

<template>
  <section data-testid="music-media-stage">
    <div v-if="loading" data-testid="music-media-stage-skeleton" class="overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-white p-5 ring-1 ring-slate-100 dark:bg-slate-900 dark:ring-slate-800" aria-hidden="true">
      <div class="grid min-h-80 gap-6 md:grid-cols-[15rem_minmax(0,1fr)] md:items-center">
        <div class="mx-auto aspect-square w-full max-w-56 animate-pulse rounded-full bg-slate-200 ring-4 ring-slate-100 dark:bg-slate-800 dark:ring-slate-800/50" />
        <div class="space-y-4">
          <div class="h-7 w-2/3 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div class="h-4 w-1/3 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
          <div class="h-32 w-full animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/60" />
          <div class="h-2.5 w-full animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
          <div class="mx-auto h-12 w-40 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
    </div>
    <MusicPlayerPanel
      v-else-if="audioSources.length"
      :article-id="articleId"
      :title="title"
      :artist="artist"
      :album="album"
      :cover-url="coverUrl"
      :dominant-color="dominantColor"
      :tracks="audioSources"
      :lyrics-source="lyricsSource"
      :player="player"
    />
    <MusicSourcePlaceholderCard
      v-else
      :article-id="articleId"
      :title="title"
      :artist="artist"
      :album="album"
      :cover-url="coverUrl"
      :dominant-color="dominantColor"
    />
  </section>
</template>
