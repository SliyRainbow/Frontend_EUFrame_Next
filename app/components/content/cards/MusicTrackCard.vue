<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { MusicTrackData } from '../../../mocks/sample-content'

const props = defineProps<{ data: MusicTrackData }>()

const rankText = computed(() => String(props.data.rank).padStart(2, '0'))
const coverStyle = computed(() => {
  const h = props.data.coverHue
  return `background-image: linear-gradient(135deg, hsl(${h} 65% 55%), hsl(${(h + 50) % 360} 70% 45%));`
})

// 真实封面优先；图片加载失败时静默回落到 hue 渐变方块，列表行不出现裂缝。
const coverFailed = ref(false)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })
const hasCover = computed(() => Boolean(props.data.coverUrl && !coverFailed.value))
</script>

<template>
  <article
    data-testid="music-track-card"
    class="group flex h-12 items-center gap-3 rounded-md px-2 hover:bg-blue-50 dark:hover:bg-slate-800"
  >
    <span
      data-testid="music-track-rank"
      class="w-6 text-center text-xs font-medium tabular-nums text-slate-400 group-hover:text-blue-600 dark:text-slate-500"
    >{{ rankText }}</span>
    <span
      data-testid="music-track-cover"
      class="relative size-10 shrink-0 overflow-hidden rounded ring-1 ring-slate-100 dark:ring-slate-800"
      :style="hasCover ? undefined : coverStyle"
    >
      <img
        v-if="hasCover"
        class="absolute inset-0 h-full w-full object-cover"
        :src="data.coverUrl!"
        :alt="data.title"
        loading="lazy"
        @error="coverFailed = true"
      >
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
    <span
      data-testid="music-track-duration"
      class="text-xs tabular-nums text-slate-400 dark:text-slate-500"
    >{{ data.duration }}</span>
  </article>
</template>
