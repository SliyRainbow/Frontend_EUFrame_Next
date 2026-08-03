<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from '#imports'
import type { VideoEpisodeDTO } from '../../../features/content/model/video-detail'

defineProps<{
  episodes: VideoEpisodeDTO[]
}>()

const emit = defineEmits<{
  (e: 'episode-select', episode: VideoEpisodeDTO): void
}>()

const { t } = useI18n()

type ViewMode = 'list' | 'grid'
const viewMode = ref<ViewMode>('list')

function toggleViewMode() {
  viewMode.value = viewMode.value === 'list' ? 'grid' : 'list'
}
</script>

<template>
  <section data-testid="video-episode-list" class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 shadow-md dark:border-slate-800 dark:bg-slate-900">
    <div class="mb-4 flex items-center justify-between">
      <h2 class="text-base font-bold text-slate-900 dark:text-slate-100">{{ t('video.detail.episodes.title') }} <span class="text-slate-400">({{ episodes.length }})</span></h2>
      <button
        data-testid="video-episode-view-toggle"
        type="button"
        :title="viewMode === 'list' ? t('video.detail.episodes.toGrid') : t('video.detail.episodes.toList')"
        class="grid size-7 place-items-center rounded text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-300"
        @click="toggleViewMode"
      >
        <UIcon :name="viewMode === 'list' ? 'i-lucide-layout-grid' : 'i-lucide-list'" class="size-4" />
      </button>
    </div>

    <!-- 列表模式 -->
    <div v-if="viewMode === 'list'" class="space-y-2">
      <button
        v-for="(episode, index) in episodes"
        :key="episode.id"
        data-testid="video-episode-item"
        type="button"
        class="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-sm transition"
        :class="episode.active ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-300' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'"
        @click="emit('episode-select', episode)"
      >
        <!-- 正在播放：用动态音频波形替代序号 -->
        <span v-if="episode.active" class="flex w-4 items-center justify-center">
          <svg class="h-3.5 w-3.5" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <rect x="1" y="6" width="2" height="10" rx="1" class="origin-bottom animate-[vepl-barBounce_0.8s_ease-in-out_infinite]" />
            <rect x="5" y="2" width="2" height="14" rx="1" class="origin-bottom animate-[vepl-barBounce_0.8s_ease-in-out_0.2s_infinite]" />
            <rect x="9" y="4" width="2" height="12" rx="1" class="origin-bottom animate-[vepl-barBounce_0.8s_ease-in-out_0.4s_infinite]" />
            <rect x="13" y="7" width="2" height="9" rx="1" class="origin-bottom animate-[vepl-barBounce_0.8s_ease-in-out_0.6s_infinite]" />
          </svg>
        </span>
        <span v-else class="w-4 text-center text-xs">{{ index + 1 }}</span>
        <span class="min-w-0 flex-1 truncate font-medium">{{ episode.title }}</span>
        <span class="text-slate-400">{{ episode.duration }}</span>
      </button>
    </div>

    <!-- 网格模式 -->
    <div v-else class="grid grid-cols-5 gap-2">
      <button
        v-for="(episode, index) in episodes"
        :key="episode.id"
        data-testid="video-episode-grid-item"
        type="button"
        :title="episode.title"
        class="relative flex aspect-square flex-col items-center justify-center rounded-lg text-sm font-semibold transition"
        :class="episode.active
          ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-300'
          : 'bg-slate-50 text-slate-600 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'"
        @click="emit('episode-select', episode)"
      >
        <span>{{ index + 1 }}</span>
        <!-- 正在播放的集数显示小音频波形图标 -->
        <svg v-if="episode.active" class="mt-1 h-3 w-4" viewBox="0 0 16 12" fill="currentColor" aria-hidden="true">
          <rect x="0" y="4" width="2" height="8" rx="1" class="origin-bottom animate-[vepl-barBounce_0.8s_ease-in-out_infinite]" />
          <rect x="4" y="1" width="2" height="11" rx="1" class="origin-bottom animate-[vepl-barBounce_0.8s_ease-in-out_0.2s_infinite]" />
          <rect x="8" y="3" width="2" height="9" rx="1" class="origin-bottom animate-[vepl-barBounce_0.8s_ease-in-out_0.4s_infinite]" />
          <rect x="12" y="5" width="2" height="7" rx="1" class="origin-bottom animate-[vepl-barBounce_0.8s_ease-in-out_0.6s_infinite]" />
        </svg>
      </button>
    </div>
  </section>
</template>

<style>
/*
 * 注意：这里不能用 scoped。Vue scoped 会给 @keyframes 加 hash，但 Tailwind
 * 的任意值类 animate-[barBounce_...] 编译时引用的是原始名字，导致动画失效。
 * 改用全局 keyframes 就能正常生效；同时给名字加 vepl- 前缀避免冲突。
 */
@keyframes vepl-barBounce {
  0%, 100% { transform: scaleY(0.4); }
  50% { transform: scaleY(1); }
}
</style>
