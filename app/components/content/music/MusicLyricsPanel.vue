<script setup lang="ts">
/**
 * 音乐歌词展示与同步滚动面板组件。
 *
 * 支持 LRC 时间轴同步歌词与纯文本静态歌词两种模式：
 * - 同步歌词随播放进度高亮当前句并居中滚动，点击任意句可触发定点跳转；用户手动滚动时暂停自动跟随并展示复位按钮；
 * - 静态歌词按行排版展示；无歌词内容时回退展示纯音乐占位提示；远程歌词资源按受限大小与超时策略异步拉取。
 * 容器高度由父级布局约束，`size="large"` 变体用于全屏沉浸播放层的大字号排版。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import type { MusicLyricsSource } from '../../../types/music'
import { findCurrentLyricIndex, parseMusicLyrics, type MusicLyricLine } from '../../../features/content/model/musicLyrics'
import { useMusicLyrics } from '../../../composables/music/useMusicLyrics'
import { prefersReducedMotion } from '../../../composables/ui/useReducedMotion'

const props = withDefaults(defineProps<{
  trackId: string
  source: MusicLyricsSource | null
  currentTime: number
  size?: 'regular' | 'large'
}>(), { size: 'regular' })

const emit = defineEmits<{ (e: 'seek', seconds: number): void }>()
const { t } = useI18n()
const { loading, error, content: remoteContent, load } = useMusicLyrics(() => props.trackId, () => props.source)
const following = ref(true)
const scroller = ref<HTMLElement | null>(null)
const lineElements: HTMLElement[] = []
let manualTimer: ReturnType<typeof setTimeout> | null = null
let resizeObserver: ResizeObserver | null = null

const parsed = computed(() => (props.source ? parseMusicLyrics(props.source, props.source.content ?? remoteContent.value) : { mode: 'plain' as const, lines: [] }))
const activeIndex = computed(() => (parsed.value.mode === 'synced' ? findCurrentLyricIndex(parsed.value.lines, props.currentTime * 1000) : -1))

function lineRef(element: unknown, index: number) {
  if (element instanceof HTMLElement) lineElements[index] = element
}

function scrollToCurrent(force = false, instant = false) {
  if (activeIndex.value < 0 || (!following.value && !force)) return
  const container = scroller.value
  const line = lineElements[activeIndex.value]
  if (!container || !line || container.clientHeight <= 0) return
  const reduced = instant || prefersReducedMotion()
  container.scrollTo({ top: Math.max(0, line.offsetTop - container.clientHeight / 2 + line.clientHeight / 2), behavior: reduced ? 'auto' : 'smooth' })
}

/** 用户主动滚动歌词视口时暂停自动跟随，待点击复位按钮后恢复同步居中。 */
function pauseFollowing() {
  if (manualTimer) clearTimeout(manualTimer)
  manualTimer = setTimeout(() => { following.value = false }, 120)
}

function resumeFollowing() {
  following.value = true
  void nextTick(() => scrollToCurrent(true))
}

function seek(line: MusicLyricLine) {
  if (line.timeMs !== null) emit('seek', line.timeMs / 1000)
}

watch(() => [props.trackId, props.source], () => {
  lineElements.length = 0
  following.value = true
  void nextTick(() => scrollToCurrent(true, true))
}, { immediate: true, deep: true })
watch(scroller, (element) => {
  resizeObserver?.disconnect()
  resizeObserver = null
  if (!element || typeof ResizeObserver === 'undefined') return
  resizeObserver = new ResizeObserver(() => {
    if (following.value && element.clientHeight > 0) scrollToCurrent(true, true)
  })
  resizeObserver.observe(element)
})
watch(activeIndex, () => void nextTick(() => scrollToCurrent()))
onMounted(() => void nextTick(() => scrollToCurrent(true, true)))
onBeforeUnmount(() => {
  if (manualTimer) clearTimeout(manualTimer)
  resizeObserver?.disconnect()
  resizeObserver = null
})
</script>

<template>
  <section data-testid="music-lyrics-panel" class="music-lyrics" :class="`music-lyrics--${size}`">
    <p v-if="loading" class="music-lyrics__state">
      <UIcon name="i-mdi-loading" class="size-5 animate-spin motion-reduce:animate-none" />
      {{ t('music.lyrics.loading') }}
    </p>
    <div v-else-if="error" data-testid="music-lyrics-error" class="music-lyrics__state">
      <span>{{ t(error === 'too-large' ? 'music.lyrics.tooLarge' : 'music.lyrics.loadFailed') }}</span>
      <md-text-button v-if="error !== 'too-large'" @click="load">
        {{ t('music.lyrics.retry') }}
      </md-text-button>
    </div>
    <p v-else-if="!parsed.lines.length" data-testid="music-lyrics-empty" class="music-lyrics__state music-lyrics__state--empty">
      <UIcon name="i-lucide-music" class="music-lyrics__empty-icon shrink-0" />
      <span>{{ t('music.lyrics.instrumental') }}</span>
    </p>
    <div
      v-else
      ref="scroller"
      data-testid="music-lyrics-scroller"
      class="music-lyrics__scroller"
      @wheel.passive="pauseFollowing"
      @touchmove.passive="pauseFollowing"
    >
      <template v-if="parsed.mode === 'synced'">
        <button
          v-for="(line, index) in parsed.lines"
          :key="line.id"
          :ref="element => lineRef(element, index)"
          type="button"
          class="music-lyrics__line"
          :class="{
            'is-active': index === activeIndex,
            'is-past': activeIndex >= 0 && index < activeIndex,
            'is-credit': Boolean(line.credit),
            'is-interlude': Boolean(line.interlude)
          }"
          :aria-current="index === activeIndex ? 'true' : undefined"
          :aria-label="line.interlude ? t('music.lyrics.instrumental') : undefined"
          @click="seek(line)"
        >
          <span v-if="line.interlude" class="music-lyrics__interlude" aria-hidden="true">
            <i /><i /><i />
          </span>
          <template v-else>
            {{ line.text || '…' }}
          </template>
        </button>
      </template>
      <template v-else>
        <p v-for="line in parsed.lines" :key="line.id" class="music-lyrics__line">
          {{ line.text }}
        </p>
      </template>
    </div>
    <md-filled-tonal-button
      v-if="parsed.mode === 'synced' && !following && activeIndex >= 0"
      data-testid="music-lyrics-back-current"
      class="music-lyrics__back"
      @click="resumeFollowing"
    >
      {{ t('music.lyrics.backToCurrent') }}
    </md-filled-tonal-button>
  </section>
