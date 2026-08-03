<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import { useMusicPalette } from '../../../composables/ui/useMusicPalette'
import type { AudioPlayerController } from '../../../composables/content/useAudioPlayer'
import type { MusicMediaSource } from '../../../features/content/model/music-detail'
import type { MusicLyricsSource } from '../../../types/music'
import MusicLyricsPanel from './MusicLyricsPanel.vue'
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
const cover = computed(() => coverFailed.value ? '' : safeImageUrl(props.coverUrl))
const displayedTitle = computed(() => props.player.activeTrack.value?.title || props.title)
const trackPosition = computed(() => props.tracks.length > 1 ? `${props.player.activeIndex.value + 1} / ${props.tracks.length}` : '')
const repeatLabel = computed(() => t(`music.player.repeatModes.${props.player.repeat.value}`))
const queueLabel = computed(() => queueOpen.value ? t('music.player.collapseQueue') : t('music.player.expandQueue'))
const hasLyricsSource = computed(() => Boolean(props.lyricsSource))
const mainViewLabel = computed(() => !hasLyricsSource.value ? undefined : mobileView.value === 'record' ? t('music.player.switchToLyrics') : t('music.player.switchToRecord'))
const seekStyle = computed(() => {
  const duration = props.player.duration.value
  const progress = duration > 0 ? Math.min(100, Math.max(0, props.player.currentTime.value / duration * 100)) : 0
  return { '--range-progress': `${progress}%` }
})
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
function clock(value: number) { if (!Number.isFinite(value)) return '0:00'; return `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}` }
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
function selectTrack(item: { id: string }) { props.player.selectTrack(item.id) }
</script>

