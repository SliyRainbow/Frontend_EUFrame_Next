<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import { useMusicPalette } from '../../../composables/ui/useMusicPalette'
import type { AudioPlayerController } from '../../../composables/content/useAudioPlayer'
import type { MusicMediaSource } from '../../../features/content/model/music-detail'
import type { MusicLyricsSource } from '../../../types/music'
import MusicLyricsPanel from './MusicLyricsPanel.vue'
import MusicRecordDisc from './MusicRecordDisc.vue'
import PlayableItemList from './PlayableItemList.vue'

const props = defineProps<{
  articleId: string
  title: string
  artist: string
  album: string
  coverUrl: string
  dominantColor?: string
  tracks: MusicMediaSource[]
  lyricsSource?: MusicLyricsSource | null
  player: AudioPlayerController
}>()

const { t } = useI18n()
const coverFailed = ref(false)
const queueOpen = ref(false)
const mobileView = ref<'record' | 'lyrics'>('record')
const isSeeking = ref(false)

function parseDurationSeconds(value?: string | number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (!value) return 0
  const str = String(value).trim()
  if (/^\d+(\.\d+)?$/.test(str)) return Number(str)
  const parts = str.split(':').map(Number)
  if (parts.length === 2 && typeof parts[0] === 'number' && typeof parts[1] === 'number') {
    return parts[0] * 60 + parts[1]
  }
  if (parts.length === 3 && typeof parts[0] === 'number' && typeof parts[1] === 'number' && typeof parts[2] === 'number') {
    return parts[0] * 3600 + parts[1] * 60 + parts[2]
  }
  return 0
}

const isCurrentArticlePlaying = computed(() => {
  return props.tracks.some(track => track.id === props.player.activeId.value)
})

const currentTrack = computed(() => {
  if (isCurrentArticlePlaying.value) {
    return props.player.activeTrack.value || props.tracks[0] || null
  }
  return props.tracks[0] || null
})

const effectiveCurrentTime = computed(() => {
  if (!isCurrentArticlePlaying.value) return 0
  return props.player.currentTime.value || 0
})

const effectiveDuration = computed(() => {
  if (isCurrentArticlePlaying.value && props.player.duration.value > 0) {
    return props.player.duration.value
  }
  return parseDurationSeconds(currentTrack.value?.duration)
})

const isPlayingThisArticle = computed(() => {
  return isCurrentArticlePlaying.value && props.player.playing.value
})

const cover = computed(() => coverFailed.value ? '' : safeImageUrl(props.coverUrl))
const displayedTitle = computed(() => (isCurrentArticlePlaying.value && props.player.activeTrack.value?.title) || currentTrack.value?.title || props.title)
const trackPosition = computed(() => props.tracks.length > 1 ? `${(isCurrentArticlePlaying.value ? props.player.activeIndex.value : 0) + 1} / ${props.tracks.length}` : '')
const repeatLabel = computed(() => t(`music.player.repeatModes.${props.player.repeat.value}`))
const queueLabel = computed(() => queueOpen.value ? t('music.player.collapseQueue') : t('music.player.expandQueue'))
const hasLyricsSource = computed(() => Boolean(props.lyricsSource))
const mainViewLabel = computed(() => !hasLyricsSource.value ? undefined : mobileView.value === 'record' ? t('music.player.switchToLyrics') : t('music.player.switchToRecord'))

const progressPercent = computed(() => {
  const duration = effectiveDuration.value
  return duration > 0 ? Math.min(100, Math.max(0, effectiveCurrentTime.value / duration * 100)) : 0
})

const seekStyle = computed(() => ({
  '--range-progress': `${progressPercent.value}%`
}))

const volumeStyle = computed(() => ({
  '--range-progress': `${props.player.muted.value ? 0 : Math.min(100, Math.max(0, props.player.volume.value * 100))}%`
}))

const { style: paletteStyle } = useMusicPalette({
  seed: () => props.player.activeTrack.value?.id || props.articleId,
  coverUrl: () => safeImageUrl(props.coverUrl),
  dominantColor: () => props.dominantColor
})

watch(() => props.coverUrl, () => { coverFailed.value = false })
watch(() => props.tracks.length, length => { if (length < 2) queueOpen.value = false })
watch(() => props.player.activeId.value, () => { mobileView.value = 'record' })

