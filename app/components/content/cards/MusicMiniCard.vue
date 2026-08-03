<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { MusicTrackData } from '../../../types/music'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'

const props = withDefaults(defineProps<{ data: MusicTrackData; rank?: number }>(), { rank: 0 })

const coverFailed = ref(false)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })
const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
const hasCover = computed(() => Boolean(coverUrl.value && !coverFailed.value))
</script>

<template>
  <NuxtLink
    data-testid="music-mini-card"
    :to="`/music/${encodeURIComponent(data.id)}`"
    class="group flex flex-col gap-1.5 rounded-[var(--md-sys-shape-extra-large)] focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
  >
    <div
      data-testid="music-mini-card-cover"
      class="relative aspect-square w-full overflow-hidden rounded-md border border-slate-200 bg-slate-50 text-slate-300 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-600"
    >
      <img
        v-if="hasCover"
        class="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
        :src="coverUrl"
        :alt="data.title"
        loading="lazy"
        @error="coverFailed = true"
      >
      <div v-else class="absolute inset-0 grid place-items-center">
        <UIcon name="i-lucide-music-2" class="size-6" />
      </div>
      <span
        v-if="rank"
        data-testid="music-mini-card-rank"
        class="absolute left-2 top-2 rounded-md bg-[var(--md-sys-color-surface-container-lowest)] px-2 py-1 text-xs font-black tabular-nums text-[var(--md-sys-color-on-surface)] shadow-sm backdrop-blur"
      >{{ String(rank).padStart(2, '0') }}</span>
      <span
        data-testid="music-mini-card-duration"
        class="absolute bottom-1.5 right-1.5 rounded bg-black/50 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-white backdrop-blur-sm"
      >{{ data.duration }}</span>
    </div>
    <div data-testid="music-mini-card-content" class="flex flex-col gap-1.5">
      <div
        data-testid="music-mini-card-title"
        class="truncate text-sm font-medium text-slate-900 group-hover:text-blue-600 dark:text-slate-100"
      >{{ data.title }}</div>
      <div
        data-testid="music-mini-card-meta"
        class="truncate text-xs text-slate-500 dark:text-slate-400"
      >{{ data.artist }} · {{ data.album }}</div>
    </div>
  </NuxtLink>
</template>
