<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import { useMusicPalette } from '../../../composables/ui/useMusicPalette'

const props = defineProps<{
  articleId: string
  title: string
  artist?: string
  album?: string
  coverUrl?: string
  dominantColor?: string
}>()

const { t } = useI18n()
const coverFailed = ref(false)
const cover = computed(() => coverFailed.value ? '' : safeImageUrl(props.coverUrl))
const { style: paletteStyle } = useMusicPalette({
  seed: () => props.articleId,
  coverUrl: () => safeImageUrl(props.coverUrl),
  dominantColor: () => props.dominantColor
})

watch(() => props.coverUrl, () => {
  coverFailed.value = false
})
</script>

<template>
  <section
    data-testid="music-source-placeholder"
    class="music-source-placeholder-shell relative isolate min-h-[24rem] overflow-hidden rounded-[var(--md-sys-shape-extra-large)] border border-slate-200 bg-slate-900 text-white dark:border-slate-800"
    :style="paletteStyle"
  >
    <!-- 背景层：纯净平滑渐变 -->
    <div class="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(135deg,var(--music-bg-start)_0%,var(--music-bg-middle)_50%,var(--music-bg-end)_100%)]" />

    <div class="grid min-h-[24rem] gap-7 px-6 py-8 sm:px-9 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-center lg:px-12">
      <div class="relative mx-auto grid w-full max-w-[17rem] place-items-center">
        <div class="pointer-events-none absolute size-[106%] rounded-full border border-slate-200/60 dark:border-white/10" />
        <div data-testid="music-placeholder-record" class="relative aspect-square w-full overflow-hidden rounded-full bg-slate-950 ring-1 ring-black/10 dark:ring-white/15">
          <img v-if="cover" :src="cover" :alt="title" class="h-full w-full object-cover opacity-75" @error="coverFailed = true">
          <div v-else class="grid h-full place-items-center bg-[radial-gradient(circle,var(--music-accent-soft),var(--music-bg-end))]"><UIcon name="i-lucide-music" class="size-16 text-white/70" /></div>
          <div class="pointer-events-none absolute inset-0 rounded-full bg-[repeating-radial-gradient(circle,transparent_0,transparent_6px,rgba(255,255,255,0.05)_7px,transparent_8px)]" />
        </div>
        <button type="button" disabled :aria-label="t('music.player.play')" class="absolute grid size-16 cursor-not-allowed place-items-center rounded-full border border-white/20 bg-slate-950/45 text-white/65 shadow-sm"><UIcon name="i-lucide-play" class="size-6" /></button>
      </div>
      <div class="min-w-0 text-center lg:text-left" style="color:var(--music-foreground)">
        <span class="text-xs font-semibold uppercase tracking-[.18em]" style="color:var(--music-muted)">{{ t('music.source.status') }}</span>
        <h2 class="mt-2 truncate text-xl font-extrabold">{{ title }}</h2>
        <p v-if="artist || album" class="mt-1 truncate text-sm" style="color:var(--music-muted)">{{ [artist, album].filter(Boolean).join(' · ') }}</p>
        <p class="mt-4 max-w-lg text-sm leading-6" style="color:var(--music-muted)">{{ t('music.source.none') }}</p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.music-source-placeholder-shell {
  container-type: inline-size;
}
</style>