function clock(value: number) {
  if (!Number.isFinite(value)) return '0:00'
  return `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`
}

function onSeekInput(event: Event) {
  isSeeking.value = true
  const value = Number((event.target as HTMLInputElement).value)
  props.player.seek(value)
}

function onSeekChange() {
  isSeeking.value = false
}

function isDesktopLayout(event?: Event) {
  const target = event?.currentTarget
  return target instanceof HTMLElement && target.clientWidth >= 768
}

function toggleMobileView(event?: Event) {
  if (!hasLyricsSource.value || isDesktopLayout(event)) return
  const target = event?.target
  if (target instanceof Element && target !== event?.currentTarget && target.closest('button, a, input, select, textarea')) return
  mobileView.value = mobileView.value === 'record' ? 'lyrics' : 'record'
}

function selectTrack(item: { id: string }) {
  props.player.selectTrack(item.id)
}
</script>

<template>
  <section
    data-testid="music-player"
    class="music-player-shell relative isolate overflow-hidden rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-slate-950 text-white shadow-xs transition-all duration-300 dark:border-slate-800"
    :style="paletteStyle"
  >
    <!-- 背景层：网易云风格通透渐变 + 双层柔光氛围光晕 -->
    <div class="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(135deg,var(--music-bg-start)_0%,var(--music-bg-middle)_50%,var(--music-bg-end)_100%)] opacity-95" />
    <div class="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_25%_25%,var(--music-accent-soft),transparent_50%),radial-gradient(circle_at_75%_75%,var(--music-accent-soft),transparent_55%)] mix-blend-screen" />
    <div class="pointer-events-none absolute inset-0 -z-10 bg-black/30 backdrop-blur-md" />

    <!-- 移动端视区指示切换胶囊 (唱片 / 歌词) -->
    <div v-if="hasLyricsSource" class="flex justify-center pt-3 sm:pt-4 md:hidden" aria-hidden="true">
      <div class="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/40 px-3.5 py-1 text-[11px] font-semibold text-white/90 shadow-sm backdrop-blur-md">
        <span :class="mobileView === 'record' ? 'text-white font-bold' : 'text-white/40'">{{ t('music.player.switchToRecord') || '唱片' }}</span>
        <span class="text-white/30">/</span>
        <span :class="mobileView === 'lyrics' ? 'text-white font-bold' : 'text-white/40'">{{ t('music.player.switchToLyrics') || '歌词' }}</span>
      </div>
    </div>

    <div
      data-testid="music-player-main"
      class="music-player-main grid px-4 py-5 sm:px-6 sm:py-6"
      :class="[`is-${mobileView}`, hasLyricsSource ? 'has-lyrics' : 'has-no-lyrics']"
      role="region"
      :tabindex="hasLyricsSource ? 0 : undefined"
      :aria-label="mainViewLabel"
      @click="toggleMobileView($event)"
      @keydown.enter.prevent="toggleMobileView($event)"
      @keydown.space.prevent="toggleMobileView($event)"
    >
      <!-- 左栏：黑胶唱片与歌曲信息 -->
      <div class="music-primary-view grid min-h-56 content-center gap-4">
        <div data-testid="music-record-view" class="music-record-view min-w-0 self-center">
          <MusicRecordDisc :cover="cover" :title="title" :playing="isPlayingThisArticle" />
        </div>

        <div data-testid="music-track-info" class="music-track-info min-w-0 text-center" style="color:var(--music-foreground)">
          <p v-if="trackPosition" data-testid="music-track-position" class="text-xs font-semibold tabular-nums tracking-wider" style="color:var(--music-muted)">{{ trackPosition }}</p>
          <h2 data-testid="music-current-title" class="line-clamp-2 text-lg font-extrabold leading-snug tracking-wide sm:text-2xl" :class="trackPosition ? 'mt-2' : ''">{{ displayedTitle }}</h2>
          <p v-if="artist || album" class="mt-2 truncate text-sm font-medium tracking-normal" style="color:var(--music-muted)">{{ [artist, album].filter(Boolean).join(' · ') }}</p>
          <p v-if="player.error.value" data-testid="music-player-error" role="alert" class="mt-3 text-sm font-medium text-red-200">{{ t('music.player.error') }}</p>
        </div>
      </div>

      <!-- 右栏：歌词 / 纯音乐展示 -->
      <div data-testid="music-lyrics-view" class="music-lyrics-view min-h-0">
        <MusicLyricsPanel
          variant="immersive"
          :track-id="player.activeId.value"
          :source="lyricsSource ?? null"
          :current-time="effectiveCurrentTime"
          @seek="player.seek"
        />
      </div>
    </div>

    <!-- 底部控制栏（Android 13/14 Material You 现代移动媒体播放器风格） -->
    <div class="border-t border-white/10 bg-black/35 backdrop-blur-md">
      <!-- Android 13/14 丝滑波浪进度条与两端时间 -->
      <div class="px-4 pt-3.5 sm:px-6">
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
              :class="isPlayingThisArticle ? 'is-playing' : 'is-paused'"
            >
              <!-- 宽幅自然波长正弦波 (波长 28px，柔和起伏) -->
              <svg width="2400" height="24" viewBox="0 0 2400 24" fill="none" xmlns="http://www.w3.org/2000/svg" class="h-full">
                <path
                  d="M 0 12 Q 7 9.5 14 12 T 28 12 T 42 12 T 56 12 T 70 12 T 84 12 T 98 12 T 112 12 T 126 12 T 140 12 T 154 12 T 168 12 T 182 12 T 196 12 T 210 12 T 224 12 T 238 12 T 252 12 T 266 12 T 280 12 T 294 12 T 308 12 T 322 12 T 336 12 T 350 12 T 364 12 T 378 12 T 392 12 T 406 12 T 420 12 T 434 12 T 448 12 T 462 12 T 476 12 T 490 12 T 504 12 T 518 12 T 532 12 T 546 12 T 560 12 T 574 12 T 588 12 T 602 12 T 616 12 T 630 12 T 644 12 T 658 12 T 672 12 T 686 12 T 700 12 T 714 12 T 728 12 T 742 12 T 756 12 T 770 12 T 784 12 T 798 12 T 812 12 T 826 12 T 840 12 T 854 12 T 868 12 T 882 12 T 896 12 T 910 12 T 924 12 T 938 12 T 952 12 T 966 12 T 980 12 T 994 12 T 1008 12 T 1022 12 T 1036 12 T 1050 12 T 1064 12 T 1078 12 T 1092 12 T 1106 12 T 1120 12 T 1134 12 T 1148 12 T 1162 12 T 1176 12 T 1190 12 T 1204 12 T 1218 12 T 1232 12 T 1246 12 T 1260 12 T 1274 12 T 1288 12 T 1302 12 T 1316 12 T 1330 12 T 1344 12 T 1358 12 T 1372 12 T 1386 12 T 1400 12 T 1414 12 T 1428 12 T 1442 12 T 1456 12 T 1470 12 T 1484 12 T 1498 12 T 1512 12 T 1526 12 T 1540 12 T 1554 12 T 1568 12 T 1582 12 T 1596 12 T 1610 12 T 1624 12 T 1638 12 T 1652 12 T 1666 12 T 1680 12 T 1694 12 T 1708 12 T 1722 12 T 1736 12 T 1750 12 T 1764 12 T 1778 12 T 1792 12 T 1806 12 T 1820 12 T 1834 12 T 1848 12 T 1862 12 T 1876 12 T 1890 12 T 1896 12 T 1904 12 T 1918 12 T 1932 12 T 1946 12 T 1960 12 T 1974 12 T 1988 12 T 2002 12 T 2016 12 T 2030 12 T 2044 12 T 2058 12 T 2072 12 T 2086 12 T 2100 12 T 2114 12 T 2128 12 T 2142 12 T 2156 12 T 2170 12 T 2184 12 T 2198 12 T 2212 12 T 2226 12 T 2240 12 T 2254 12 T 2268 12 T 2282 12 T 2296 12 T 2310 12 T 2324 12 T 2338 12 T 2352 12 T 2366 12 T 2380 12 T 2394 12 L 2400 12"
                  stroke="var(--music-accent, #FFFFFF)"
                  stroke-width="2.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </div>
          </div>

          <!-- 原生滑动输入捕获层 (兼顾键盘与无障碍；原生thumb透明) -->
          <label class="sr-only" for="music-seek">{{ t('music.player.seek') }}</label>
          <input
            id="music-seek"
            data-testid="music-seek"
            type="range"
            min="0"
            :max="effectiveDuration || 0"
            :value="effectiveCurrentTime"
            :disabled="!effectiveDuration"
            class="music-range relative z-30 w-full"
            :style="seekStyle"
            :aria-valuetext="`${clock(effectiveCurrentTime)} / ${clock(effectiveDuration)}`"
            @input="onSeekInput"
            @change="onSeekChange"
          >
        </div>

        <!-- Android 风格进度条下方左右时间标签 -->
        <div class="flex items-center justify-between -mt-0.5 text-[11px] font-semibold tabular-nums tracking-wide sm:text-xs select-none" style="color:var(--music-muted)">
          <span>{{ clock(effectiveCurrentTime) }}</span>
          <span>{{ clock(effectiveDuration) }}</span>
        </div>
      </div>

      <!-- Android 13/14 Material You 核心操作控制组 -->
      <div class="flex items-center justify-between gap-2 px-4 pb-4 pt-1 sm:px-6">
        <!-- 左侧：播放队列胶囊 -->
        <div class="flex min-w-0 items-center justify-start">
          <button
            v-if="tracks.length > 1"
            type="button"
            data-testid="music-queue-toggle"
            class="music-queue-pill inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/90 backdrop-blur-md transition hover:bg-white/20 hover:scale-105 active:scale-95"
            :aria-label="queueLabel"
            :aria-expanded="queueOpen"
            aria-controls="music-player-queue"
            :title="queueLabel"
            @click="queueOpen = !queueOpen"
          >
            <UIcon name="i-lucide-list-music" class="size-4" />
            <span class="hidden sm:inline">{{ t('music.player.queue') }}</span>
            <span class="rounded-full bg-white/25 px-1.5 py-0.2 text-[10px] font-bold">{{ tracks.length }}</span>
            <UIcon name="i-lucide-chevron-down" class="size-3.5 transition-transform duration-200" :class="queueOpen ? 'rotate-180' : ''" />
          </button>
        </div>

        <!-- 中间：核心播放操作（循环、上一首、主播放按钮、下一首） -->
        <div class="flex items-center justify-center gap-2 sm:gap-4">
          <button
            type="button"
            class="music-control-button hidden sm:grid"
            :class="player.repeat.value !== 'off' ? 'is-active' : ''"
            :aria-label="`${t('music.player.repeat')}: ${repeatLabel}`"
            :aria-pressed="player.repeat.value !== 'off'"
            :title="repeatLabel"
            @click="player.cycleRepeat"
          >
            <UIcon :name="player.repeat.value === 'one' ? 'i-lucide-repeat-1' : 'i-lucide-repeat'" class="size-5" />
          </button>

          <button
            type="button"
            class="music-control-button"
            :disabled="tracks.length < 2"
            :aria-label="t('music.player.previous')"
            :title="t('music.player.previous')"
            @click="player.previous"
          >
            <UIcon name="i-lucide-skip-back" class="size-5.5" />
          </button>

          <!-- Android 13/14 焦点大播放/暂停键 (Material FAB) -->
          <button
            data-testid="music-play-toggle"
            type="button"
            class="music-play-button-fab size-13 sm:size-14 rounded-full grid place-items-center bg-white text-slate-950 shadow-md transition-all duration-200 hover:scale-108 active:scale-92"
            :disabled="player.loading.value"
            :aria-label="isPlayingThisArticle ? t('music.player.pause') : t('music.player.play')"
            :title="isPlayingThisArticle ? t('music.player.pause') : t('music.player.play')"
            @click="player.toggle"
          >
            <UIcon :name="player.loading.value ? 'i-lucide-loader-circle' : isPlayingThisArticle ? 'i-lucide-pause' : 'i-lucide-play'" :class="player.loading.value ? 'animate-spin motion-reduce:animate-none' : ''" class="size-7" />
          </button>

          <button
            type="button"
            class="music-control-button"
            :disabled="tracks.length < 2"
            :aria-label="t('music.player.next')"
            :title="t('music.player.next')"
            @click="player.next"
          >
            <UIcon name="i-lucide-skip-forward" class="size-5.5" />
          </button>
        </div>

        <!-- 右侧：音量调节组件 -->
        <div class="flex min-w-0 items-center justify-end gap-1.5 sm:gap-2">
          <button
            type="button"
            class="music-control-button"
            :class="player.muted.value ? 'is-active' : ''"
            :aria-label="player.muted.value ? t('music.player.unmute') : t('music.player.mute')"
            :aria-pressed="player.muted.value"
            :title="player.muted.value ? t('music.player.unmute') : t('music.player.mute')"
            @click="player.toggleMute"
          >
            <UIcon :name="player.muted.value ? 'i-lucide-volume-x' : 'i-lucide-volume-2'" class="size-5" />
          </button>
          <label class="sr-only" for="music-volume">{{ t('music.player.volume') }}</label>
          <input
            id="music-volume"
            data-testid="music-volume"
            type="range"
            min="0"
            max="1"
            step="0.05"
            :value="player.volume.value"
            class="music-range music-volume-range hidden w-18 sm:block lg:w-22"
            :style="volumeStyle"
            @input="player.setVolume(Number(($event.target as HTMLInputElement).value))"
          >
        </div>
      </div>
    </div>

    <!-- 播放队列折叠抽屉 -->
    <Transition name="music-queue">
      <PlayableItemList
        v-if="queueOpen && tracks.length > 1"
        id="music-player-queue"
        variant="player"
        :show-title="false"
        :items="tracks"
        :active-id="player.activeId.value"
        :title="t('music.player.queue')"
        @select="selectTrack"
      />
    </Transition>
  </section>
