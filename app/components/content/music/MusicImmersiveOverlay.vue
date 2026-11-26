<script setup lang="ts">
/**
 * 全屏沉浸播放层：挂载于 `app.vue` 根级（路由切换不断播），承载大幅封面、动态背景光晕、
 * 顶栏发布者身份入口、多曲目播放列表抽屉及大尺寸 MD3 媒体控制器。
 *
 * 响应式分屏策略：
 * - 桌面端（`>= 1024px`）：有歌词时左右双栏同屏并排展示封面与同步歌词；
 * - 移动端（`< 1024px`）：默认展示第一屏「封面视图」保持呼吸感，点击顶栏「封面 / 歌词」分段胶囊或轻触封面切换至第二屏「歌词视图」。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useMusicPlayer } from '../../../composables/music/useMusicPlayer'
import { selectedOf } from '../../../utils/control-value'
import { vImageFailure } from '../../../utils/image-failure'
import { parsePlaybackTime } from '../../../utils/playback-time'
import { safeImageUrl } from '../../../utils/safe-url'
import MusicCoverArt from './MusicCoverArt.vue'
import MusicLyricsPanel from './MusicLyricsPanel.vue'
import MusicPlayerControls from './MusicPlayerControls.vue'
import MusicTrackQueue from './MusicTrackQueue.vue'

const { t } = useI18n()
const runtime = useMusicPlayer()
const player = runtime.player
const closeButton = ref<HTMLElement | null>(null)
const queueOpen = ref(false)
const mobilePane = ref<'cover' | 'lyrics'>('cover')
const failedAvatar = ref('')

const open = computed(() => runtime.immersiveOpen.value && Boolean(runtime.meta.value))
const meta = computed(() => runtime.meta.value)
const backdrop = computed(() => safeImageUrl(meta.value?.coverUrl ?? ''))
const authorAvatar = computed(() => safeImageUrl(meta.value?.authorAvatarUrl ?? ''))
const authorLink = computed(() => {
  if (!meta.value) return ''
  return meta.value.authorId ? `/user/${meta.value.authorId}` : `/music/${meta.value.articleId}`
})
const authorDisplayName = computed(() => meta.value?.authorName?.trim() || '')
const trackTitle = computed(() => player.activeTrack.value?.title || meta.value?.title || '')
const subtitle = computed(() => [meta.value?.artist ?? '', meta.value?.album ?? '']
  .map(part => part.trim())
  .filter((part, index, parts) => part && part !== meta.value?.title.trim() && part !== trackTitle.value && parts.indexOf(part) === index)
  .join(' · '))
const position = computed(() => (runtime.queue.value.length > 1
  ? t('music.player.trackPosition', { current: player.activeIndex.value + 1, total: runtime.queue.value.length })
  : ''))
const duration = computed(() => (player.duration.value > 0
  ? player.duration.value
  : parsePlaybackTime(player.activeTrack.value?.duration ?? '')))
const hasLyrics = computed(() => Boolean(runtime.activeLyrics.value))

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

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) {
    event.preventDefault()
    if (queueOpen.value) queueOpen.value = false
    else close()
  }
}

onMounted(() => document.addEventListener('keydown', handleKeydown))
onBeforeUnmount(() => document.removeEventListener('keydown', handleKeydown))
watch(authorAvatar, () => { failedAvatar.value = '' })
watch(open, value => {
  queueOpen.value = false
  mobilePane.value = 'cover'
  if (value) void nextTick(() => closeButton.value?.focus())
})
watch(hasLyrics, value => {
  if (!value) mobilePane.value = 'cover'
})
watch(() => runtime.queue.value.length, length => {
  if (length < 2) queueOpen.value = false
})
</script>

<template>
  <!-- eslint-disable vue/no-deprecated-slot-attribute -->
  <Transition name="music-full">
    <section
      v-if="open && meta"
      data-testid="music-immersive-overlay"
      class="music-full"
      role="dialog"
      aria-modal="true"
      :aria-label="t('musicPlayer.nowPlaying')"
    >
      <div class="music-full__backdrop" aria-hidden="true">
        <img v-if="backdrop" loading="lazy" decoding="async" :src="backdrop" alt="">
      </div>

      <header class="music-full__bar">
        <md-icon-button ref="closeButton" data-testid="music-immersive-close" class="shrink-0" :aria-label="t('musicPlayer.close')" @click="close">
          <UIcon name="i-lucide-chevron-down" class="size-6" />
        </md-icon-button>

        <div class="music-full__bar-center">
          <div
            v-if="hasLyrics"
            data-testid="music-immersive-pane-tabs"
            class="music-full__tabs"
            role="tablist"
            :aria-label="t('musicPlayer.nowPlaying')"
          >
            <button
              type="button"
              role="tab"
              data-testid="music-immersive-tab-cover"
              class="music-full__tab"
              :class="{ 'is-active': mobilePane === 'cover' }"
              :aria-selected="mobilePane === 'cover' ? 'true' : 'false'"
              @click="mobilePane = 'cover'"
            >
              {{ t('musicPlayer.coverTab') }}
            </button>
            <button
              type="button"
              role="tab"
              data-testid="music-immersive-tab-lyrics"
              class="music-full__tab"
              :class="{ 'is-active': mobilePane === 'lyrics' }"
              :aria-selected="mobilePane === 'lyrics' ? 'true' : 'false'"
              @click="mobilePane = 'lyrics'"
            >
              {{ t('musicPlayer.lyricsTab') }}
            </button>
          </div>
          <p
            class="music-full__bar-label truncate text-sm font-medium text-[var(--md-sys-color-on-surface-variant)]"
            :class="{ 'has-tabs': hasLyrics }"
          >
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
        <div v-else class="w-10 shrink-0" aria-hidden="true" />
      </header>

      <div class="music-full__body" :class="{ 'has-lyrics': hasLyrics, 'is-lyrics-pane': hasLyrics && mobilePane === 'lyrics' }">
        <div class="music-full__now">
          <button
            v-if="hasLyrics"
            type="button"
            data-testid="music-immersive-cover-switch"
            class="music-full__cover-trigger lg:pointer-events-none"
            :aria-label="t('musicPlayer.showLyrics')"
            @click="showMobileLyrics"
          >
            <MusicCoverArt :url="meta.coverUrl" :alt="meta.title" class="music-full__cover" />
          </button>
          <MusicCoverArt v-else :url="meta.coverUrl" :alt="meta.title" class="music-full__cover" />

          <div class="music-full__text">
            <span v-if="position" class="music-full__badge tabular-nums">{{ position }}</span>
            <h2 data-testid="music-immersive-title" class="line-clamp-2 break-words [overflow-wrap:anywhere] text-xl font-bold leading-snug sm:text-3xl sm:leading-tight">{{ trackTitle }}</h2>
            <p v-if="subtitle" class="mt-1.5 max-w-full truncate text-sm text-[var(--md-sys-color-on-surface-variant)] sm:text-base">{{ subtitle }}</p>
            <p v-if="player.error.value" role="alert" class="mt-2 text-sm text-[var(--md-sys-color-error)]">{{ t('music.player.error') }}</p>
          </div>
        </div>

        <div v-if="hasLyrics" class="music-full__lyrics-stage">
          <button
            type="button"
            data-testid="music-immersive-lyrics-header"
            class="music-full__mini-head"
            :aria-label="t('musicPlayer.coverTab')"
            @click="mobilePane = 'cover'"
          >
            <MusicCoverArt :url="meta.coverUrl" :alt="meta.title" class="music-full__mini-cover" />
            <div class="min-w-0 flex-1 text-start">
              <p class="truncate text-sm font-bold leading-snug">{{ trackTitle }}</p>
              <p v-if="subtitle" class="mt-0.5 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ subtitle }}</p>
            </div>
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
        <Transition name="music-immersive-queue">
          <div v-if="queueOpen && runtime.queue.value.length > 1" id="music-immersive-queue" data-testid="music-immersive-queue" class="music-full__queue">
            <MusicTrackQueue
              :tracks="runtime.queue.value"
              :active-id="player.activeId.value"
              :playing="player.playing.value"
              :label="t('music.player.queue')"
              @select="player.selectTrack"
            />
          </div>
        </Transition>

        <MusicPlayerControls
          size="large"
          class="music-full__controls"
          :player="player"
          :current-time="player.currentTime.value"
          :duration="duration"
          :playing="player.playing.value"
          :track-count="runtime.queue.value.length"
        >
          <template v-if="runtime.queue.value.length > 1" #end>
            <md-icon-button
              data-testid="music-immersive-queue-toggle"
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
    </section>
  </Transition>
</template>

<style scoped>
.music-full {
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
.music-full__backdrop { position: absolute; inset: 0; z-index: -1; overflow: hidden; }
.music-full__backdrop img { width: 100%; height: 100%; object-fit: cover; opacity: 0.72; filter: blur(56px) saturate(1.3); transform: scale(1.2); }
.music-full__backdrop::after {
  content: "";
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--md-sys-color-surface) 74%, transparent);
}
.music-full__bar {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 0.875rem 0;
}
.music-full__bar-center {
  display: flex;
  min-width: 0;
  justify-content: center;
}
.music-full__bar-label.has-tabs {
  display: none;
}
.music-full__tabs {
  display: inline-flex;
  align-items: center;
  border-radius: 9999px;
  background: color-mix(in srgb, var(--md-sys-color-surface-container-high) 78%, transparent);
  backdrop-filter: blur(12px);
  padding: 0.1875rem;
}
.music-full__tab {
  border-radius: 9999px;
  padding: 0.25rem 0.875rem;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.8125rem;
  line-height: 1.25rem;
  font-weight: 600;
  transition: background-color 180ms ease, color 180ms ease;
}
.music-full__tab.is-active {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}
.music-full__author {
  position: relative;
  display: inline-flex;
  max-width: min(42vw, 12.5rem);
  height: 2.25rem;
  align-items: center;
  gap: 0.5rem;
  overflow: hidden;
  padding: 0.25rem 0.75rem 0.25rem 0.3125rem;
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
  display: contents;
  cursor: pointer;
}
.music-full__cover {
  width: min(76vw, 42vh, 22rem);
  border-radius: var(--md-sys-shape-extra-large, 28px);
  box-shadow: 0 16px 44px rgb(0 0 0 / 0.26);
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
  display: flex;
  width: 100%;
  min-width: 0;
  align-items: center;
  gap: 0.75rem;
  border-bottom: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 34%, transparent);
  padding: 0.25rem 0.25rem 0.75rem;
}
.music-full__mini-cover {
  width: 2.5rem;
  height: 2.5rem;
  flex-shrink: 0;
  border-radius: 0.75rem;
  box-shadow: 0 4px 12px rgb(0 0 0 / 0.16);
}
.music-full__lyrics {
  flex: 1;
  width: 100%;
  min-width: 0;
  min-height: 0;
}
@media (max-width: 1023.98px) {
  .music-full__body.is-lyrics-pane {
    grid-template-rows: minmax(0, 1fr);
    align-content: stretch;
  }
  .music-full__body.is-lyrics-pane .music-full__now {
    display: none;
  }
  .music-full__body.is-lyrics-pane .music-full__lyrics-stage {
    display: flex;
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
.music-full__queue {
  max-height: min(42vh, 18rem);
  margin-bottom: 0.75rem;
  overflow-y: auto;
  overscroll-behavior: contain;
  border-radius: 1.25rem;
  background: color-mix(in srgb, var(--md-sys-color-surface-container-high) 84%, transparent);
  backdrop-filter: blur(20px);
  padding: 0.5rem;
  box-shadow: 0 12px 32px rgb(0 0 0 / 0.2);
}
.music-full__controls { width: 100%; }
@media (min-width: 1024px) {
  .music-full__bar { padding: 1rem 2rem 0; }
  .music-full__bar-center { justify-content: flex-start; }
  .music-full__tabs { display: none; }
  .music-full__bar-label.has-tabs { display: block; }
  .music-full__mini-head { display: none; }
  .music-full__author { max-width: 16rem; height: 2.375rem; }
  .music-full__body.has-lyrics {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    align-items: center;
    column-gap: 4rem;
    padding-inline: 4rem;
  }
  .music-full__body.has-lyrics .music-full__now {
    display: flex;
    flex-direction: column;
    max-width: 26rem;
    gap: 1.5rem;
    justify-self: end;
    text-align: center;
  }
  .music-full__body.has-lyrics .music-full__cover {
    width: min(25rem, 48vh);
    border-radius: var(--md-sys-shape-extra-large, 28px);
  }
  .music-full__body.has-lyrics .music-full__lyrics-stage {
    display: flex;
    height: min(58vh, 32rem);
    justify-self: start;
  }
}
.music-immersive-queue-enter-active,
.music-immersive-queue-leave-active {
  transition: opacity 200ms var(--md-motion-emphasized), transform 220ms var(--md-motion-emphasized-decelerate);
}
.music-immersive-queue-enter-from,
.music-immersive-queue-leave-to {
  opacity: 0;
  transform: translateY(0.75rem) scale(0.98);
}
.music-full-enter-active,
.music-full-leave-active { transition: opacity 0.25s cubic-bezier(0.2, 0, 0, 1), transform 0.3s cubic-bezier(0.2, 0, 0, 1); }
.music-full-enter-from,
.music-full-leave-to { opacity: 0; transform: translateY(2rem); }
@media (prefers-reduced-motion: reduce) {
  .music-immersive-queue-enter-active,
  .music-immersive-queue-leave-active,
  .music-full-enter-active,
  .music-full-leave-active { transition: none; }
}
</style>
