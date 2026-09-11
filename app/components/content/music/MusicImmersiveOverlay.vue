<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useMusicPlayer } from '../../../composables/music/useMusicPlayer'
import { useMusicPalette } from '../../../composables/ui/useMusicPalette'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import MusicLyricsPanel from '../detail/MusicLyricsPanel.vue'
import MusicRecordDisc from '../detail/MusicRecordDisc.vue'

/**
 * 全屏沉浸播放层：挂在 app.vue 根级（跨布局存活），Esc / 关闭按钮退出。
 * 包含超大比例网易云黑胶、Android 13/14 丝滑正弦波浪进度条与 Material You 核心控制台。
 */
const { t } = useI18n()
const runtime = useMusicPlayer()
const player = runtime.player
const meta = runtime.meta

const closeRef = ref<HTMLButtonElement | null>(null)
const isSeeking = ref(false)
const open = computed(() => runtime.immersiveOpen.value && Boolean(meta.value))
const cover = computed(() => safeImageUrl(meta.value?.coverUrl ?? ''))
const displayedTitle = computed(() => player.activeTrack.value?.title || meta.value?.title || '')
const subtitle = computed(() => [meta.value?.artist, meta.value?.album].filter(Boolean).join(' · '))
const trackPosition = computed(() => runtime.queue.value.length > 1 ? `${player.activeIndex.value + 1} / ${runtime.queue.value.length}` : '')
const repeatLabel = computed(() => t(`music.player.repeatModes.${player.repeat.value}`))

const progressPercent = computed(() => {
  const duration = player.duration.value
  return duration > 0 ? Math.min(100, Math.max(0, player.currentTime.value / duration * 100)) : 0
})

const seekStyle = computed(() => ({
  '--range-progress': `${progressPercent.value}%`
}))

const volumeStyle = computed(() => ({
  '--range-progress': `${player.muted.value ? 0 : Math.min(100, Math.max(0, player.volume.value * 100))}%`
}))

const { style: paletteStyle } = useMusicPalette({
  seed: () => player.activeTrack.value?.id || meta.value?.articleId || 'music-immersive',
  coverUrl: () => safeImageUrl(meta.value?.coverUrl ?? ''),
  dominantColor: () => meta.value?.dominantColor ?? null
})

function clock(value: number) {
  if (!Number.isFinite(value)) return '0:00'
  return `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`
}

function onSeekInput(event: Event) {
  isSeeking.value = true
  const value = Number((event.target as HTMLInputElement).value)
  player.seek(value)
}

function onSeekChange() {
  isSeeking.value = false
}

function close() {
  runtime.immersiveOpen.value = false
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && runtime.immersiveOpen.value) {
    event.preventDefault()
    close()
  }
}

onMounted(() => { document.addEventListener('keydown', handleKeydown) })
onBeforeUnmount(() => { document.removeEventListener('keydown', handleKeydown) })

watch(open, value => {
  if (value) void nextTick(() => closeRef.value?.focus())
})
</script>