</template>

<style scoped>
.music-player-shell{container-type:inline-size}.music-player-main{cursor:pointer}.music-player-main:focus-visible{outline:2px solid var(--music-focus-ring);outline-offset:-2px}.music-player-main{grid-template-columns:minmax(0,1fr)}.music-primary-view,.music-lyrics-view{grid-area:1/1;transition:opacity .24s ease,transform .24s ease,visibility 0s linear 0s}.music-primary-view{transform:translateY(0) scale(1)}.music-lyrics-view{height:14rem;transform:translateY(.5rem) scale(.985)}.music-player-main.is-record .music-lyrics-view,.music-player-main.is-lyrics .music-primary-view{visibility:hidden;pointer-events:none;opacity:0;transition-delay:0s,0s,.24s}.music-player-main.is-lyrics .music-primary-view{transform:translateY(-.5rem) scale(.985)}.music-player-main.is-lyrics .music-lyrics-view{transform:translateY(0) scale(1)}.music-player-main.has-no-lyrics{cursor:default}.music-player-main.has-no-lyrics:focus-visible{outline:none}.music-player-main.has-no-lyrics .music-lyrics-view{display:none}.music-control-button,.music-play-button,.music-queue-button{display:inline-grid;place-items:center;color:var(--music-foreground);transition:background-color .16s,color .16s,transform .16s,opacity .16s,box-shadow .16s}.music-control-button{width:2.5rem;height:2.5rem;border-radius:9999px}.music-control-button:hover:not(:disabled),.music-queue-button:hover{background:rgb(255 255 255 / .15)}.music-control-button:active:not(:disabled),.music-queue-button:active{transform:scale(.92)}.music-control-button.is-active{background:rgb(255 255 255 / .2);color:var(--music-accent)}.music-control-button:disabled{cursor:not-allowed;opacity:.3}.music-queue-button{grid-auto-flow:column;gap:.35rem;min-height:2.5rem;border-radius:9999px;padding:0 .55rem;font-size:.75rem}.music-play-button{width:3.25rem;height:3.25rem;border-radius:9999px;background:var(--music-foreground);color:var(--music-bg-end)}.music-play-button:hover:not(:disabled){transform:scale(1.06)}.music-play-button:active:not(:disabled){transform:scale(.94)}.music-play-button:disabled{cursor:wait;opacity:.55}.music-control-button:focus-visible,.music-play-button:focus-visible,.music-queue-button:focus-visible,.music-play-button-fab:focus-visible{outline:2px solid var(--music-focus-ring);outline-offset:2px}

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

