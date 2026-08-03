<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { MusicTrackData } from '../../../types/music'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'

const props = withDefaults(defineProps<{ data: MusicTrackData; showRank?: boolean }>(), { showRank: true })

const rankText = computed(() => String(props.data.rank).padStart(2, '0'))
const coverFailed = ref(false)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })
const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
const hasCover = computed(() => Boolean(coverUrl.value && !coverFailed.value))
</script>

<template>
  <NuxtLink
    data-testid="music-track-card"
    :to="`/music/${encodeURIComponent(data.id)}`"
    class="group flex min-h-[4.5rem] items-center gap-3 rounded-[var(--md-sys-shape-extra-large)] px-3 py-2 outline-none transition hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-blue-500 dark:hover:bg-slate-800"
  >
    <span
      v-if="showRank"
      data-testid="music-track-rank"
      class="w-7 text-center text-xs font-semibold tabular-nums text-slate-400 group-hover:text-blue-600 dark:text-slate-500"
    >{{ rankText }}</span>
    <span
      data-testid="music-track-cover"
      class="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-slate-300 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-600"
    >
      <img
        v-if="hasCover"
        class="absolute inset-0 h-full w-full object-cover"
        :src="coverUrl"
        :alt="data.title"
        loading="lazy"
        @error="coverFailed = true"
      >
      <UIcon v-else name="i-lucide-music-2" class="size-5" />
    </span>
    <div class="flex min-w-0 flex-1 flex-col">
      <h4
        data-testid="music-track-title"
        class="truncate text-sm font-medium text-slate-900 group-hover:text-blue-600 dark:text-slate-100"
      >{{ data.title }}</h4>
      <div
        data-testid="music-track-meta"
        class="truncate text-xs text-slate-500 dark:text-slate-400"
      >{{ data.artist }} · {{ data.album }}</div>
    </div>
    <div class="hidden items-center gap-3 text-xs text-slate-400 sm:flex">
      <span>{{ data.date }}</span>
      <span><UIcon name="i-lucide-eye" class="inline size-3" /> {{ data.views }}</span>
      <span><UIcon name="i-lucide-heart" class="inline size-3" /> {{ data.likes }}</span>
    </div>
    <span data-testid="music-track-duration" class="text-xs tabular-nums text-slate-400 dark:text-slate-500">{{ data.duration }}</span>
  </NuxtLink>
</template>
