<script setup lang="ts">
/**
 * 歌词：同步歌词随播放高亮当前一句并滚到中间，点一句跳到那里；手动滚动后暂停跟随，给一个「回到当前歌词」。
 * 静态歌词按行显示；没有歌词时写「纯音乐」。歌词文件放在别处时按地址取（有大小与超时限制）。
 * 高度由使用处给；large 是全屏播放用的大字号。
 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from '#imports'
import type { MusicLyricsSource } from '../../../types/music'
import { fetchMusicLyrics, findCurrentLyricIndex, parseMusicLyrics, type MusicLyricLine } from '../../../utils/music-lyrics'

const props = withDefaults(defineProps<{
  trackId: string
  source: MusicLyricsSource | null
  currentTime: number
  size?: 'regular' | 'large'
}>(), { size: 'regular' })

const emit = defineEmits<{ (e: 'seek', seconds: number): void }>()
const { t } = useI18n()
const loading = ref(false)
const error = ref(false)
const remoteContent = ref('')
const following = ref(true)
const scroller = ref<HTMLElement | null>(null)
const lineElements: HTMLElement[] = []
let request = 0
let manualTimer: ReturnType<typeof setTimeout> | null = null

const parsed = computed(() => (props.source ? parseMusicLyrics(props.source, props.source.content ?? remoteContent.value) : { mode: 'plain' as const, lines: [] }))
const activeIndex = computed(() => (parsed.value.mode === 'synced' ? findCurrentLyricIndex(parsed.value.lines, props.currentTime * 1000) : -1))

async function load() {
  const current = ++request
  remoteContent.value = ''
  error.value = false
  if (!props.source?.url || props.source.content) return
  loading.value = true
  try {
    const text = await fetchMusicLyrics(props.source.url)
    if (current === request) remoteContent.value = text
  } catch {
    if (current === request) error.value = true
  } finally {
    if (current === request) loading.value = false
  }
}

function lineRef(element: unknown, index: number) {
  if (element instanceof HTMLElement) lineElements[index] = element
}

function scrollToCurrent(force = false) {
  if (activeIndex.value < 0 || (!following.value && !force)) return
  const container = scroller.value
  const line = lineElements[activeIndex.value]
  if (!container || !line) return
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  container.scrollTo({ top: Math.max(0, line.offsetTop - container.clientHeight / 2 + line.clientHeight / 2), behavior: reduced ? 'auto' : 'smooth' })
}

/** 用户自己滚歌词时不再自动跟随，直到点「回到当前歌词」 */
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
  void load()
}, { immediate: true, deep: true })
watch(activeIndex, () => void nextTick(() => scrollToCurrent()))
onBeforeUnmount(() => {
  request += 1
  if (manualTimer) clearTimeout(manualTimer)
})
</script>

<template>
  <section data-testid="music-lyrics-panel" class="music-lyrics" :class="`music-lyrics--${size}`">
    <p v-if="loading" class="music-lyrics__state">
      <UIcon name="i-mdi-loading" class="size-5 animate-spin motion-reduce:animate-none" />
      {{ t('music.lyrics.loading') }}
    </p>
    <div v-else-if="error" data-testid="music-lyrics-error" class="music-lyrics__state">
      <span>{{ t('music.lyrics.loadFailed') }}</span>
      <md-text-button @click="load">{{ t('music.lyrics.retry') }}</md-text-button>
    </div>
    <p v-else-if="!parsed.lines.length" data-testid="music-lyrics-empty" class="music-lyrics__state">{{ t('music.lyrics.instrumental') }}</p>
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
          :class="{ 'is-active': index === activeIndex }"
          :aria-current="index === activeIndex ? 'true' : undefined"
          @click="seek(line)"
        >
          {{ line.text || '…' }}
        </button>
      </template>
      <template v-else>
        <p v-for="line in parsed.lines" :key="line.id" class="music-lyrics__line">{{ line.text }}</p>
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
.music-lyrics { position: relative; height: 100%; min-height: 0; }
.music-lyrics__state {
  display: flex;
  height: 100%;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.875rem;
}
.music-lyrics__scroller {
  height: 100%;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
  padding-block: 0.5rem;
  mask-image: linear-gradient(to bottom, transparent, #000 16%, #000 84%, transparent);
}
.music-lyrics__scroller::-webkit-scrollbar { display: none; }
.music-lyrics__line {
  display: block;
  width: 100%;
  padding: 0.125rem 0.5rem;
  border-radius: var(--md-sys-shape-small, 8px);
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.9375rem;
  line-height: 1.75rem;
  min-height: 1.75rem;
  text-align: start;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  transition: color 0.2s, background-color 0.2s;
}
button.music-lyrics__line:hover { color: var(--md-sys-color-on-surface); background: color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent); }
button.music-lyrics__line:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: -2px; }
.music-lyrics__line.is-active { color: var(--md-sys-color-primary); font-weight: 700; }
.music-lyrics--large .music-lyrics__line { min-height: 2.5rem; font-size: 1.25rem; line-height: 2.5rem; padding-inline: 0.75rem; }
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
