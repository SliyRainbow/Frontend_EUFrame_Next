<script setup lang="ts">
/**
 * 视频详情页多集选集面板组件：支持列表与网格双视图切换、自动连播开关，并以纯 CSS 合成层动态音频波形标识当前选中分集。
 */
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import type { VideoEpisodeDTO } from '../../../features/content/model/videoDetail'
import { useVideoAutoplayPreference } from '../../../composables/content/useVideoAutoplayPreference'
import MediaPlayingWave from '../../media/MediaPlayingWave.vue'

const props = withDefaults(defineProps<{
  episodes: VideoEpisodeDTO[]
  autoplayNext?: boolean | null
}>(), {
  autoplayNext: null
})

const emit = defineEmits<{
  (e: 'episode-select', episode: VideoEpisodeDTO): void
  (e: 'update:autoplay-next', enabled: boolean): void
}>()

const { t } = useI18n()
const { autoplayNext: persistedAutoplayNext, setAutoplayNext } = useVideoAutoplayPreference()

const isAutoplayEnabled = computed(() =>
  typeof props.autoplayNext === 'boolean' ? props.autoplayNext : persistedAutoplayNext.value
)

function toggleAutoplay() {
  const next = !isAutoplayEnabled.value
  setAutoplayNext(next)
  emit('update:autoplay-next', next)
}

type ViewMode = 'list' | 'grid'
const viewMode = ref<ViewMode>('list')

function toggleViewMode() {
  viewMode.value = viewMode.value === 'list' ? 'grid' : 'list'
}
</script>

<template>
  <section data-testid="video-episode-list" :data-view-mode="viewMode" class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5">
    <div class="mb-3 flex items-center justify-between gap-2">
      <h2 class="min-w-0 text-base font-bold text-[var(--md-sys-color-on-surface)]">
        {{ t('video.detail.episodes.title') }} <span class="text-[var(--md-sys-color-on-surface-variant)]">({{ episodes.length }})</span>
      </h2>
      <div class="flex shrink-0 items-center gap-1.5">
        <button
          data-testid="video-episode-autoplay-toggle"
          type="button"
          role="switch"
          :aria-checked="isAutoplayEnabled"
          :title="t('video.detail.episodes.autoplayNext')"
          class="episode-autoplay-toggle inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition"
          @click="toggleAutoplay"
        >
          <span>{{ t('video.detail.episodes.autoplayNext') }}</span>
          <span
            class="episode-autoplay-track relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition"
            aria-hidden="true"
          >
            <span
              class="episode-autoplay-thumb inline-block size-3 rounded-full transition-transform"
              :class="isAutoplayEnabled ? 'translate-x-3.5' : 'translate-x-0.5'"
            />
          </span>
        </button>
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
        <!-- 当前选中分集：以合成层四柱音频波形替代静态序号 -->
        <span v-if="episode.active" class="flex w-4 items-center justify-center">
          <MediaPlayingWave test-id="video-episode-playing-wave" />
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
        <MediaPlayingWave v-if="episode.active" size="compact" test-id="video-episode-playing-wave" class="mt-1" />
      </button>
    </div>
  </section>
</template>

<style scoped>
.episode-grid { grid-template-columns: repeat(auto-fill, minmax(3rem, 1fr)); }
.episode-button, .episode-view-toggle, .episode-autoplay-toggle { color: var(--md-sys-color-on-surface-variant); }
.episode-button:hover, .episode-view-toggle:hover, .episode-autoplay-toggle:hover { background: var(--md-sys-color-surface-container-high); }
.episode-button[aria-current="true"], .episode-view-toggle[aria-pressed="true"] {
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
}
.episode-autoplay-track { background: var(--md-sys-color-surface-container-highest); }
.episode-autoplay-thumb { background: var(--md-sys-color-on-surface-variant); }
.episode-autoplay-toggle[aria-checked="true"] { color: var(--md-sys-color-on-surface); }
.episode-autoplay-toggle[aria-checked="true"] .episode-autoplay-track { background: var(--md-sys-color-primary); }
.episode-autoplay-toggle[aria-checked="true"] .episode-autoplay-thumb { background: var(--md-sys-color-on-primary); }
.episode-button:focus-visible, .episode-view-toggle:focus-visible, .episode-autoplay-toggle:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
</style>