<template>
  <Transition name="music-immersive">
    <section
      v-if="open"
      data-testid="music-immersive-overlay"
      class="music-immersive-shell fixed inset-0 z-[80] isolate flex flex-col overflow-hidden text-white"
      :style="paletteStyle"
      role="dialog"
      aria-modal="true"
      :aria-label="displayedTitle"
    >
      <!-- 背景层：动态渐变 + 柔光 -->
      <div class="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_20%_15%,var(--music-accent-soft),transparent_42%),radial-gradient(circle_at_80%_80%,var(--music-accent-soft),transparent_48%),linear-gradient(135deg,var(--music-bg-start)_0%,var(--music-bg-middle)_50%,var(--music-bg-end)_100%)]" />
      <div class="absolute inset-0 -z-10 bg-black/35 backdrop-blur-lg" aria-hidden="true" />

      <!-- 顶栏：正在播放标题 + 关闭按钮 -->
      <div class="flex items-center justify-between px-4 pt-4 sm:px-8">
        <p class="text-xs font-bold tracking-widest text-white/70">
          {{ t('musicPlayer.nowPlaying') || '正在播放' }}
        </p>
        <button
          ref="closeRef"
          type="button"
          data-testid="music-immersive-close"
          class="immersive-icon-button"
          :aria-label="t('musicPlayer.close') || '收起播放器'"
          @click="close"
        >
          <UIcon name="i-lucide-chevron-down" class="size-6" />
        </button>
      </div>

      <!-- 中间主舞台（左侧超大网易云黑胶唱片，右侧歌词/纯音乐） -->
      <div class="immersive-content grid min-h-0 flex-1 gap-6 overflow-y-auto px-4 py-4 sm:px-8 lg:grid-cols-[minmax(20rem,34rem)_minmax(0,1fr)] lg:items-center lg:overflow-hidden lg:gap-16 lg:px-16 lg:py-6">
        <div class="flex min-w-0 flex-col items-center gap-6 lg:items-center">
          <MusicRecordDisc
            :cover="cover"
            :title="displayedTitle"
            :playing="player.playing.value"
            testid="immersive-record"
            size="large"
          />
          <div class="w-full min-w-0 text-center">
            <p v-if="trackPosition" class="text-xs font-semibold tracking-wider tabular-nums opacity-65">{{ trackPosition }}</p>
            <h2 class="line-clamp-2 text-2xl font-extrabold leading-snug tracking-wide sm:text-3xl" :class="trackPosition ? 'mt-2' : ''">{{ displayedTitle }}</h2>
            <p v-if="subtitle" class="mt-2 truncate text-sm font-medium tracking-normal opacity-75">{{ subtitle }}</p>
            <p v-if="player.error.value" role="alert" class="mt-3 text-sm font-medium text-red-200">{{ t('music.player.error') }}</p>
          </div>
        </div>

        <div class="immersive-lyrics min-h-0 flex-1 h-full max-h-[65vh]">
          <MusicLyricsPanel
            variant="immersive"
            :track-id="player.activeId.value"
            :source="runtime.activeLyrics.value"
            :current-time="player.currentTime.value"
            @seek="player.seek"
          />
        </div>
      </div>

      <!-- 底部控制栏（Android 13/14 波浪进度条 + Material You 核心按键群） -->
      <div class="border-t border-white/10 bg-black/40 backdrop-blur-xl">
        <!-- Android 13/14 丝滑波浪进度条与两端时间 -->
        <div class="px-4 pt-3 sm:px-8 lg:px-16">
          <div class="relative flex h-6 w-full items-center">
            <!-- 未播放区域：从当前进度到 100% 的单一直线轨道 (纯净连接，不与波浪重叠) -->
            <div
              class="pointer-events-none absolute inset-y-0 right-0 flex items-center"
              :class="isSeeking ? 'transition-none' : 'transition-[left] duration-300 ease-linear'"
              :style="{ left: `${progressPercent}%` }"
              aria-hidden="true"
            >
              <div class="h-0.75 w-full rounded-full bg-white/20" />
            </div>

            <!-- 前景波浪轨 (已播放区域：Android 13/14 丝滑线性过渡正弦波) -->
            <div
              class="pointer-events-none absolute inset-y-0 left-0 overflow-hidden"
              :class="isSeeking ? 'transition-none' : 'transition-[width] duration-300 ease-linear'"
              :style="{ width: `${progressPercent}%` }"
              aria-hidden="true"
            >
              <div
                class="wavy-track h-full w-[2400px]"
                :class="player.playing.value ? 'is-playing' : 'is-paused'"
              >
                <svg width="2400" height="24" viewBox="0 0 2400 24" fill="none" xmlns="http://www.w3.org/2000/svg" class="h-full">
                  <path
                    d="M 0 12 Q 7 9.5 14 12 T 28 12 T 42 12 T 56 12 T 70 12 T 84 12 T 98 12 T 112 12 T 126 12 T 140 12 T 154 12 T 168 12 T 182 12 T 196 12 T 210 12 T 224 12 T 238 12 T 252 12 T 266 12 T 280 12 T 294 12 T 308 12 T 322 12 T 336 12 T 350 12 T 364 12 T 378 12 T 392 12 T 406 12 T 420 12 T 434 12 T 448 12 T 462 12 T 476 12 T 490 12 T 504 12 T 518 12 T 532 12 T 546 12 T 560 12 T 574 12 T 588 12 T 602 12 T 616 12 T 630 12 T 644 12 T 658 12 T 672 12 T 686 12 T 700 12 T 714 12 T 728 12 T 742 12 T 756 12 T 770 12 T 784 12 T 798 12 T 812 12 T 826 12 T 840 12 T 854 12 T 868 12 T 882 12 T 896 12 T 910 12 T 924 12 T 938 12 T 952 12 T 966 12 T 980 12 T 994 12 T 1008 12 T 1022 12 T 1036 12 T 1050 12 T 1064 12 T 1078 12 T 1092 12 T 1106 12 T 1120 12 T 1134 12 T 1148 12 T 1162 12 T 1176 12 T 1190 12 T 1204 12 T 1218 12 T 1232 12 T 1246 12 T 1260 12 T 1274 12 T 1288 12 T 1302 12 T 1316 12 T 1330 12 T 1344 12 T 1358 12 T 1372 12 T 1386 12 T 1400 12 T 1414 12 T 1428 12 T 1442 12 T 1456 12 T 1470 12 T 1484 12 T 1498 12 T 1512 12 T 1526 12 T 1540 12 T 1554 12 T 1568 12 T 1582 12 T 1596 12 T 1610 12 T 1624 12 T 1638 12 T 1652 12 T 1666 12 T 1680 12 T 1694 12 T 1708 12 T 1722 12 T 1736 12 T 1750 12 T 1764 12 T 1778 12 T 1792 12 T 1806 12 T 1820 12 T 1834 12 T 1848 12 T 1862 12 T 1876 12 T 1890 12 T 1904 12 T 1918 12 T 1932 12 T 1946 12 T 1960 12 T 1974 12 T 1988 12 T 2002 12 T 2016 12 T 2030 12 T 2044 12 T 2058 12 T 2072 12 T 2086 12 T 2100 12 T 2114 12 T 2128 12 T 2142 12 T 2156 12 T 2170 12 T 2184 12 T 2198 12 T 2212 12 T 2226 12 T 2240 12 T 2254 12 T 2268 12 T 2282 12 T 2296 12 T 2310 12 T 2324 12 T 2338 12 T 2352 12 T 2366 12 T 2380 12 T 2394 12 L 2400 12"
                    stroke="var(--music-accent, #FFFFFF)"
                    stroke-width="2.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </div>
            </div>

            <!-- 原生滑动输入捕获层 -->
            <label class="sr-only" for="immersive-seek">{{ t('music.player.seek') }}</label>
            <input
              id="immersive-seek"
              data-testid="immersive-seek"
              type="range"
              min="0"
              :max="player.duration.value || 0"
              :value="player.currentTime.value"
              :disabled="!player.duration.value"
              class="music-range relative z-30 w-full"
              :style="seekStyle"
              :aria-valuetext="`${clock(player.currentTime.value)} / ${clock(player.duration.value)}`"
              @input="onSeekInput"
              @change="onSeekChange"
            >
          </div>

          <!-- 进度时间标签 -->
          <div class="flex items-center justify-between -mt-0.5 text-xs font-semibold tabular-nums tracking-wide select-none" style="color:var(--music-muted)">
            <span>{{ clock(player.currentTime.value) }}</span>
            <span>{{ clock(player.duration.value) }}</span>
          </div>
        </div>

        <!-- 核心控制按钮群 -->
        <div class="flex items-center justify-between gap-4 px-4 pb-5 pt-1 sm:px-8 lg:px-16">
          <!-- 左侧：循环模式切换 -->
          <div class="flex min-w-0 items-center justify-start">
            <button
              type="button"
              class="immersive-control-button"
              :class="player.repeat.value !== 'off' ? 'is-active' : ''"
              :aria-label="`${t('music.player.repeat')}: ${repeatLabel}`"
              :aria-pressed="player.repeat.value !== 'off'"
              :title="repeatLabel"
              @click="player.cycleRepeat"
            >
              <UIcon :name="player.repeat.value === 'one' ? 'i-lucide-repeat-1' : 'i-lucide-repeat'" class="size-5" />
            </button>
          </div>

          <!-- 中间：核心播放操作（上一首、主播放FAB、下一首） -->
          <div class="flex items-center justify-center gap-3 sm:gap-6">
            <button
              type="button"
              class="immersive-control-button"
              :disabled="runtime.queue.value.length < 2"
              :aria-label="t('music.player.previous')"
              :title="t('music.player.previous')"
              @click="player.previous"
            >
              <UIcon name="i-lucide-skip-back" class="size-6" />
            </button>

            <!-- Android 13/14 焦点大播放/暂停键 (Material FAB) -->
            <button
              data-testid="immersive-play-toggle"
              type="button"
              class="immersive-play-button-fab size-14 sm:size-16 rounded-full grid place-items-center bg-white text-slate-950 shadow-2xl transition-all duration-200 hover:scale-108 active:scale-92 hover:shadow-[0_0_24px_rgba(255,255,255,0.45)]"
              :disabled="player.loading.value"
              :aria-label="player.playing.value ? t('music.player.pause') : t('music.player.play')"
              :title="player.playing.value ? t('music.player.pause') : t('music.player.play')"
              @click="player.toggle"
            >
              <UIcon :name="player.loading.value ? 'i-lucide-loader-circle' : player.playing.value ? 'i-lucide-pause' : 'i-lucide-play'" :class="player.loading.value ? 'animate-spin motion-reduce:animate-none' : ''" class="size-8" />
            </button>

            <button
              type="button"
              class="immersive-control-button"
              :disabled="runtime.queue.value.length < 2"
              :aria-label="t('music.player.next')"
              :title="t('music.player.next')"
              @click="player.next"
            >
              <UIcon name="i-lucide-skip-forward" class="size-6" />
            </button>
          </div>

          <!-- 右侧：音量控制 -->
          <div class="flex min-w-0 items-center justify-end gap-2">
            <button
              type="button"
              class="immersive-control-button"
              :class="player.muted.value ? 'is-active' : ''"
              :aria-label="player.muted.value ? t('music.player.unmute') : t('music.player.mute')"
              :aria-pressed="player.muted.value"
              :title="player.muted.value ? t('music.player.unmute') : t('music.player.mute')"
              @click="player.toggleMute"
            >
              <UIcon :name="player.muted.value ? 'i-lucide-volume-x' : 'i-lucide-volume-2'" class="size-5" />
            </button>
            <label class="sr-only" for="immersive-volume">{{ t('music.player.volume') }}</label>
            <input
              id="immersive-volume"
              data-testid="immersive-volume"
              type="range"
              min="0"
              max="1"
              step="0.05"
              :value="player.volume.value"
              class="music-range music-volume-range hidden w-20 sm:block lg:w-28"
              :style="volumeStyle"
              @input="player.setVolume(Number(($event.target as HTMLInputElement).value))"
            >
          </div>
        </div>
      </div>
    </section>
  </Transition>
