<script setup lang="ts">
/**
 * 全屏沉浸播放层组件：挂载于 `app.vue` 根级（路由切换不断播），承载扁平化专辑封面、动态背景光晕、
 * 顶栏发布者身份入口、独立侧边歌单抽屉及大尺寸 MD3 媒体控制器。
 *
 * 响应式分屏、顶栏对齐与 MD3 过渡策略：
 * - 封面视觉：摒弃悬浮阴影，统一采用全站扁平设计语言与 1px 内嵌微描边；
 * - 桌面端（`>= 1024px`）：采用左封面信息、右歌词舞台的对称双栏布局（无歌词纯音乐时右侧居中展示「纯音乐，请欣赏」）；
 *   播放列表以全高磨砂侧边抽屉（Side Sheet）从右侧平滑滑入，主舞台（`.music-full__stage`）同步过渡右侧内边距腾出空间；
 * - 移动端（`< 1024px`）：顶栏采用等宽双翼对称网格（`1fr auto 1fr`），确保中间「封面 / 歌词」分段胶囊绝对居中，
 *   右侧发布者昵称过长时自动省略截断；「封面 ↔ 歌词」采用滑块胶囊指示器联动 MD3 共享轴（Shared Axis X）过渡切换。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useMusicPlayer } from '../../../composables/music/useMusicPlayer'
import { useDialogFocusTrap } from '../../../composables/ui/useDialogFocusTrap'
import { useTablist } from '../../../composables/ui/useTablist'
import { selectedOf } from '../../../utils/controlValue'
import { vImageFailure } from '../../../utils/imageFailure'
import { parsePlaybackTime } from '../../../utils/playbackTime'
import { safeImageUrl } from '../../../utils/safeUrl'
import MusicCoverArt from './MusicCoverArt.vue'
import MusicLyricsPanel from './MusicLyricsPanel.vue'
import MusicPlayerControls from './MusicPlayerControls.vue'
import MusicTrackQueue from './MusicTrackQueue.vue'

const { t } = useI18n()
const runtime = useMusicPlayer()
const player = runtime.player
const overlayEl = ref<HTMLElement | null>(null)
const closeButton = ref<HTMLElement | null>(null)
const queueScroller = ref<HTMLElement | null>(null)
const queueOpen = ref(false)
const mobilePane = ref<'cover' | 'lyrics'>('cover')
const failedAvatar = ref('')

const MOBILE_PANES = ['cover', 'lyrics'] as const
const {
  tablistRef: paneTablistRef,
  tablistAttrs: paneTablistAttrs,
  tabAttrs: paneTabAttrs,
  panelAttrs: panePanelAttrs,
  onKeydown: onPaneTabKeydown
} = useTablist<'cover' | 'lyrics'>({
  keys: MOBILE_PANES,
  activeKey: mobilePane,
  onSelect: (pane) => {
    mobilePane.value = pane
  }
})

const open = computed(() => runtime.immersiveOpen.value && Boolean(runtime.meta.value))
const meta = computed(() => runtime.meta.value)
const activeCoverUrl = computed(() => player.activeTrack.value?.coverUrl?.trim() || meta.value?.coverUrl || '')
const activeArtist = computed(() => player.activeTrack.value?.artist?.trim() || meta.value?.artist || '')
const backdrop = computed(() => safeImageUrl(activeCoverUrl.value))
const authorAvatar = computed(() => safeImageUrl(meta.value?.authorAvatarUrl ?? ''))
const authorLink = computed(() => {
  if (!meta.value) return ''
  return meta.value.authorId ? `/user/${meta.value.authorId}` : `/music/${meta.value.articleId}`
})
const authorDisplayName = computed(() => meta.value?.authorName?.trim() || '')
const trackTitle = computed(() => player.activeTrack.value?.title || meta.value?.title || '')
const subtitle = computed(() => {
  const credits = [activeArtist.value, meta.value?.album ?? '']
    .map(part => part.trim())
    .filter((part, index, parts) => part && part !== meta.value?.title.trim() && part !== trackTitle.value && parts.indexOf(part) === index)
  const rawReleaseDate = meta.value?.releaseDate?.trim() ?? ''
  if (rawReleaseDate) {
    credits.push(credits.length ? rawReleaseDate : t('music.player.releasedOn', { date: rawReleaseDate }))
  }
  return credits.join(' · ')
})
const position = computed(() => (runtime.queue.value.length > 1
  ? t('music.player.trackPosition', { current: player.activeIndex.value + 1, total: runtime.queue.value.length })
  : ''))
const duration = computed(() => (player.duration.value > 0
  ? player.duration.value
  : parsePlaybackTime(player.activeTrack.value?.duration ?? '')))
const hasLyrics = computed(() => Boolean(runtime.activeLyrics.value))
const hasQueue = computed(() => runtime.queue.value.length > 1)
const isQueueOpen = computed(() => queueOpen.value && hasQueue.value)

function markAvatarFailed(source: string) {
  failedAvatar.value = source
}

function close() {
  queueOpen.value = false
  runtime.immersiveOpen.value = false
}

function showMobileLyrics() {
  if (hasLyrics.value) mobilePane.value = 'lyrics'
}

const { handleKeydown } = useDialogFocusTrap({
  open,
  container: overlayEl,
  initialFocus: closeButton,
  trapTab: true,
  onClose: close,
  onEscape: () => {
    if (queueOpen.value) queueOpen.value = false
    else close()
  }
})

onMounted(() => document.addEventListener('keydown', handleKeydown))
onBeforeUnmount(() => document.removeEventListener('keydown', handleKeydown))
watch(authorAvatar, () => { failedAvatar.value = '' })
watch(open, () => {
  queueOpen.value = false
  mobilePane.value = 'cover'
}, { immediate: true })
watch(hasLyrics, value => {
  if (!value) mobilePane.value = 'cover'
})
watch(() => runtime.queue.value.length, length => {
  if (length < 2) queueOpen.value = false
})
watch(isQueueOpen, value => {
  if (!value) return
  void nextTick(() => {
    const activeItem = queueScroller.value?.querySelector<HTMLElement>('[aria-current="true"]')
    activeItem?.scrollIntoView?.({ block: 'nearest' })
  })
})
</script>

<template>
  <Transition name="music-full">
    <section
      v-if="open && meta"
      ref="overlayEl"
      data-testid="music-immersive-overlay"
      class="music-full"
      role="dialog"
      aria-modal="true"
      :aria-label="t('musicPlayer.nowPlaying')"
      tabindex="-1"
      @keydown="handleKeydown"
    >
      <div class="music-full__backdrop" aria-hidden="true">
        <img v-if="backdrop" loading="lazy" decoding="async" :src="backdrop" alt="">
      </div>

      <header class="music-full__bar">
        <md-icon-button ref="closeButton" data-testid="music-immersive-close" class="music-full__bar-close shrink-0" :aria-label="t('musicPlayer.close')" @click="close">
          <UIcon name="i-lucide-chevron-down" class="size-6" />
        </md-icon-button>

        <div class="music-full__bar-center">
          <div
            v-if="hasLyrics"
            ref="paneTablistRef"
            v-bind="paneTablistAttrs"
            data-testid="music-immersive-pane-tabs"
            class="music-full__tabs"
            :class="{ 'is-lyrics': mobilePane === 'lyrics' }"
            :aria-label="t('musicPlayer.nowPlaying')"
            @keydown="onPaneTabKeydown"
          >
            <span class="music-full__tab-indicator" aria-hidden="true" />
            <button
              type="button"
              v-bind="paneTabAttrs('cover')"
              data-testid="music-immersive-tab-cover"
              class="music-full__tab"
              :class="{ 'is-active': mobilePane === 'cover' }"
              @click="mobilePane = 'cover'"
            >
              <span>{{ t('musicPlayer.coverTab') }}</span>
              <md-ripple />
            </button>
            <button
              type="button"
              v-bind="paneTabAttrs('lyrics')"
              data-testid="music-immersive-tab-lyrics"
              class="music-full__tab"
              :class="{ 'is-active': mobilePane === 'lyrics' }"
              @click="mobilePane = 'lyrics'"
            >
              <span>{{ t('musicPlayer.lyricsTab') }}</span>
              <md-ripple />
            </button>
          </div>
          <p class="music-full__bar-label truncate text-sm font-medium text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('musicPlayer.nowPlaying') }}
          </p>
        </div>

        <NuxtLink
          v-if="authorDisplayName"
          data-testid="music-immersive-author"
          :to="authorLink"
          class="music-full__author"
          :aria-label="t('musicPlayer.viewAuthor', { name: authorDisplayName })"
          :title="t('musicPlayer.viewAuthor', { name: authorDisplayName })"
          @click="close"
        >
          <img
            v-if="authorAvatar && authorAvatar !== failedAvatar"
            v-image-failure="markAvatarFailed"
            data-testid="music-immersive-author-avatar"
            class="music-full__author-avatar object-cover"
            :src="authorAvatar"
            :alt="authorDisplayName"
            loading="lazy"
            decoding="async"
          >
          <span v-else data-testid="music-immersive-author-avatar" class="music-full__author-avatar music-full__author-avatar--fallback">
            <UIcon name="i-lucide-user" class="size-3.5" />
          </span>
          <span class="music-full__author-name">{{ authorDisplayName }}</span>
          <md-ripple />
        </NuxtLink>
        <div v-else class="w-10 shrink-0 justify-self-end" aria-hidden="true" />
      </header>

      <div class="music-full__stage" :class="{ 'is-queue-open': isQueueOpen }">
        <div
          class="music-full__body"
          :class="{
            'has-mobile-lyrics': hasLyrics,
            'is-lyrics-pane': hasLyrics && mobilePane === 'lyrics'
          }"
        >
          <div class="music-full__now" v-bind="hasLyrics ? panePanelAttrs('cover') : undefined">
            <button
              v-if="hasLyrics"
              type="button"
              data-testid="music-immersive-cover-switch"
              class="music-full__cover-trigger lg:pointer-events-none lg:cursor-default"
              :aria-label="t('musicPlayer.showLyrics')"
              @click="showMobileLyrics"
            >
              <MusicCoverArt :url="activeCoverUrl" :alt="trackTitle" class="music-full__cover" />
              <md-ripple class="lg:hidden" />
            </button>
            <MusicCoverArt v-else :url="activeCoverUrl" :alt="trackTitle" class="music-full__cover" />

            <div class="music-full__text">
              <span v-if="position" class="music-full__badge tabular-nums">{{ position }}</span>
              <h2 data-testid="music-immersive-title" class="line-clamp-2 break-words [overflow-wrap:anywhere] text-xl font-bold leading-snug sm:text-3xl sm:leading-tight">{{ trackTitle }}</h2>
              <p v-if="subtitle" class="mt-1.5 max-w-full truncate text-sm text-[var(--md-sys-color-on-surface-variant)] sm:text-base">{{ subtitle }}</p>
              <p v-if="player.error.value" role="alert" class="mt-2 text-sm text-[var(--md-sys-color-error)]">{{ t('music.player.error') }}</p>
            </div>
          </div>

          <div class="music-full__lyrics-stage" v-bind="hasLyrics ? panePanelAttrs('lyrics') : undefined">
            <button
              v-if="hasLyrics"
              type="button"
              data-testid="music-immersive-lyrics-header"
              class="music-full__mini-head"
              :aria-label="t('musicPlayer.coverTab')"
              @click="mobilePane = 'cover'"
            >
              <MusicCoverArt :url="activeCoverUrl" :alt="trackTitle" class="music-full__mini-cover" />
              <div class="min-w-0 flex-1 text-start">
                <p class="truncate text-sm font-bold leading-snug">{{ trackTitle }}</p>
                <p v-if="subtitle" class="mt-0.5 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ subtitle }}</p>
              </div>
              <md-ripple />
            </button>
            <MusicLyricsPanel
              size="large"
              class="music-full__lyrics"
              :track-id="player.activeId.value"
              :source="runtime.activeLyrics.value"
              :current-time="player.currentTime.value"
              @seek="player.seek"
            />
          </div>
        </div>

        <div class="music-full__deck">
          <MusicPlayerControls
            size="large"
            class="music-full__controls"
            :player="player"
            :current-time="player.currentTime.value"
            :duration="duration"
            :playing="player.playing.value"
            :track-count="runtime.queue.value.length"
          >
            <template v-if="hasQueue" #end>
              <md-icon-button
                data-testid="music-immersive-queue-toggle"
                class="music-full__queue-toggle"
                :class="{ 'is-on': queueOpen }"
                toggle
                :selected="queueOpen"
                :aria-label="t('music.player.expandQueue')"
                :aria-label-selected="t('music.player.collapseQueue')"
                aria-controls="music-immersive-queue"
                @change="queueOpen = selectedOf($event)"
              >
                <UIcon name="i-mdi-playlist-music-outline" />
              </md-icon-button>
            </template>
          </MusicPlayerControls>
        </div>
      </div>

      <Transition name="music-immersive-scrim">
        <div
          v-if="isQueueOpen"
          data-testid="music-immersive-queue-scrim"
          class="music-full__queue-scrim"
          aria-hidden="true"
          @click="queueOpen = false"
        />
      </Transition>

      <Transition name="music-immersive-queue">
        <aside
          v-if="isQueueOpen"
          id="music-immersive-queue"
          data-testid="music-immersive-queue"
          class="music-full__queue-panel"
          :aria-label="t('music.player.queue')"
        >
          <header class="music-full__queue-head">
            <div class="music-full__queue-title-group">
              <UIcon name="i-mdi-playlist-music-outline" class="size-5 shrink-0 text-[var(--md-sys-color-primary)]" />
              <h3 class="truncate text-lg font-bold leading-snug">{{ t('music.player.queue') }}</h3>
              <span v-if="position" class="music-full__queue-count tabular-nums">{{ position }}</span>
            </div>
            <md-icon-button
              data-testid="music-immersive-queue-close"
              class="shrink-0"
              :aria-label="t('music.player.collapseQueue')"
              :title="t('music.player.collapseQueue')"
              @click="queueOpen = false"
            >
              <UIcon name="i-lucide-x" class="size-5" />
            </md-icon-button>
          </header>
          <div ref="queueScroller" class="music-full__queue-scroller">
            <MusicTrackQueue
              size="large"
              :tracks="runtime.queue.value"
              :active-id="player.activeId.value"
              :label="t('music.player.queue')"
              @select="player.selectTrack"
            />
          </div>
        </aside>
      </Transition>
    </section>
  </Transition>
</template>

<style scoped>
.music-full {
  --music-tab-slide-ms: 280ms;
  --music-tab-color-ms: 220ms;
  --music-pane-enter-fade-ms: 240ms;
  --music-pane-enter-move-ms: 340ms;
  --music-pane-enter-delay-ms: 40ms;
  --music-pane-exit-fade-ms: 160ms;
  --music-pane-exit-move-ms: 260ms;
  position: fixed;
  inset: 0;
  z-index: 80;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--md-sys-color-surface);
  color: var(--md-sys-color-on-surface);
}
.music-full:focus {
  outline: none;
}
.music-full md-icon-button:not(:defined) {
  display: inline-grid;
  width: 2.5rem;
  height: 2.5rem;
  place-items: center;
}
.music-full__backdrop { position: absolute; inset: 0; z-index: -1; overflow: hidden; }
.music-full__backdrop img { width: 100%; height: 100%; object-fit: cover; opacity: 0.72; filter: blur(56px) saturate(1.3); transform: scale(1.2); }
.music-full__backdrop::after {
  content: "";
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--md-sys-color-surface) 74%, transparent);
}
/* 移动端顶栏采用左右等宽双翼对称网格（1fr auto 1fr），确保中央分段切换器绝对居中，右侧发布者胶囊超出双翼宽度时自动省略 */
.music-full__bar {
  position: relative;
  z-index: 26;
  display: grid;
  grid-template-columns: minmax(2.5rem, 1fr) auto minmax(2.5rem, 1fr);
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 0.875rem 0;
}
.music-full__bar-close {
  justify-self: start;
}
.music-full__bar-center {
  display: flex;
  min-width: 0;
  justify-self: center;
  justify-content: center;
}
/* 移动端顶栏隐藏冗余「正在播放」标签，仅在桌面端左对齐展示 */
.music-full__bar-label {
  display: none;
}
.music-full__tabs {
  position: relative;
  display: inline-grid;
  grid-template-columns: repeat(2, minmax(3.25rem, 1fr));
  align-items: center;
  border-radius: 9999px;
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 26%, transparent);
  background: color-mix(in srgb, var(--md-sys-color-surface-container-high) 78%, transparent);
  backdrop-filter: blur(12px);
  padding: 0.1875rem;
}
.music-full__tab-indicator {
  position: absolute;
  top: 0.1875rem;
  bottom: 0.1875rem;
  left: 0.1875rem;
  width: calc(50% - 0.1875rem);
  border-radius: 9999px;
  background: var(--md-sys-color-secondary-container);
  transform: translate3d(0, 0, 0);
  transition: transform var(--music-tab-slide-ms) var(--md-motion-emphasized, cubic-bezier(0.2, 0, 0, 1));
  pointer-events: none;
}
.music-full__tabs.is-lyrics .music-full__tab-indicator {
  transform: translate3d(100%, 0, 0);
}
.music-full__tab {
  position: relative;
  z-index: 1;
  overflow: hidden;
  border-radius: 9999px;
  padding: 0.25rem 0.75rem;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.8125rem;
  line-height: 1.25rem;
  font-weight: 600;
  text-align: center;
  white-space: nowrap;
  cursor: pointer;
  --md-ripple-hover-color: var(--md-sys-color-on-surface);
  --md-ripple-pressed-color: var(--md-sys-color-on-secondary-container);
  transition: color var(--music-tab-color-ms) var(--md-motion-emphasized, cubic-bezier(0.2, 0, 0, 1));
}
.music-full__tab:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}
.music-full__tab.is-active {
  color: var(--md-sys-color-on-secondary-container);
}
.music-full__author {
  position: relative;
  justify-self: end;
  display: inline-flex;
  max-width: min(100%, 11rem);
  min-width: 0;
  height: 2.25rem;
  align-items: center;
  gap: 0.375rem;
  overflow: hidden;
  padding: 0.25rem 0.625rem 0.25rem 0.25rem;
  border-radius: 9999px;
  background: color-mix(in srgb, var(--md-sys-color-secondary-container) 84%, transparent);
  backdrop-filter: blur(12px);
  color: var(--md-sys-color-on-secondary-container);
  --md-ripple-hover-color: var(--md-sys-color-on-secondary-container);
  --md-ripple-pressed-color: var(--md-sys-color-on-secondary-container);
}
.music-full__author:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.music-full__author-avatar {
  width: 1.625rem;
  height: 1.625rem;
  flex-shrink: 0;
  border-radius: 9999px;
}
.music-full__author-avatar--fallback {
  display: grid;
  place-items: center;
  background: color-mix(in srgb, var(--md-sys-color-on-secondary-container) 12%, transparent);
}
.music-full__author-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.8125rem;
  font-weight: 600;
}
.music-full__stage {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.music-full__body {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  flex: 1;
  width: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  align-content: center;
  justify-items: center;
  gap: 1.5rem;
  padding: 1rem 1.25rem;
}
.music-full__now {
  display: flex;
  width: 100%;
  max-width: min(100%, 24rem);
  min-width: 0;
  flex-direction: column;
  align-items: center;
  gap: 1.375rem;
  text-align: center;
}
.music-full__cover-trigger {
  position: relative;
  display: block;
  overflow: hidden;
  border-radius: var(--md-sys-shape-extra-large, 28px);
  cursor: pointer;
  --md-ripple-hover-color: var(--md-sys-color-on-surface);
  --md-ripple-pressed-color: var(--md-sys-color-on-surface);
  transition: transform 200ms var(--md-motion-emphasized, cubic-bezier(0.2, 0, 0, 1));
}
.music-full__cover-trigger:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 3px;
}
/* 专辑封面与内嵌播放器保持一致的扁平表面质感，以微弱内嵌描边替代旧式悬浮投影 */
.music-full__cover {
  width: min(76vw, 42vh, 22rem);
  border-radius: var(--md-sys-shape-extra-large, 28px);
  outline: 1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent);
  outline-offset: -1px;
}
.music-full__badge {
  display: inline-flex;
  align-items: center;
  margin-bottom: 0.5rem;
  border-radius: var(--md-sys-shape-full);
  background: color-mix(in srgb, var(--md-sys-color-secondary-container) 82%, transparent);
  padding: 0.1875rem 0.625rem;
  color: var(--md-sys-color-on-secondary-container);
  font-size: 0.75rem;
  font-weight: 600;
}
.music-full__text {
  min-width: 0;
  width: 100%;
  max-width: 100%;
}
.music-full__lyrics-stage {
  display: none;
  flex-direction: column;
  width: 100%;
  max-width: 40rem;
  min-width: 0;
  min-height: 0;
  height: 100%;
  gap: 0.5rem;
}
.music-full__mini-head {
  position: relative;
  display: flex;
  width: 100%;
  min-width: 0;
  align-items: center;
  gap: 0.75rem;
  overflow: hidden;
  border-bottom: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 34%, transparent);
  padding: 0.375rem 0.375rem 0.75rem;
  cursor: pointer;
  --md-ripple-hover-color: var(--md-sys-color-on-surface);
  --md-ripple-pressed-color: var(--md-sys-color-on-surface);
}
.music-full__mini-head:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}
.music-full__mini-cover {
  width: 2.5rem;
  height: 2.5rem;
  flex-shrink: 0;
  border-radius: 0.75rem;
  outline: 1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent);
  outline-offset: -1px;
}
.music-full__lyrics {
  flex: 1;
  width: 100%;
  min-width: 0;
  min-height: 0;
}
@media (max-width: 1023.98px) {
  .music-full__cover-trigger:active {
    transform: scale(0.98);
  }
  /* 移动端封面与歌词叠放于同一网格槽位，通过 MD3 共享水平轴（Shared Axis X）+ 错峰透明度实现丝滑过渡 */
  .music-full__body.has-mobile-lyrics {
    grid-template-rows: minmax(0, 1fr);
    align-content: stretch;
    align-items: center;
  }
  .music-full__body.has-mobile-lyrics .music-full__now,
  .music-full__body.has-mobile-lyrics .music-full__lyrics-stage {
    grid-area: 1 / 1;
  }
  .music-full__body.has-mobile-lyrics .music-full__now {
    align-self: center;
    opacity: 1;
    visibility: visible;
    transform: translate3d(0, 0, 0) scale(1);
    transition:
      opacity var(--music-pane-enter-fade-ms) var(--md-motion-emphasized-decelerate, cubic-bezier(0.05, 0.7, 0.1, 1)) var(--music-pane-enter-delay-ms),
      transform var(--music-pane-enter-move-ms) var(--md-motion-emphasized-decelerate, cubic-bezier(0.05, 0.7, 0.1, 1)),
      visibility 0s linear 0s;
  }
  .music-full__body.has-mobile-lyrics .music-full__lyrics-stage {
    display: flex;
    align-self: stretch;
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    transform: translate3d(1.75rem, 0, 0) scale(0.96);
    transition:
      opacity var(--music-pane-exit-fade-ms) var(--md-motion-emphasized-accelerate, cubic-bezier(0.3, 0, 0.8, 0.15)),
      transform var(--music-pane-exit-move-ms) var(--md-motion-emphasized, cubic-bezier(0.2, 0, 0, 1)),
      visibility 0s linear var(--music-pane-exit-move-ms);
  }
  .music-full__body.has-mobile-lyrics.is-lyrics-pane .music-full__now {
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    transform: translate3d(-1.75rem, 0, 0) scale(0.94);
    transition:
      opacity var(--music-pane-exit-fade-ms) var(--md-motion-emphasized-accelerate, cubic-bezier(0.3, 0, 0.8, 0.15)),
      transform var(--music-pane-exit-move-ms) var(--md-motion-emphasized, cubic-bezier(0.2, 0, 0, 1)),
      visibility 0s linear var(--music-pane-exit-move-ms);
  }
  .music-full__body.has-mobile-lyrics.is-lyrics-pane .music-full__lyrics-stage {
    opacity: 1;
    visibility: visible;
    pointer-events: auto;
    transform: translate3d(0, 0, 0) scale(1);
    transition:
      opacity var(--music-pane-enter-fade-ms) var(--md-motion-emphasized-decelerate, cubic-bezier(0.05, 0.7, 0.1, 1)) var(--music-pane-enter-delay-ms),
      transform var(--music-pane-enter-move-ms) var(--md-motion-emphasized-decelerate, cubic-bezier(0.05, 0.7, 0.1, 1)),
      visibility 0s linear 0s;
  }
}
.music-full__deck {
  position: relative;
  width: 100%;
  max-width: 48rem;
  min-width: 0;
  margin: 0 auto;
  padding: 0 1rem max(1.25rem, env(safe-area-inset-bottom));
}
.music-full__controls { width: 100%; }
.music-full__queue-toggle {
  border-radius: var(--md-sys-shape-full);
  transition: background-color 160ms var(--md-motion-emphasized);
}
.music-full__queue-toggle.is-on {
  background: var(--md-sys-color-secondary-container);
  --md-icon-button-icon-color: var(--md-sys-color-on-secondary-container);
  --md-icon-button-hover-icon-color: var(--md-sys-color-on-secondary-container);
  --md-icon-button-focus-icon-color: var(--md-sys-color-on-secondary-container);
  --md-icon-button-pressed-icon-color: var(--md-sys-color-on-secondary-container);
  --md-icon-button-selected-icon-color: var(--md-sys-color-on-secondary-container);
  --md-icon-button-selected-hover-icon-color: var(--md-sys-color-on-secondary-container);
  --md-icon-button-selected-focus-icon-color: var(--md-sys-color-on-secondary-container);
  --md-icon-button-selected-pressed-icon-color: var(--md-sys-color-on-secondary-container);
}
.music-full__queue-scrim {
  position: absolute;
  inset: 0;
  z-index: 24;
  background: rgb(0 0 0 / 0.38);
  backdrop-filter: blur(2px);
}
.music-full__queue-panel {
  position: absolute;
  inset-inline: 0.75rem;
  bottom: max(0.75rem, env(safe-area-inset-bottom));
  z-index: 25;
  display: flex;
  flex-direction: column;
  width: auto;
  height: auto;
  max-height: min(62vh, 26rem);
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  transform-origin: bottom center;
  border-radius: var(--md-sys-shape-extra-large, 28px);
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 34%, transparent);
  background: color-mix(in srgb, var(--md-sys-color-surface-container-high) 86%, transparent);
  backdrop-filter: blur(28px) saturate(1.25);
}
.music-full__queue-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  border-bottom: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 24%, transparent);
  padding: 0.9375rem 0.875rem 0.75rem 1.375rem;
}
.music-full__queue-title-group {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 0.625rem;
}
.music-full__queue-count {
  flex-shrink: 0;
  border-radius: var(--md-sys-shape-full);
  background: color-mix(in srgb, var(--md-sys-color-secondary-container) 84%, transparent);
  padding: 0.1875rem 0.625rem;
  color: var(--md-sys-color-on-secondary-container);
  font-size: 0.75rem;
  font-weight: 600;
}
.music-full__queue-scroller {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0.75rem 0.875rem 1rem;
}
.music-full__queue-scroller::-webkit-scrollbar {
  width: 6px;
}
.music-full__queue-scroller::-webkit-scrollbar-button {
  display: none;
  width: 0;
  height: 0;
}
.music-full__queue-scroller::-webkit-scrollbar-track {
  background: transparent;
}
.music-full__queue-scroller::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: color-mix(in srgb, var(--md-sys-color-on-surface-variant) 34%, transparent);
}
@supports not selector(::-webkit-scrollbar) {
  .music-full__queue-scroller {
    scrollbar-width: thin;
    scrollbar-color: color-mix(in srgb, var(--md-sys-color-on-surface-variant) 34%, transparent) transparent;
  }
}
@media (min-width: 1024px) {
  .music-full {
    --queue-sheet-width: clamp(25rem, 31vw, 31rem);
  }
  .music-full__bar {
    grid-template-columns: auto minmax(0, 1fr) auto;
    padding: 1rem 2rem 0;
  }
  .music-full__bar-center {
    justify-self: stretch;
    justify-content: flex-start;
  }
  .music-full__tabs { display: none; }
  .music-full__bar-label { display: block; }
  .music-full__mini-head { display: none; }
  .music-full__author { max-width: 16rem; height: 2.375rem; }
  .music-full__queue-scrim { display: none; }
  .music-full__stage {
    transition: padding-inline-end 280ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .music-full__stage.is-queue-open {
    padding-inline-end: calc(var(--queue-sheet-width) + 1.5rem);
  }
  .music-full__body {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    align-items: center;
    column-gap: clamp(2rem, 3.5vw, 4rem);
    padding-inline: clamp(1.75rem, 3.5vw, 4rem);
  }
  .music-full__now {
    display: flex;
    flex-direction: column;
    max-width: 26rem;
    gap: 1.5rem;
    justify-self: end;
    text-align: center;
  }
  .music-full__cover {
    width: min(25rem, 48vh);
    border-radius: var(--md-sys-shape-extra-large, 28px);
  }
  .music-full__lyrics-stage {
    display: flex;
    height: min(58vh, 32rem);
    justify-self: start;
  }
  .music-full__queue-panel {
    top: 4.5rem;
    inset-inline: auto;
    right: 1.5rem;
    bottom: max(1.25rem, env(safe-area-inset-bottom));
    width: var(--queue-sheet-width);
    height: auto;
    max-height: none;
    transform-origin: right center;
    background: color-mix(in srgb, var(--md-sys-color-surface-container) 76%, transparent);
  }
}
.music-immersive-scrim-enter-active,
.music-immersive-scrim-leave-active {
  transition: opacity 200ms ease;
}
.music-immersive-scrim-enter-from,
.music-immersive-scrim-leave-to {
  opacity: 0;
}
.music-immersive-queue-enter-active,
.music-immersive-queue-leave-active {
  transition:
    opacity 220ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 280ms cubic-bezier(0.22, 1, 0.36, 1);
}
.music-immersive-queue-enter-from,
.music-immersive-queue-leave-to {
  opacity: 0;
  transform: translateY(1rem) scale(0.98);
}
@media (min-width: 1024px) {
  .music-immersive-queue-enter-from,
  .music-immersive-queue-leave-to {
    opacity: 0;
    transform: translateX(calc(100% + 1.5rem));
  }
}
.music-full-enter-active,
.music-full-leave-active { transition: opacity 0.25s cubic-bezier(0.2, 0, 0, 1), transform 0.3s cubic-bezier(0.2, 0, 0, 1); }
.music-full-enter-from,
.music-full-leave-to { opacity: 0; transform: translateY(2rem); }
@media (prefers-reduced-motion: reduce) {
  .music-full {
    --music-tab-slide-ms: 0ms;
    --music-tab-color-ms: 0ms;
    --music-pane-enter-fade-ms: 0ms;
    --music-pane-enter-move-ms: 0ms;
    --music-pane-enter-delay-ms: 0ms;
    --music-pane-exit-fade-ms: 0ms;
    --music-pane-exit-move-ms: 0ms;
  }
  .music-full__stage,
  .music-full__queue-toggle,
  .music-full__cover-trigger,
  .music-immersive-scrim-enter-active,
  .music-immersive-scrim-leave-active,
  .music-immersive-queue-enter-active,
  .music-immersive-queue-leave-active,
  .music-full-enter-active,
  .music-full-leave-active { transition: none; }
  .music-immersive-scrim-enter-from,
  .music-immersive-queue-enter-from,
  .music-full-enter-from {
    opacity: 1;
    transform: none;
  }
}
</style>
