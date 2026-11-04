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
  <section data-testid="video-episode-list" :data-view-mode="viewMode" class="rounded-[var(--md-sys-shape-extra-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-5">
    <div class="mb-3 flex items-center justify-between gap-3">
      <h2 class="min-w-0 text-base font-bold text-[var(--md-sys-color-on-surface)]">{{ t('video.detail.episodes.title') }} <span class="text-[var(--md-sys-color-on-surface-variant)]">({{ episodes.length }})</span></h2>
      <button
        data-testid="video-episode-view-toggle"
        type="button"
        :title="viewMode === 'list' ? t('video.detail.episodes.toGrid') : t('video.detail.episodes.toList')"
        :aria-label="viewMode === 'list' ? t('video.detail.episodes.toGrid') : t('video.detail.episodes.toList')"
        :aria-pressed="viewMode === 'grid'"
        class="episode-view-toggle grid size-11 shrink-0 place-items-center rounded-full transition"
        @click="toggleViewMode"
      >
        <UIcon :name="viewMode === 'list' ? 'i-lucide-layout-grid' : 'i-lucide-list'" class="size-5" />
      </button>
    </div>

    <!-- 列表模式 -->
    <div v-if="viewMode === 'list'" class="space-y-2">
      <button
        v-for="(episode, index) in episodes"
        :key="episode.id"
        data-testid="video-episode-item"
        type="button"
        :aria-current="episode.active ? 'true' : undefined"
        class="episode-button flex min-h-11 w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-sm transition"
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
        <span v-if="episode.duration" class="text-slate-400">{{ episode.duration }}</span>
      </button>
    </div>

    <!-- 网格模式 -->
    <div v-else class="episode-grid grid gap-2">
      <button
        v-for="(episode, index) in episodes"
        :key="episode.id"
        data-testid="video-episode-grid-item"
        type="button"
        :title="episode.title"
        :aria-label="`${index + 1}. ${episode.title}`"
        :aria-current="episode.active ? 'true' : undefined"
        class="episode-button relative flex aspect-square flex-col items-center justify-center rounded-lg text-sm font-semibold transition"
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

<style scoped>
.episode-grid { grid-template-columns: repeat(auto-fill, minmax(3rem, 1fr)); }
.episode-button, .episode-view-toggle { color: var(--md-sys-color-on-surface-variant); }
.episode-button:hover, .episode-view-toggle:hover { background: var(--md-sys-color-surface-container-high); }
.episode-button[aria-current="true"], .episode-view-toggle[aria-pressed="true"] {
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
}
.episode-button:focus-visible, .episode-view-toggle:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
</style>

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