</template>

<style scoped>
.immersive-icon-button {
  display: inline-grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 9999px;
  background: rgba(255, 255, 255, 0.12);
  color: white;
  transition: background-color 0.18s, transform 0.18s;
}
.immersive-icon-button:hover {
  background: rgba(255, 255, 255, 0.22);
  transform: scale(1.06);
}
.immersive-icon-button:active {
  transform: scale(0.94);
}

.immersive-control-button {
  display: inline-grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 9999px;
  color: white;
  transition: background-color 0.16s, transform 0.16s, color 0.16s;
}
.immersive-control-button:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.15);
  transform: scale(1.06);
}
.immersive-control-button:active:not(:disabled) {
  transform: scale(0.92);
}
.immersive-control-button.is-active {
  background: rgba(255, 255, 255, 0.2);
  color: var(--music-accent, #38BDF8);
}
.immersive-control-button:disabled {
  cursor: not-allowed;
  opacity: 0.3;
}

/* Android 13/14 丝滑有机正弦波 */
.wavy-track {
  transform-origin: center center;
}
.wavy-track.is-playing {
  animation: wavy-flow 2.2s linear infinite;
}
.wavy-track.is-paused {
  animation-play-state: paused;
}
@keyframes wavy-flow {
  from { transform: translateX(0); }
  to { transform: translateX(-28px); }
}

.music-range {
  --range-progress: 0%;
  height: 1.5rem;
  cursor: pointer;
  appearance: none;
  background: transparent;
}
.music-range:focus { outline: none; }
.music-range:focus-visible {
  border-radius: 0.25rem;
  outline: 2px solid var(--music-focus-ring);
  outline-offset: 2px;
}
.music-range:disabled { cursor: not-allowed; opacity: 0.45; }
.music-range::-webkit-slider-runnable-track { height: 1.5rem; background: transparent; }
.music-range::-webkit-slider-thumb {
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 9999px;
  background: transparent;
  border: 0;
  appearance: none;
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.16s, transform 0.16s;
}
.music-range::-moz-range-track { height: 1.5rem; background: transparent; }
.music-range::-moz-range-thumb {
  width: 1.5rem;
  height: 1.5rem;
  border: 0;
  border-radius: 9999px;
  background: transparent;
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.16s, transform 0.16s;
}

.music-volume-range::-webkit-slider-runnable-track {
  height: 0.25rem;
  border-radius: 0.125rem;
  background: linear-gradient(to right, var(--music-accent, #38BDF8) 0, var(--music-accent, #38BDF8) var(--range-progress), rgba(255,255,255,0.2) var(--range-progress), rgba(255,255,255,0.2) 100%);
}
.music-volume-range::-webkit-slider-thumb {
  width: 0.625rem;
  height: 0.625rem;
  margin-top: -0.1875rem;
  box-shadow: none;
}
.music-volume-range::-moz-range-track {
  height: 0.25rem;
  border-radius: 0.125rem;
  background: rgba(255, 255, 255, 0.2);
}
.music-volume-range::-moz-range-progress {
  height: 0.25rem;
  border-radius: 0.125rem;
  background: var(--music-accent, #38BDF8);
}
.music-volume-range::-moz-range-thumb {
  width: 0.625rem;
  height: 0.625rem;
  box-shadow: none;
}

.music-immersive-enter-active,
.music-immersive-leave-active {
  transition: opacity 0.3s cubic-bezier(0.4, 0, 0.2, 1), transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}
.music-immersive-enter-from,
.music-immersive-leave-to {
  opacity: 0;
  transform: translateY(1.5rem) scale(0.98);
}

@media (prefers-reduced-motion: reduce) {
  .music-immersive-enter-active,
  .music-immersive-leave-active,
  .immersive-icon-button,
  .immersive-control-button,
  .wavy-track {
    transition: none;
    animation: none;
  }
}
</style>
