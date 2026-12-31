<script setup lang="ts">
/**
 * 橱窗内联视频展示播放器（跨业务通用组件，供游戏详情首屏轮播、商城商品头图展示等场景复用）：
 * 1. 对站内媒体资产通过 `/api/v1/media/{id}/grants` 解析网关签名地址与凭据策略；
 * 2. 对无头部索引的分片 MP4（如 OBS 默认录制）自动切换为 `mfra` + MediaSource 按需流式播放；
 * 3. 激活态默认静音内联预览（遵循系统减少动态效果偏好），切走或卸载时自动暂停并释放流会话。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useReducedMotion } from '../../composables/ui/useReducedMotion'
import { resolveMediaReadRequest } from '../../features/media/api/read'
import { createFmp4StreamSession, type Fmp4StreamSession } from '../../features/media/player/fmp4Session'
import { extractMediaAssetId } from '../../utils/mediaAssetUrl'
import { formatPlaybackTime } from '../../utils/playbackTime'

const props = withDefaults(defineProps<{
  src: string
  poster?: string
  title: string
  active: boolean
  testIdPrefix?: string
}>(), {
  poster: '',
  testIdPrefix: 'showcase-video'
})

const { t } = useI18n()
const config = useRuntimeConfig()
const reducedMotion = useReducedMotion()
const containerRef = ref<HTMLElement | null>(null)
const videoRef = ref<HTMLVideoElement | null>(null)

const resolvedSrc = ref('')
const resolvedCrossOrigin = ref<'use-credentials' | 'anonymous' | undefined>(undefined)
const usingMse = ref(false)
const resolving = ref(false)
const playing = ref(false)
const muted = ref(true)
const currentTime = ref(0)
const duration = ref(0)
const failed = ref(false)

let resolveController: AbortController | null = null
let mseSession: Fmp4StreamSession | null = null
let resolveSequence = 0

const progressPercent = computed(() => {
  if (!duration.value || duration.value <= 0) return 0
  return Math.min(100, Math.max(0, (currentTime.value / duration.value) * 100))
})

const formattedTime = computed(() => `${formatPlaybackTime(currentTime.value)} / ${formatPlaybackTime(duration.value)}`)

function siteAssetIdOf(rawUrl: string): string | null {
  if (!rawUrl) return null
  try {
    const base = typeof location !== 'undefined' ? location.href : 'https://localhost/'
    const parsed = new URL(rawUrl, base)
    if (parsed.origin !== new URL(base).origin) return null
    return extractMediaAssetId(parsed.pathname)
  } catch {
    return null
  }
}

async function attemptAutoplay() {
  const video = videoRef.value
  if (!video || !resolvedSrc.value || !props.active || reducedMotion.value || failed.value) return
  video.muted = muted.value
  try {
    await video.play()
  } catch {
    playing.value = false
  }
}

function releaseMseSession() {
  mseSession?.destroy()
  mseSession = null
  usingMse.value = false
}

async function loadSource() {
  resolveController?.abort()
  resolveController = null
  releaseMseSession()
  const seq = ++resolveSequence
  failed.value = false
  playing.value = false
  currentTime.value = 0
  duration.value = 0

  if (!props.src) {
    resolvedSrc.value = ''
    resolvedCrossOrigin.value = undefined
    resolving.value = false
    return
  }

  if (!siteAssetIdOf(props.src)) {
    resolvedCrossOrigin.value = undefined
    resolvedSrc.value = props.src
    resolving.value = false
    await nextTick()
    if (seq === resolveSequence && props.active) void attemptAutoplay()
    return
  }

  resolving.value = true
  resolvedSrc.value = ''
  const controller = new AbortController()
  resolveController = controller
  try {
    const access = await resolveMediaReadRequest(props.src, {
      apiBase: config.public.apiBase as string | undefined,
      signal: controller.signal
    })
    if (seq !== resolveSequence) return
    await nextTick()
    if (seq !== resolveSequence) return

    if (access.expiresAt && videoRef.value) {
      const session = await createFmp4StreamSession({
        video: videoRef.value,
        url: access.url,
        credentials: access.credentials,
        signal: controller.signal,
        onError: () => {
          if (seq !== resolveSequence) return
          failed.value = true
          playing.value = false
        }
      })
      if (seq !== resolveSequence) {
        session?.destroy()
        return
      }
      if (session) {
        mseSession = session
        usingMse.value = true
        resolvedCrossOrigin.value = undefined
        resolvedSrc.value = session.objectUrl
      } else {
        resolvedCrossOrigin.value = access.credentials === 'include' ? 'use-credentials' : 'anonymous'
        resolvedSrc.value = access.url
      }
    } else {
      resolvedCrossOrigin.value = access.expiresAt
        ? (access.credentials === 'include' ? 'use-credentials' : 'anonymous')
        : undefined
      resolvedSrc.value = access.url
    }
  } catch (err) {
    if (seq !== resolveSequence) return
    if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') return
    resolvedCrossOrigin.value = undefined
    resolvedSrc.value = props.src
  } finally {
    if (seq === resolveSequence) resolving.value = false
  }

  await nextTick()
  if (seq === resolveSequence && props.active) void attemptAutoplay()
}

function pausePlayback() {
  const video = videoRef.value
  if (!video) return
  if (!video.paused) video.pause()
  playing.value = false
}

function togglePlay() {
  const video = videoRef.value
  if (!video || failed.value || !resolvedSrc.value) return
  if (video.paused) {
    void video.play().catch(() => { playing.value = false })
  } else {
    video.pause()
  }
}

function toggleMute() {
  const video = videoRef.value
  muted.value = !muted.value
  if (video) video.muted = muted.value
}

function onSeek(event: Event) {
  const video = videoRef.value
  if (!video || !duration.value) return
  const ratio = Number((event.target as HTMLInputElement).value) / 1000
  const next = Math.max(0, Math.min(duration.value, ratio * duration.value))
  video.currentTime = next
  currentTime.value = next
}

async function toggleFullscreen() {
  const target = containerRef.value ?? videoRef.value
  if (!target || typeof document === 'undefined') return
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else if (target.requestFullscreen) await target.requestFullscreen()
  } catch {
    // 浏览器全屏权限受限时保持内联播放
  }
}

function syncMetadata() {
  const video = videoRef.value
  if (!video) return
  duration.value = Number.isFinite(video.duration) ? video.duration : 0
  currentTime.value = Number.isFinite(video.currentTime) ? video.currentTime : 0
}

watch(() => props.src, () => {
  void loadSource()
})

watch(() => props.active, (isActive) => {
  if (isActive) void attemptAutoplay()
  else pausePlayback()
})

onMounted(() => {
  void loadSource()
})

onBeforeUnmount(() => {
  resolveController?.abort()
  releaseMseSession()
  pausePlayback()
})

defineExpose({ pause: pausePlayback })
</script>

<template>
  <div
    ref="containerRef"
    :data-testid="`${testIdPrefix}-stage`"
    class="showcase-video group relative size-full overflow-hidden bg-black select-none"
    :class="{ 'showcase-video--paused': !playing }"
  >
    <div
      v-if="failed"
      :data-testid="`${testIdPrefix}-error`"
      class="flex size-full flex-col items-center justify-center gap-3 bg-[var(--md-sys-color-surface-container-highest)] px-6 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]"
    >
      <UIcon name="i-lucide-video-off" class="size-7 opacity-75" />
      <span>{{ t('common.mediaPlayer.loadFailed') }}</span>
      <button
        type="button"
        :data-testid="`${testIdPrefix}-retry`"
        class="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-secondary-container)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)] transition-opacity hover:opacity-90"
        @click="loadSource"
      >
        <UIcon name="i-lucide-rotate-cw" class="size-3.5" />
        {{ t('common.mediaPlayer.retry') }}
      </button>
    </div>

    <template v-else>
      <video
        ref="videoRef"
        :data-testid="testIdPrefix"
        :aria-label="title"
        :src="resolvedSrc || undefined"
        :crossorigin="resolvedCrossOrigin"
        :poster="poster || undefined"
        :muted="muted"
        playsinline
        :preload="usingMse ? 'auto' : 'metadata'"
        class="size-full cursor-pointer bg-black object-contain"
        @click="togglePlay"
        @play="playing = true"
        @pause="playing = false"
        @ended="playing = false"
        @loadedmetadata="syncMetadata"
        @durationchange="syncMetadata"
        @timeupdate="syncMetadata"
        @error="resolvedSrc ? (failed = true) : undefined"
      />

      <div
        v-if="resolving && !resolvedSrc"
        class="pointer-events-none absolute inset-0 grid place-items-center bg-black/85 text-white/70"
        aria-busy="true"
      >
        <UIcon name="i-lucide-loader-circle" class="size-7 animate-spin motion-reduce:animate-none" />
      </div>

      <button
        v-if="!playing && resolvedSrc"
        type="button"
        :data-testid="`${testIdPrefix}-center-play`"
        class="showcase-video__center-play"
        :aria-label="t('common.mediaPlayer.play')"
        @click="togglePlay"
      >
        <UIcon name="i-lucide-play" class="ml-0.5 size-6 fill-current" />
      </button>

      <div class="showcase-video__controls" @click.stop>
        <button
          type="button"
          :data-testid="`${testIdPrefix}-toggle`"
          class="showcase-video__btn"
          :aria-label="playing ? t('common.mediaPlayer.pause') : t('common.mediaPlayer.play')"
          @click="togglePlay"
        >
          <UIcon :name="playing ? 'i-lucide-pause' : 'i-lucide-play'" class="size-4" />
        </button>

        <input
          :data-testid="`${testIdPrefix}-seek`"
          type="range"
          min="0"
          max="1000"
          :value="Math.round(progressPercent * 10)"
          :disabled="!duration"
          :aria-label="t('common.mediaPlayer.seek')"
          :aria-valuetext="formattedTime"
          class="showcase-video__slider"
          :style="{ '--seek-progress': `${progressPercent}%` }"
          @input="onSeek"
        >

        <span class="shrink-0 text-xs font-medium tabular-nums text-white/90">
          {{ formattedTime }}
        </span>

        <button
          type="button"
          :data-testid="`${testIdPrefix}-mute`"
          class="showcase-video__btn"
          :aria-label="muted ? t('common.mediaPlayer.unmute') : t('common.mediaPlayer.mute')"
          @click="toggleMute"
        >
          <UIcon :name="muted ? 'i-lucide-volume-x' : 'i-lucide-volume-2'" class="size-4" />
        </button>

        <button
          type="button"
          :data-testid="`${testIdPrefix}-fullscreen`"
          class="showcase-video__btn"
          :aria-label="t('common.mediaPlayer.fullscreen')"
          @click="toggleFullscreen"
        >
          <UIcon name="i-lucide-maximize" class="size-4" />
        </button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.showcase-video__center-play {
  position: absolute;
  inset: 0;
  margin: auto;
  display: grid;
  width: 3.5rem;
  height: 3.5rem;
  place-items: center;
  border: 1px solid rgb(255 255 255 / 0.28);
  border-radius: 9999px;
  background: rgb(0 0 0 / 0.62);
  color: #fff;
  backdrop-filter: blur(12px);
  cursor: pointer;
  transition: transform 160ms ease, background-color 160ms ease;
}

.showcase-video__center-play:hover {
  transform: scale(1.06);
  background: rgb(0 0 0 / 0.76);
}

.showcase-video__center-play:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 2px;
}

.showcase-video__controls {
  position: absolute;
  inset: auto 0 0;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 1.25rem 0.75rem 0.625rem;
  background: linear-gradient(to top, rgb(0 0 0 / 0.78), rgb(0 0 0 / 0.35) 60%, transparent);
  color: #fff;
  opacity: 0;
  transition: opacity 180ms ease;
}

.showcase-video:hover .showcase-video__controls,
.showcase-video:focus-within .showcase-video__controls,
.showcase-video--paused .showcase-video__controls {
  opacity: 1;
}

@media (hover: none) {
  .showcase-video__controls {
    opacity: 1;
  }
}

.showcase-video__btn {
  display: grid;
  width: 2rem;
  height: 2rem;
  flex-shrink: 0;
  place-items: center;
  border-radius: 9999px;
  color: #fff;
  cursor: pointer;
  transition: background-color 150ms ease;
}

.showcase-video__btn:hover {
  background: rgb(255 255 255 / 0.18);
}

.showcase-video__btn:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 1px;
}

.showcase-video__slider {
  flex: 1;
  min-width: 0;
  height: 4px;
  appearance: none;
  border-radius: 9999px;
  background: linear-gradient(
    to right,
    var(--md-sys-color-primary, #a8c7fa) 0%,
    var(--md-sys-color-primary, #a8c7fa) var(--seek-progress, 0%),
    rgb(255 255 255 / 0.32) var(--seek-progress, 0%),
    rgb(255 255 255 / 0.32) 100%
  );
  cursor: pointer;
}

.showcase-video__slider::-webkit-slider-thumb {
  appearance: none;
  width: 12px;
  height: 12px;
  border-radius: 9999px;
  background: #fff;
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.45);
}

.showcase-video__slider::-moz-range-thumb {
  width: 12px;
  height: 12px;
  border: 0;
  border-radius: 9999px;
  background: #fff;
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.45);
}

@media (prefers-reduced-motion: reduce) {
  .showcase-video__center-play,
  .showcase-video__controls,
  .showcase-video__btn {
    transition: none;
  }
}
</style>