<template>
  <section
    data-testid="music-player"
    class="music-player-shell relative isolate overflow-hidden rounded-[var(--md-sys-shape-extra-large)] shadow-lg shadow-slate-300/25 ring-1 ring-white/10 dark:shadow-black/25"
    :style="paletteStyle"
  >
    <div class="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_15%_18%,var(--music-accent-soft),transparent_34%),radial-gradient(circle_at_88%_78%,var(--music-accent-soft),transparent_38%),linear-gradient(135deg,var(--music-bg-start)_0%,var(--music-bg-middle)_52%,var(--music-bg-end)_100%)]" />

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
      <div class="music-primary-view grid min-h-56 content-center gap-4">
        <div data-testid="music-record-view" class="music-record-view min-w-0 self-center">
          <div class="relative mx-auto grid w-full max-w-44 place-items-center sm:max-w-56">
            <div class="absolute size-[104%] rounded-full border border-white/10" aria-hidden="true" />
            <div
              data-testid="music-record"
              class="music-record relative aspect-square w-full overflow-hidden rounded-full bg-slate-950 shadow-2xl ring-1 ring-white/15 motion-reduce:animate-none"
              :class="player.playing.value ? 'is-playing' : ''"
            >
              <img v-if="cover" :src="cover" :alt="title" class="h-full w-full object-cover" @error="coverFailed = true">
              <div v-else class="grid h-full place-items-center bg-[radial-gradient(circle,var(--music-accent-soft),var(--music-bg-end))]"><UIcon name="i-lucide-music" class="size-14 text-white/75" /></div>
              <div class="pointer-events-none absolute inset-0 rounded-full bg-[repeating-radial-gradient(circle,transparent_0,transparent_8px,rgb(255_255_255/.06)_9px,transparent_10px)]" />
              <div class="absolute left-1/2 top-1/2 grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-slate-950/75 shadow-inner sm:size-14"><span class="size-2.5 rounded-full bg-white/80" /></div>
            </div>
          </div>
        </div>

        <div data-testid="music-track-info" class="music-track-info min-w-0 text-center" style="color:var(--music-foreground)">
          <p v-if="trackPosition" data-testid="music-track-position" class="text-xs font-semibold tabular-nums" style="color:var(--music-muted)">{{ trackPosition }}</p>
          <h2 data-testid="music-current-title" class="line-clamp-2 text-lg font-extrabold leading-snug sm:text-2xl" :class="trackPosition ? 'mt-2' : ''">{{ displayedTitle }}</h2>
          <p v-if="artist || album" class="mt-2 truncate text-sm" style="color:var(--music-muted)">{{ [artist, album].filter(Boolean).join(' · ') }}</p>
          <p v-if="player.error.value" data-testid="music-player-error" role="alert" class="mt-3 text-sm font-medium text-red-100">{{ t('music.player.error') }}</p>
        </div>
      </div>

      <div data-testid="music-lyrics-view" class="music-lyrics-view min-h-0">
        <MusicLyricsPanel
          variant="immersive"
          :track-id="player.activeId.value"
          :source="lyricsSource ?? null"
          :current-time="player.currentTime.value"
          @seek="player.seek"
        />
      </div>
    </div>

    <div class="border-t border-white/10 bg-slate-950/15 backdrop-blur-md">
      <div class="grid grid-cols-[2.25rem_minmax(0,1fr)_2.25rem] items-center gap-2 px-4 pt-3 sm:grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] sm:gap-3 sm:px-6">
        <span class="text-[11px] tabular-nums sm:text-xs" style="color:var(--music-muted)">{{ clock(player.currentTime.value) }}</span>
        <label class="sr-only" for="music-seek">{{ t('music.player.seek') }}</label>
        <input id="music-seek" data-testid="music-seek" type="range" min="0" :max="player.duration.value || 0" :value="player.currentTime.value" :disabled="!player.duration.value" class="music-range w-full" :style="seekStyle" :aria-valuetext="`${clock(player.currentTime.value)} / ${clock(player.duration.value)}`" @input="player.seek(Number(($event.target as HTMLInputElement).value))">
        <span class="text-right text-[11px] tabular-nums sm:text-xs" style="color:var(--music-muted)">{{ clock(player.duration.value) }}</span>
      </div>

      <div class="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 px-3 pb-4 pt-2 sm:px-6">
        <div class="flex min-w-0 justify-start">
          <button
            v-if="tracks.length > 1"
            type="button"
            data-testid="music-queue-toggle"
            class="music-queue-button"
            :aria-label="queueLabel"
            :aria-expanded="queueOpen"
            aria-controls="music-player-queue"
            :title="queueLabel"
            @click="queueOpen = !queueOpen"
          ><UIcon name="i-lucide-list-music" /><span class="hidden sm:inline">{{ t('music.player.queue') }}</span><span class="text-[10px] opacity-75">{{ tracks.length }}</span><UIcon name="i-lucide-chevron-down" class="transition-transform motion-reduce:transition-none" :class="queueOpen ? 'rotate-180' : ''" /></button>
        </div>

        <div class="flex items-center justify-center gap-1 sm:gap-1.5">
          <button type="button" class="music-control-button hidden sm:grid" :class="player.repeat.value !== 'off' ? 'is-active' : ''" :aria-label="`${t('music.player.repeat')}: ${repeatLabel}`" :aria-pressed="player.repeat.value !== 'off'" :title="repeatLabel" @click="player.cycleRepeat"><UIcon :name="player.repeat.value === 'one' ? 'i-lucide-repeat-1' : 'i-lucide-repeat'" /></button>
          <button type="button" class="music-control-button" :disabled="tracks.length < 2" :aria-label="t('music.player.previous')" :title="t('music.player.previous')" @click="player.previous"><UIcon name="i-lucide-skip-back" /></button>
          <button data-testid="music-play-toggle" type="button" class="music-play-button" :disabled="player.loading.value" :aria-label="player.playing.value ? t('music.player.pause') : t('music.player.play')" :title="player.playing.value ? t('music.player.pause') : t('music.player.play')" @click="player.toggle"><UIcon :name="player.loading.value ? 'i-lucide-loader-circle' : player.playing.value ? 'i-lucide-pause' : 'i-lucide-play'" :class="player.loading.value ? 'animate-spin motion-reduce:animate-none' : ''" /></button>
          <button type="button" class="music-control-button" :disabled="tracks.length < 2" :aria-label="t('music.player.next')" :title="t('music.player.next')" @click="player.next"><UIcon name="i-lucide-skip-forward" /></button>
        </div>

        <div class="flex min-w-0 items-center justify-end gap-2">
          <button type="button" class="music-control-button" :class="player.muted.value ? 'is-active' : ''" :aria-label="player.muted.value ? t('music.player.unmute') : t('music.player.mute')" :aria-pressed="player.muted.value" :title="player.muted.value ? t('music.player.unmute') : t('music.player.mute')" @click="player.toggleMute"><UIcon :name="player.muted.value ? 'i-lucide-volume-x' : 'i-lucide-volume-2'" /></button>
          <label class="sr-only" for="music-volume">{{ t('music.player.volume') }}</label>
          <input id="music-volume" data-testid="music-volume" type="range" min="0" max="1" step="0.05" :value="player.volume.value" class="music-range music-volume-range hidden w-20 sm:block lg:w-24" :style="volumeStyle" @input="player.setVolume(Number(($event.target as HTMLInputElement).value))">
        </div>
      </div>
    </div>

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
.music-player-shell{container-type:inline-size}.music-player-main{cursor:pointer}.music-player-main:focus-visible{outline:2px solid var(--music-focus-ring);outline-offset:-2px}.music-player-main{grid-template-columns:minmax(0,1fr)}.music-primary-view,.music-lyrics-view{grid-area:1/1;transition:opacity .24s ease,transform .24s ease,visibility 0s linear 0s}.music-primary-view{transform:translateY(0) scale(1)}.music-lyrics-view{height:14rem;transform:translateY(.5rem) scale(.985)}.music-player-main.is-record .music-lyrics-view,.music-player-main.is-lyrics .music-primary-view{visibility:hidden;pointer-events:none;opacity:0;transition-delay:0s,0s,.24s}.music-player-main.is-lyrics .music-primary-view{transform:translateY(-.5rem) scale(.985)}.music-player-main.is-lyrics .music-lyrics-view{transform:translateY(0) scale(1)}.music-player-main.has-no-lyrics{cursor:default}.music-player-main.has-no-lyrics:focus-visible{outline:none}.music-player-main.has-no-lyrics .music-lyrics-view{display:none}.music-control-button,.music-play-button,.music-queue-button{display:inline-grid;place-items:center;color:var(--music-foreground);transition:background-color .16s,color .16s,transform .16s,opacity .16s}.music-control-button{width:2.5rem;height:2.5rem;border-radius:.5rem}.music-control-button:hover:not(:disabled),.music-queue-button:hover{background:rgb(255 255 255 / .12)}.music-control-button:active:not(:disabled),.music-queue-button:active{transform:scale(.94)}.music-control-button.is-active{background:rgb(255 255 255 / .15);color:var(--music-accent)}.music-control-button:disabled{cursor:not-allowed;opacity:.3}.music-queue-button{grid-auto-flow:column;gap:.35rem;min-height:2.5rem;border-radius:.5rem;padding:0 .45rem;font-size:.75rem}.music-play-button{width:3rem;height:3rem;border-radius:9999px;background:var(--music-foreground);color:var(--music-bg-end);box-shadow:0 .5rem 1.25rem rgb(15 23 42 / .24)}.music-play-button:hover:not(:disabled){transform:scale(1.04)}.music-play-button:active:not(:disabled){transform:scale(.96)}.music-play-button:disabled{cursor:wait;opacity:.55}.music-control-button:focus-visible,.music-play-button:focus-visible,.music-queue-button:focus-visible{outline:2px solid var(--music-focus-ring);outline-offset:2px}.music-range{--range-progress:0%;height:1.25rem;cursor:pointer;appearance:none;background:transparent}.music-range:focus{outline:none}.music-range:focus-visible{border-radius:.25rem;outline:2px solid var(--music-focus-ring);outline-offset:2px}.music-range:disabled{cursor:not-allowed;opacity:.45}.music-range::-webkit-slider-runnable-track{height:.25rem;border-radius:.125rem;background:linear-gradient(to right,var(--music-accent) 0,var(--music-accent) var(--range-progress),var(--music-track-muted) var(--range-progress),var(--music-track-muted) 100%)}.music-range::-webkit-slider-thumb{width:.625rem;height:.625rem;margin-top:-.1875rem;border:0;border-radius:9999px;background:var(--music-foreground);box-shadow:0 0 0 1px rgb(15 23 42 / .12),0 .125rem .375rem rgb(15 23 42 / .28);opacity:.55;appearance:none;transition:opacity .16s,transform .16s}.music-range:hover::-webkit-slider-thumb,.music-range:focus-visible::-webkit-slider-thumb,.music-range:active::-webkit-slider-thumb{opacity:1;transform:scale(1.15)}.music-range::-moz-range-track{height:.25rem;border:0;border-radius:.125rem;background:var(--music-track-muted)}.music-range::-moz-range-progress{height:.25rem;border-radius:.125rem;background:var(--music-accent)}.music-range::-moz-range-thumb{width:.625rem;height:.625rem;border:0;border-radius:9999px;background:var(--music-foreground);box-shadow:0 0 0 1px rgb(15 23 42 / .12),0 .125rem .375rem rgb(15 23 42 / .28);opacity:.55;transition:opacity .16s,transform .16s}.music-range:hover::-moz-range-thumb,.music-range:focus-visible::-moz-range-thumb,.music-range:active::-moz-range-thumb{opacity:1;transform:scale(1.15)}.music-volume-range::-webkit-slider-runnable-track{height:.1875rem}.music-volume-range::-moz-range-track,.music-volume-range::-moz-range-progress{height:.1875rem}.music-record.is-playing{animation:music-record-spin 18s linear infinite}.music-queue-enter-active,.music-queue-leave-active{transition:opacity .18s,transform .18s}.music-queue-enter-from,.music-queue-leave-to{opacity:0;transform:translateY(-.35rem)}@keyframes music-record-spin{to{transform:rotate(360deg)}}@container(min-width:48rem){.music-player-main{cursor:default;grid-template-columns:minmax(14rem,.8fr) minmax(0,1.2fr);grid-template-rows:auto 1fr;align-items:center;column-gap:1.5rem;row-gap:.5rem;padding:1.25rem 1.5rem}.music-player-main:focus-visible{outline:none}.music-primary-view{display:contents}.music-record-view{grid-column:1;grid-row:1 / span 2}.music-record-view>div{max-width:15rem}.music-track-info{grid-column:2;grid-row:1;text-align:left}.music-lyrics-view{grid-column:2;grid-row:2;height:14rem;visibility:visible;pointer-events:auto;opacity:1;transform:none}.music-player-main.has-no-lyrics .music-lyrics-view{display:block}.music-player-main.has-no-lyrics .music-primary-view{display:contents}.music-player-main.has-no-lyrics .music-lyrics-view{height:14rem}}@media(prefers-reduced-motion:reduce){.music-record.is-playing{animation:none}.music-primary-view,.music-lyrics-view,.music-control-button,.music-play-button,.music-queue-button,.music-range::-webkit-slider-thumb,.music-range::-moz-range-thumb,.music-queue-enter-active,.music-queue-leave-active{transition:none}}
</style>
