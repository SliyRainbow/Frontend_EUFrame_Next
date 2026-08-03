<script setup lang="ts">
import { computed } from 'vue'
import type { MusicChartData } from '../../../types/content-cards'

const props = defineProps<{ data: MusicChartData }>()

const coverStyle = computed(() => {
  const h = props.data.coverHue
  return `background-image: linear-gradient(135deg, hsl(${h} 60% 50%), hsl(${(h + 40) % 360} 65% 40%));`
})
</script>

<template>
  <div class="md3-card overflow-hidden rounded-[var(--md-sys-shape-extra-large)] ring-1 ring-slate-100 dark:ring-slate-800">
    <div
      data-testid="chart-card-cover"
      class="flex h-20 items-end px-3 pb-2"
      :style="coverStyle"
    >
      <h3
        data-testid="chart-card-name"
        class="text-sm font-bold text-white drop-shadow"
      >{{ data.name }}</h3>
    </div>
    <ul class="divide-y divide-slate-100 bg-white px-3 dark:divide-slate-800 dark:bg-slate-900">
      <li
        v-for="(track, idx) in data.tracks"
        :key="idx"
        data-testid="chart-card-track"
        class="flex items-center gap-2 py-2 text-xs"
      >
        <span class="w-4 text-center font-medium tabular-nums" :class="idx < 3 ? 'text-red-500' : 'text-slate-400'">{{ idx + 1 }}</span>
        <span class="flex-1 truncate font-medium text-slate-800 dark:text-slate-200">{{ track.title }}</span>
        <span class="truncate text-slate-400 dark:text-slate-500">{{ track.artist }}</span>
      </li>
    </ul>
  </div>
</template>
