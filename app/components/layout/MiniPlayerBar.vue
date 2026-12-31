<script setup lang="ts">
/**
 * 全站迷你播放条：放过歌、还没关的时候贴在右下角，换页不打断播放。
 * 默认收成贴边的一小块，只露封面（在放时角上有均衡器标记）；点开显示曲名和播放、下一首、收起、关闭，
 * 点曲名打开全屏播放。手机上跟随页脚实际高度避让，页脚收起后贴近底部。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useMusicPlayer } from '../../composables/music/useMusicPlayer'
import { useMaterialWebGroups } from '../../composables/ui/useMaterialWebGroups'
import { DEFAULT_SCROLL_PADDING_BUFFER_REM, useScrollPaddingOffset } from '../../composables/ui/useScrollPadding'
import MusicCoverArt from '../content/music/MusicCoverArt.vue'

const { t } = useI18n()
const runtime = useMusicPlayer()
const player = runtime.player
const expanded = ref(false)
const playerElement = ref<HTMLElement | null>(null)
const isDesktopViewport = ref(false)
let desktopMedia: MediaQueryList | undefined

const DESKTOP_BOTTOM_OFFSET_REM = 3.5
const visible = computed(() => Boolean(runtime.meta.value) && runtime.queue.value.length > 0)
const bottomBufferRem = computed(() =>
  isDesktopViewport.value
    ? DESKTOP_BOTTOM_OFFSET_REM + DEFAULT_SCROLL_PADDING_BUFFER_REM
    : DEFAULT_SCROLL_PADDING_BUFFER_REM
)
const { sync: syncScrollPadding } = useScrollPaddingOffset(playerElement, {
  edge: 'bottom',
  active: visible,
  bufferRem: bottomBufferRem
})

function syncDesktopViewport() {
  isDesktopViewport.value = desktopMedia?.matches ?? false
}

onMounted(() => {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    desktopMedia = window.matchMedia('(min-width: 1024px)')
    syncDesktopViewport()
    desktopMedia.addEventListener('change', syncDesktopViewport)
  }
})

onBeforeUnmount(() => {
  desktopMedia?.removeEventListener('change', syncDesktopViewport)
})

const title = computed(() => player.activeTrack.value?.title || runtime.meta.value?.title || '')
const artist = computed(() => player.activeTrack.value?.artist?.trim() || runtime.meta.value?.artist || '')
const coverUrl = computed(() => player.activeTrack.value?.coverUrl?.trim() || runtime.meta.value?.coverUrl || '')
const progress = computed(() => (player.duration.value > 0 ? Math.min(1, player.currentTime.value / player.duration.value) : 0))

watch(visible, (value) => { if (!value) expanded.value = false })
watch(expanded, () => { void nextTick(syncScrollPadding) })
useMaterialWebGroups(['progress'], visible)

function openFullPlayer() {
  runtime.immersiveOpen.value = true
}
</script>

<template>
  <Transition name="mini-player">
    <aside v-if="visible" ref="playerElement" data-testid="mini-player-bar" class="mini-player" :class="{ 'is-expanded': expanded }" :aria-label="t('musicPlayer.region')">
      <!-- 球与卡片是同一块位置的两种形态：离场那侧改成绝对定位，两者才不会同时占位把卡片挤歪 -->
      <Transition name="mini-player-panel">
        <button v-if="!expanded" key="tab" type="button" data-testid="mini-player-open" class="mini-player__tab" :aria-label="t('musicPlayer.expand')" @click="expanded = true">
          <UIcon name="i-mdi-chevron-left" class="size-5 text-[var(--md-sys-color-on-surface-variant)]" />
          <span class="relative">
            <MusicCoverArt :url="coverUrl" :alt="title" class="size-10 rounded-full" />
            <span v-if="player.playing.value" data-testid="mini-player-playing" class="mini-player__badge"><UIcon name="i-mdi-equalizer" class="size-3" /></span>
          </span>
        </button>

        <div v-else key="card" class="mini-player__card">
          <button type="button" data-testid="mini-player-expand" class="mini-player__track" :aria-label="t('musicPlayer.openFull', { title })" @click="openFullPlayer">
            <MusicCoverArt :url="coverUrl" :alt="title" class="size-10 shrink-0 rounded-full" />
            <span class="min-w-0">
              <span class="block truncate text-sm font-semibold">{{ title }}</span>
              <span v-if="artist" class="block truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ artist }}</span>
            </span>
          </button>
          <md-icon-button data-testid="mini-player-toggle" :aria-label="player.playing.value ? t('music.player.pause') : t('music.player.play')" @click="player.toggle()">
            <UIcon
              :name="player.loading.value ? 'i-mdi-loading' : player.playing.value ? 'i-mdi-pause' : 'i-mdi-play'"
              :class="{ 'animate-spin motion-reduce:animate-none': player.loading.value }"
            />
          </md-icon-button>
          <md-icon-button v-if="runtime.queue.value.length > 1" data-testid="mini-player-next" :aria-label="t('music.player.next')" @click="player.next()">
            <UIcon name="i-mdi-skip-next" />
          </md-icon-button>
          <md-icon-button data-testid="mini-player-collapse" :aria-label="t('musicPlayer.collapse')" @click="expanded = false">
            <UIcon name="i-mdi-chevron-right" />
          </md-icon-button>
          <md-icon-button data-testid="mini-player-close" :aria-label="t('musicPlayer.stopAndClose')" @click="runtime.stop()">
            <UIcon name="i-mdi-close" />
          </md-icon-button>
          <md-linear-progress data-testid="mini-player-progress" class="mini-player__progress" :value="progress" aria-hidden="true" />
        </div>
      </Transition>
    </aside>
  </Transition>
</template>

<style scoped>
.mini-player {
  position: fixed;
  right: 0;
  bottom: calc(var(--footer-dock-visible-height, 0px) + 0.75rem + env(safe-area-inset-bottom));
  z-index: 75;
  color: var(--md-sys-color-on-surface);
  /* 收起态贴边、展开态让出 12/24px：这段位移跟着一起走，卡片才不会硬跳 */
  transform-origin: right center;
  transition: right 260ms var(--md-motion-emphasized), left 260ms var(--md-motion-emphasized);
}
@media (min-width: 1024px) {
  .mini-player { bottom: 3.5rem; }
}
/* 两态都从右边缘起缩放：球贴在右边，卡片也是右对齐长出来的 */
.mini-player__tab,
.mini-player__card { transform-origin: right center; }
.mini-player__tab {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.375rem 0.5rem 0.375rem 0.25rem;
  border-radius: 9999px 0 0 9999px;
  background: color-mix(in srgb, var(--md-sys-color-surface-container-high) 90%, transparent);
  backdrop-filter: blur(16px);
  box-shadow: 0 6px 20px rgb(0 0 0 / 0.16);
  transition: padding 0.2s var(--md-motion-emphasized);
}
.mini-player__tab:hover { padding-left: 0.5rem; }
.mini-player__tab:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.mini-player__badge {
  position: absolute;
  right: -0.125rem;
  bottom: -0.125rem;
  display: grid;
  width: 1.125rem;
  height: 1.125rem;
  place-items: center;
  border-radius: 9999px;
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
}
.mini-player.is-expanded { right: 0.75rem; left: 0.75rem; }
@media (min-width: 640px) {
  .mini-player.is-expanded { left: auto; right: 1.5rem; }
}
.mini-player__card {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.125rem;
  overflow: hidden;
  padding: 0.375rem 0.375rem 0.375rem 0.5rem;
  border-radius: 9999px;
  background: color-mix(in srgb, var(--md-sys-color-surface-container-high) 90%, transparent);
  backdrop-filter: blur(16px);
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.18);
}
@media (min-width: 640px) {
  .mini-player__card { width: 26rem; }
}
.mini-player__track {
  display: flex;
  flex: 1;
  min-width: 0;
  align-items: center;
  gap: 0.625rem;
  padding: 0.125rem 0.5rem 0.125rem 0.125rem;
  border-radius: 9999px;
  text-align: start;
}
.mini-player__track:hover { background: color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent); }
.mini-player__track:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: -2px; }
.mini-player__progress {
  position: absolute;
  inset: auto 1.25rem 0;
  width: auto;
  --md-linear-progress-track-height: 3px;
  --md-linear-progress-active-indicator-height: 3px;
  --md-linear-progress-track-color: transparent;
}
/*
 * 球 ↔ 卡片：离场的一侧改成绝对定位，另一侧才能立刻占住位置——
 * 否则两段内容会在文档流里并排，卡片被挤歪一下再弹回来。
 */
.mini-player-panel-enter-active {
  transition:
    opacity 200ms var(--md-motion-emphasized),
    transform 260ms var(--md-motion-emphasized-decelerate);
}
.mini-player-panel-leave-active {
  position: absolute;
  right: 0;
  bottom: 0;
  transition: opacity 120ms ease, transform 120ms ease;
}
.mini-player-panel-enter-from,
.mini-player-panel-leave-to {
  opacity: 0;
  /* 从贴边的一侧缩放出来，读起来像"弹出"而不是"淡入" */
  transform: translateX(0.75rem) scale(0.9);
}
.mini-player-enter-active,
.mini-player-leave-active { transition: opacity 0.2s ease, transform 0.25s cubic-bezier(0.2, 0, 0, 1); }
.mini-player-enter-from { opacity: 0; transform: translateX(1.5rem) scale(0.85); }
.mini-player-leave-to { opacity: 0; transform: translateX(100%); }
@media (prefers-reduced-motion: reduce) {
  .mini-player,
  .mini-player__tab,
  .mini-player-enter-active,
  .mini-player-leave-active,
  .mini-player-panel-enter-active,
  .mini-player-panel-leave-active { transition: none; }
}
</style>
