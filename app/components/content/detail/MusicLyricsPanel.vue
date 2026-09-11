<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from '#imports'
import type { MusicLyricsSource } from '../../../types/music'
import { fetchMusicLyrics, findCurrentLyricIndex, parseMusicLyrics, type MusicLyricLine } from '../../../utils/music-lyrics'

const props = withDefaults(defineProps<{
  trackId: string
  source: MusicLyricsSource | null
  currentTime: number
  variant?: 'standalone' | 'immersive'
}>(), { variant: 'standalone' })

const emit = defineEmits<{ (e: 'seek', value: number): void }>()
const { t } = useI18n()
const open = ref(true)
const loading = ref(false)
const error = ref(false)
const remoteContent = ref('')
const followPlayback = ref(true)
const scroller = ref<HTMLElement | null>(null)
const lineElements = ref<HTMLElement[]>([])
let request = 0
let manualTimer: ReturnType<typeof setTimeout> | null = null

const content = computed(() => props.source?.content ?? remoteContent.value)
const parsed = computed(() => props.source ? parseMusicLyrics(props.source, content.value) : { mode: 'plain' as const, lines: [] })
const activeIndex = computed(() => parsed.value.mode === 'synced' ? findCurrentLyricIndex(parsed.value.lines, props.currentTime * 1000) : -1)
const currentPreview = computed(() => activeIndex.value >= 0 ? parsed.value.lines[activeIndex.value]?.text : parsed.value.lines.find(line => line.text)?.text)

async function load() {
  const currentRequest = ++request
  remoteContent.value = ''
  error.value = false
  if (!props.source?.url || props.source.content) return
  loading.value = true
  try {
    const text = await fetchMusicLyrics(props.source.url)
    if (currentRequest === request) remoteContent.value = text
  } catch {
    if (currentRequest === request) error.value = true
  } finally {
    if (currentRequest === request) loading.value = false
  }
}

function lineRef(element: unknown, index: number) {
  if (element instanceof HTMLElement) lineElements.value[index] = element
}

function scrollToCurrent(force = false) {
  if (!open.value || activeIndex.value < 0 || (!followPlayback.value && !force)) return
  const container = scroller.value, line = lineElements.value[activeIndex.value]
  if (!container || !line) return
  const top = line.offsetTop - container.clientHeight * 0.42 + line.clientHeight / 2
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  container.scrollTo({ top: Math.max(0, top), behavior: reduced ? 'auto' : 'smooth' })
}

function pauseFollowing() {
  if (manualTimer) clearTimeout(manualTimer)
  manualTimer = setTimeout(() => { followPlayback.value = false }, 120)
}

function resumeFollowing() {
  followPlayback.value = true
  void nextTick(() => scrollToCurrent(true))
}

function seek(line: MusicLyricLine) {
  if (line.timeMs !== null) emit('seek', line.timeMs / 1000)
}

watch(() => [props.trackId, props.source], () => {
  lineElements.value = []
  followPlayback.value = true
  void load()
}, { immediate: true, deep: true })
watch(activeIndex, () => void nextTick(() => scrollToCurrent()))
watch(open, value => { if (value) void nextTick(() => scrollToCurrent(true)) })
onBeforeUnmount(() => { request += 1; if (manualTimer) clearTimeout(manualTimer) })
</script>