.music-range{--range-progress:0%;height:1.5rem;cursor:pointer;appearance:none;background:transparent}.music-range:focus{outline:none}.music-range:focus-visible{border-radius:.25rem;outline:2px solid var(--music-focus-ring);outline-offset:2px}.music-range:disabled{cursor:not-allowed;opacity:.45}
.music-range::-webkit-slider-runnable-track{height:1.5rem;background:transparent}
.music-range::-webkit-slider-thumb{width:1.5rem;height:1.5rem;border-radius:9999px;background:transparent;border:0;appearance:none;cursor:pointer;opacity:0;transition:opacity .16s,transform .16s}
.music-range::-moz-range-track{height:1.5rem;background:transparent}
.music-range::-moz-range-thumb{width:1.5rem;height:1.5rem;border:0;border-radius:9999px;background:transparent;cursor:pointer;opacity:0;transition:opacity .16s,transform .16s}
.music-volume-range::-webkit-slider-runnable-track{height:.25rem;border-radius:.125rem;background:linear-gradient(to right,var(--music-accent) 0,var(--music-accent) var(--range-progress),var(--music-track-muted) var(--range-progress),var(--music-track-muted) 100%)}
.music-volume-range::-webkit-slider-thumb{width:.625rem;height:.625rem;margin-top:-.1875rem;box-shadow:none}
.music-volume-range::-moz-range-track{height:.25rem;border-radius:.125rem;background:var(--music-track-muted)}
.music-volume-range::-moz-range-progress{height:.25rem;border-radius:.125rem;background:var(--music-accent)}
.music-volume-range::-moz-range-thumb{width:.625rem;height:.625rem;box-shadow:none}

