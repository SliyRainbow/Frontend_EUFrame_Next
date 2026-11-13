<script setup lang="ts">
/**
 * 全屏播放：大封面、曲名、同步歌词和完整控制，挂在 app.vue 根级（换页不关）。
 * 背景是放大虚化的封面上盖一层站点底色，深浅主题下字都看得清。没有歌词时封面居中；有歌词时宽屏左右分栏、
 * 手机上封面缩小、歌词在下面。Esc 或左上角收起；右上角去作品页。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useMusicPlayer } from '../../../composables/music/useMusicPlayer'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import MusicCoverArt from './MusicCoverArt.vue'
import MusicLyricsPanel from './MusicLyricsPanel.vue'
import MusicPlayerControls from './MusicPlayerControls.vue'

const { t } = useI18n()
const runtime = useMusicPlayer()
const player = runtime.player
const closeButton = ref<HTMLElement | null>(null)

const open = computed(() => runtime.immersiveOpen.value && Boolean(runtime.meta.value))
const meta = computed(() => runtime.meta.value)
const backdrop = computed(() => safeImageUrl(meta.value?.coverUrl ?? ''))
const trackTitle = computed(() => player.activeTrack.value?.title || meta.value?.title || '')
const subtitle = computed(() => [meta.value?.artist ?? '', meta.value?.album ?? '']
  .map(part => part.trim())
  .filter((part, index, parts) => part && part !== meta.value?.title.trim() && part !== trackTitle.value && parts.indexOf(part) === index)
  .join(' · '))
const position = computed(() => (runtime.queue.value.length > 1
  ? t('music.player.trackPosition', { current: player.activeIndex.value + 1, total: runtime.queue.value.length })
  : ''))
const hasLyrics = computed(() => Boolean(runtime.activeLyrics.value))

function close() {
  runtime.immersiveOpen.value = false
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) {
    event.preventDefault()
    close()
  }
}

onMounted(() => document.addEventListener('keydown', handleKeydown))
onBeforeUnmount(() => document.removeEventListener('keydown', handleKeydown))
watch(open, value => { if (value) void nextTick(() => closeButton.value?.focus()) })
</script>

<template>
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
        <md-icon-button ref="closeButton" data-testid="music-immersive-close" :aria-label="t('musicPlayer.close')" @click="close">
          <UIcon name="i-mdi-chevron-down" />
        </md-icon-button>
        <p class="flex-1 text-sm font-medium text-[var(--md-sys-color-on-surface-variant)]">{{ t('musicPlayer.nowPlaying') }}</p>
        <NuxtLink data-testid="music-immersive-detail" :to="`/music/${meta.articleId}`" class="music-full__link" @click="close">
          {{ t('musicPlayer.viewWork') }}
        </NuxtLink>
      </header>

      <div class="music-full__body" :class="{ 'has-lyrics': hasLyrics }">
        <div class="music-full__now">
          <MusicCoverArt :url="meta.coverUrl" :alt="meta.title" class="music-full__cover" />
          <div class="music-full__text">
            <p v-if="position" class="text-sm tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ position }}</p>
            <h2 data-testid="music-immersive-title" class="line-clamp-2 text-2xl font-bold leading-tight sm:text-3xl">{{ trackTitle }}</h2>
            <p v-if="subtitle" class="mt-1 truncate text-base text-[var(--md-sys-color-on-surface-variant)]">{{ subtitle }}</p>
            <p v-if="player.error.value" role="alert" class="mt-2 text-sm text-[var(--md-sys-color-error)]">{{ t('music.player.error') }}</p>
          </div>
        </div>
        <MusicLyricsPanel
          v-if="hasLyrics"
          size="large"
          class="music-full__lyrics"
          :track-id="player.activeId.value"
          :source="runtime.activeLyrics.value"
          :current-time="player.currentTime.value"
          @seek="player.seek"
        />
      </div>

      <MusicPlayerControls
        size="large"
        class="music-full__controls"
        :player="player"
        :current-time="player.currentTime.value"
        :duration="player.duration.value"
        :playing="player.playing.value"
        :track-count="runtime.queue.value.length"
      />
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
.music-full__backdrop img { width: 100%; height: 100%; object-fit: cover; opacity: 0.7; filter: blur(48px) saturate(1.2); transform: scale(1.2); }
.music-full__backdrop::after {
  content: "";
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--md-sys-color-surface) 74%, transparent);
}
.music-full__bar { display: flex; align-items: center; gap: 0.5rem; padding: 0.75rem 1rem 0; }
.music-full__link {
  display: inline-flex;
  height: 2.5rem;
  align-items: center;
  padding-inline: 0.75rem;
  border-radius: 9999px;
  color: var(--md-sys-color-primary);
  font-size: 0.875rem;
  font-weight: 600;
}
.music-full__link:hover { background: color-mix(in srgb, var(--md-sys-color-primary) 8%, transparent); }
.music-full__link:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.music-full__body {
  display: grid;
  flex: 1;
  min-height: 0;
  align-content: center;
  justify-items: center;
  gap: 1.5rem;
  padding: 1rem 1.5rem;
}
.music-full__body.has-lyrics { grid-template-rows: auto minmax(0, 1fr); align-content: stretch; }
.music-full__now { display: flex; width: 100%; max-width: 26rem; flex-direction: column; align-items: center; gap: 1.5rem; text-align: center; }
.music-full__cover {
  width: min(78vw, 46vh, 26rem);
  border-radius: var(--md-sys-shape-extra-large, 28px);
  box-shadow: 0 12px 40px rgb(0 0 0 / 0.24);
}
.music-full__body.has-lyrics .music-full__now { flex-direction: row; max-width: 40rem; gap: 1rem; text-align: start; }
.music-full__body.has-lyrics .music-full__cover { width: min(28vw, 7.5rem); flex-shrink: 0; border-radius: var(--md-sys-shape-large, 16px); }
.music-full__text { min-width: 0; width: 100%; }
.music-full__lyrics { width: 100%; max-width: 40rem; }
.music-full__controls { width: 100%; max-width: 48rem; margin: 0 auto; padding: 0 1rem 1.5rem; }
@media (min-width: 1024px) {
  .music-full__bar { padding: 1rem 2rem 0; }
  .music-full__body.has-lyrics {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    align-items: center;
    column-gap: 4rem;
    padding-inline: 4rem;
  }
  .music-full__body.has-lyrics .music-full__now { flex-direction: column; max-width: 26rem; gap: 1.5rem; justify-self: end; text-align: center; }
  .music-full__body.has-lyrics .music-full__cover { width: min(26rem, 50vh); border-radius: var(--md-sys-shape-extra-large, 28px); }
  .music-full__body.has-lyrics .music-full__lyrics { height: min(60vh, 34rem); justify-self: start; }
}
.music-full-enter-active,
.music-full-leave-active { transition: opacity 0.25s cubic-bezier(0.2, 0, 0, 1), transform 0.3s cubic-bezier(0.2, 0, 0, 1); }
.music-full-enter-from,
.music-full-leave-to { opacity: 0; transform: translateY(2rem); }
@media (prefers-reduced-motion: reduce) {
  .music-full-enter-active,
  .music-full-leave-active { transition: none; }
}
</style>