<template>
  <section
    data-testid="music-lyrics-panel"
    class="overflow-hidden"
    :class="variant === 'immersive' ? 'h-full text-white' : 'rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900'"
  >
    <header v-if="variant === 'standalone'" class="flex min-h-14 items-center justify-between gap-3 px-5">
      <h2 class="font-bold text-slate-900 dark:text-slate-100">{{ t('music.lyrics.title') }}</h2>
      <button
        type="button"
        data-testid="music-lyrics-toggle"
        class="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-slate-500 hover:bg-slate-100 hover:text-blue-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-400"
        :aria-expanded="open"
        aria-controls="music-lyrics-content"
        @click="open = !open"
      >
        {{ open ? t('music.lyrics.collapse') : t('music.lyrics.expand') }}
        <UIcon name="i-lucide-chevron-down" class="transition-transform motion-reduce:transition-none" :class="open ? 'rotate-180' : ''" />
      </button>
    </header>

    <p
      v-if="variant === 'standalone' && !open && currentPreview"
      data-testid="music-lyrics-preview"
      class="truncate border-t border-slate-100 px-5 py-3 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400"
    >
      {{ currentPreview }}
    </p>

    <Transition name="lyrics-panel">
      <div
        v-if="variant === 'immersive' || open"
        id="music-lyrics-content"
        class="relative h-full"
        :class="variant === 'standalone' ? 'border-t border-slate-100 dark:border-slate-800' : ''"
      >
        <!-- 加载中 -->
        <div
          v-if="loading"
          class="grid h-full min-h-48 place-items-center text-sm"
          :class="variant === 'immersive' ? 'text-white/60' : 'text-slate-400'"
        >
          <div class="flex flex-col items-center gap-2">
            <UIcon name="i-lucide-loader-2" class="size-6 animate-spin" />
            <span>{{ t('music.lyrics.loading') }}</span>
          </div>
        </div>

        <!-- 加载失败 -->
        <div
          v-else-if="error"
          data-testid="music-lyrics-error"
          class="grid h-full min-h-48 place-items-center px-5 text-center text-sm"
          :class="variant === 'immersive' ? 'text-white/60' : 'text-slate-400'"
        >
          <div>
            <p>{{ t('music.lyrics.loadFailed') }}</p>
            <button
              type="button"
              class="mt-3 font-semibold focus-visible:outline focus-visible:outline-2"
              :class="variant === 'immersive' ? 'text-white hover:text-white/80 focus-visible:outline-white' : 'text-blue-600 hover:text-blue-700 focus-visible:outline-blue-500 dark:text-blue-400'"
              @click="load"
            >
              {{ t('music.lyrics.retry') }}
            </button>
          </div>
        </div>

        <!-- 纯音乐缺省状态（简洁现代排版） -->
        <div
          v-else-if="!parsed.lines.length"
          data-testid="music-lyrics-empty"
          class="grid h-full min-h-48 place-items-center px-5 py-6 text-center"
          :class="variant === 'immersive' ? 'text-white' : 'text-slate-600 dark:text-slate-300'"
        >
          <p class="text-base font-bold tracking-widest sm:text-lg opacity-90 select-none">
            {{ t('music.lyrics.instrumental') }}
          </p>
        </div>

        <!-- 歌词滚动视区 -->
        <div
          v-else
          ref="scroller"
          data-testid="music-lyrics-scroller"
          class="music-lyrics-scroller h-full max-h-64 overflow-y-auto overscroll-contain px-5 py-6 text-center [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          @wheel.passive="pauseFollowing"
          @touchmove.passive="pauseFollowing"
        >
          <button
            v-for="(line, index) in parsed.lines"
            :key="line.id"
            :ref="element => lineRef(element, index)"
            type="button"
            class="music-lyric-line block min-h-9 w-full whitespace-pre-wrap break-words px-3 py-1.5 text-sm leading-7 transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 motion-reduce:transition-none"
            :class="variant === 'immersive'
              ? (index === activeIndex ? 'is-active scale-105 font-extrabold text-white drop-shadow-[0_0_14px_rgba(255,255,255,0.5)]' : 'text-white/45 hover:text-white/80')
              : (index === activeIndex ? 'is-active scale-105 font-bold text-blue-600 dark:text-blue-300' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200')"
            :aria-current="index === activeIndex ? 'true' : undefined"
            :disabled="line.timeMs === null"
            @click.stop="seek(line)"
          >
            {{ line.text || ' ' }}
          </button>
        </div>

        <!-- 回到当前行浮动按钮 -->
        <Transition name="fade">
          <button
            v-if="parsed.mode === 'synced' && !followPlayback && activeIndex >= 0"
            type="button"
            data-testid="music-lyrics-back-current"
            class="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-white/20 bg-slate-950/85 px-4 py-1.5 text-xs font-semibold text-white shadow-xl backdrop-blur-md transition hover:bg-slate-900 hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
            @click.stop="resumeFollowing"
          >
            <UIcon name="i-lucide-arrow-down" class="mr-1 inline-block size-3.5" />
            {{ t('music.lyrics.backToCurrent') }}
          </button>
        </Transition>
      </div>
    </Transition>
  </section>
</template>

<style scoped>
.music-lyrics-scroller {
  mask-image: linear-gradient(
    to bottom,
    transparent 0%,
    black 16%,
    black 84%,
    transparent 100%
  );
  -webkit-mask-image: linear-gradient(
    to bottom,
    transparent 0%,
    black 16%,
    black 84%,
    transparent 100%
  );
}

.music-lyric-line {
  transform-origin: center center;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translate(-50%, 6px);
}

.lyrics-panel-enter-active,
.lyrics-panel-leave-active {
  transition: opacity 0.18s, transform 0.18s;
}

.lyrics-panel-enter-from,
.lyrics-panel-leave-to {
  opacity: 0;
  transform: translateY(-0.25rem);
}

@media (prefers-reduced-motion: reduce) {
  .lyrics-panel-enter-active,
  .lyrics-panel-leave-active,
  .fade-enter-active,
  .fade-leave-active {
    transition: none;
  }
}
</style>
