<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { MusicTrackData } from '../../../types/music'

const props = defineProps<{ data: MusicTrackData }>()

const coverFailed = ref(false)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })
const cover = computed(() => safeImageUrl(props.data.coverUrl))
const hasCover = computed(() => Boolean(cover.value && !coverFailed.value))
</script>

<template>
  <NuxtLink
    data-testid="music-feature-card"
    :to="`/music/${encodeURIComponent(data.id)}`"
    class="group relative flex min-h-80 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-slate-950 text-white shadow-lg outline-none ring-1 ring-slate-900/10 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:ring-white/10"
  >
    <img
      v-if="hasCover"
      :src="cover"
      :alt="data.title"
      class="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105"
      loading="lazy"
      @error="coverFailed = true"
    >
    <div v-else class="absolute inset-0 grid place-items-center text-slate-600">
      <UIcon name="i-lucide-music-2" class="size-16" />
    </div>
    <div class="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/55 to-slate-950/10" />
    <div class="relative mt-auto p-6">
      <p class="text-xs font-bold uppercase tracking-[.18em] text-blue-200">Featured</p>
      <h3 class="mt-2 text-2xl font-extrabold sm:text-3xl">{{ data.title }}</h3>
      <p class="mt-1 text-sm text-slate-200">{{ data.artist }} · {{ data.album }}</p>
      <p v-if="data.summary" class="mt-3 line-clamp-2 max-w-2xl text-sm text-slate-200">{{ data.summary }}</p>
      <div class="mt-4 flex flex-wrap gap-2">
        <span v-for="tag in data.tags.slice(0, 3)" :key="tag" class="rounded-full bg-white/15 px-2.5 py-1 text-xs backdrop-blur">{{ tag }}</span>
      </div>
      <div class="mt-4 flex gap-4 text-xs text-slate-300">
        <span><UIcon name="i-lucide-eye" /> {{ data.views }}</span>
        <span><UIcon name="i-lucide-heart" /> {{ data.likes }}</span>
      </div>
    </div>
  </NuxtLink>
</template>