</template>

<style scoped>
.music-lyrics {
  --music-lyrics-fade-top: 17%;
  --music-lyrics-fade-bottom: 84%;
  position: relative;
  height: 100%;
  min-height: 0;
}
.music-lyrics--large {
  --music-lyrics-fade-top: 12%;
  --music-lyrics-fade-bottom: 88%;
}
.music-lyrics__state {
  display: flex;
  height: 100%;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.875rem;
}
.music-lyrics__state--empty {
  justify-content: center;
  gap: 0.625rem;
  color: var(--md-sys-color-on-surface-variant);
  opacity: 0.88;
  font-size: 1.0625rem;
  font-weight: 700;
  letter-spacing: 0.02em;
}
.music-lyrics__empty-icon {
  width: 1.25rem;
  height: 1.25rem;
  color: var(--md-sys-color-primary);
}
.music-lyrics--large .music-lyrics__state--empty {
  font-size: 1.25rem;
}
.music-lyrics--large .music-lyrics__empty-icon {
  width: 1.5rem;
  height: 1.5rem;
}
.music-lyrics__scroller {
  height: 100%;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
  margin-inline-start: var(--music-lyrics-scroller-offset, -0.5rem);
  padding-block: 0.875rem 1rem;
  padding-inline: 0 var(--music-lyrics-scroller-pad-end, 0.5rem);
  mask-image: linear-gradient(
    to bottom,
    transparent 0%,
    #000 var(--music-lyrics-fade-top),
    #000 var(--music-lyrics-fade-bottom),
    transparent 100%
  );
}
.music-lyrics--large .music-lyrics__scroller {
  margin-inline-start: 0;
  padding-block: 4rem;
  padding-inline-end: 1rem;
}
.music-lyrics__scroller::-webkit-scrollbar { display: none; }
.music-lyrics__line {
  display: block;
  width: fit-content;
  max-width: 94%;
  margin-block: 0.125rem;
  margin-inline: var(--music-lyrics-margin-inline, 0);
  padding: 0.25rem 0.5rem;
  border-radius: var(--md-sys-shape-small, 8px);
  color: var(--md-sys-color-on-surface-variant);
  opacity: 0.56;
  font-size: 0.9375rem;
  font-weight: 500;
  line-height: 1.625rem;
  text-align: var(--music-lyrics-align, start);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  transform-origin: var(--music-lyrics-origin, left center);
  transition:
    color 220ms ease,
    opacity 220ms ease,
    background-color 180ms ease,
    transform 260ms var(--md-motion-emphasized);
}
.music-lyrics__line.is-past { opacity: 0.38; }
.music-lyrics__line.is-credit {
  font-size: 0.8125rem;
  line-height: 1.375rem;
  letter-spacing: 0.01em;
  opacity: 0.5;
}
button.music-lyrics__line:hover {
  opacity: 0.92;
  color: var(--md-sys-color-on-surface);
  background: color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent);
}
button.music-lyrics__line:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: -2px;
}
.music-lyrics__line.is-active {
  opacity: 1;
  color: var(--md-sys-color-primary);
  font-weight: 700;
}
.music-lyrics__line.is-credit.is-active {
  opacity: 0.86;
  color: var(--md-sys-color-on-surface);
  font-weight: 600;
}
.music-lyrics__line.is-interlude {
  padding-block: 0.375rem;
  transform: none;
}
.music-lyrics__interlude {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
}
.music-lyrics__interlude i {
  display: block;
  width: 0.375rem;
  height: 0.375rem;
  border-radius: 9999px;
  background: currentColor;
  opacity: 0.65;
}
.music-lyrics__line.is-interlude.is-active .music-lyrics__interlude i {
  opacity: 0.95;
}
.music-lyrics--large .music-lyrics__line {
  margin-block: 0.25rem;
  padding: 0.375rem 0.625rem;
  border-radius: var(--md-sys-shape-medium, 12px);
  font-size: 1.25rem;
  line-height: 2rem;
}
.music-lyrics--large .music-lyrics__line.is-credit {
  font-size: 0.9375rem;
  line-height: 1.5rem;
}
.music-lyrics--large .music-lyrics__line.is-active:not(.is-credit):not(.is-interlude) {
  transform: scale(1.05);
}
.music-lyrics--large .music-lyrics__interlude i {
  width: 0.5rem;
  height: 0.5rem;
}
.music-lyrics__back {
  position: absolute;
  bottom: 0.5rem;
  left: 50%;
  transform: translateX(-50%);
  --md-filled-tonal-button-container-height: 32px;
}
@media (prefers-reduced-motion: reduce) {
  .music-lyrics__line { transition: none; }
}
</style>