.music-queue-enter-active,.music-queue-leave-active{transition:opacity .18s,transform .18s}.music-queue-enter-from,.music-queue-leave-to{opacity:0;transform:translateY(-.35rem)}

/* 桌面端与中大屏：自动两栏排版（黑胶在左，歌词/纯音乐在右） */
@container(min-width:48rem){
.music-player-main{cursor:default;grid-template-columns:minmax(14rem,.8fr) minmax(0,1.2fr);grid-template-rows:auto 1fr;align-items:center;column-gap:1.5rem;row-gap:.5rem;padding:1.25rem 1.5rem}
.music-player-main:focus-visible{outline:none}
.music-primary-view{display:contents}
.music-record-view{grid-column:1;grid-row:1 / span 2}
.music-record-view>div{max-width:15rem}
.music-track-info{grid-column:2;grid-row:1;text-align:left}
.music-lyrics-view{grid-column:2;grid-row:2;height:14rem;visibility:visible;pointer-events:auto;opacity:1;transform:none}
.music-player-main.has-no-lyrics .music-lyrics-view{display:block}
.music-player-main.has-no-lyrics .music-primary-view{display:contents}
.music-player-main.has-no-lyrics .music-lyrics-view{height:14rem}
}

/* 当屏幕为中等以上宽度但未触发大容器时，也能以优美的两栏自适应排布 */
@media (min-width: 640px) {
  .music-player-main {
    grid-template-columns: minmax(13rem, 0.75fr) minmax(0, 1.25fr);
    grid-template-rows: auto 1fr;
    align-items: center;
    column-gap: 1.5rem;
    row-gap: 0.5rem;
    padding: 1.25rem 1.5rem;
    cursor: default;
  }
  .music-primary-view {
    display: contents;
  }
  .music-record-view {
    grid-column: 1;
    grid-row: 1 / span 2;
  }
  .music-track-info {
    grid-column: 2;
    grid-row: 1;
    text-align: left;
  }
  .music-lyrics-view {
    grid-column: 2;
    grid-row: 2;
    height: 14rem;
    visibility: visible !important;
    pointer-events: auto !important;
    opacity: 1 !important;
    transform: none !important;
    display: block !important;
  }
}

@media(prefers-reduced-motion:reduce){.music-primary-view,.music-lyrics-view,.music-control-button,.music-play-button,.music-queue-button,.music-range::-webkit-slider-thumb,.music-range::-moz-range-thumb,.music-queue-enter-active,.music-queue-leave-active,.wavy-track{transition:none;animation:none}}
</style>
