<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import { useMusicPalette } from '../../../composables/ui/useMusicPalette'

const props = defineProps<{ articleId: string; title: string; artist?: string; album?: string; coverUrl?: string; dominantColor?: string }>()
const { t } = useI18n()
const coverFailed = ref(false)
const cover = computed(() => coverFailed.value ? '' : safeImageUrl(props.coverUrl))
const { style: paletteStyle } = useMusicPalette({ seed: () => props.articleId, coverUrl: () => safeImageUrl(props.coverUrl), dominantColor: () => props.dominantColor })
watch(() => props.coverUrl, () => { coverFailed.value = false })
</script>

<template>
  <section data-testid="music-source-placeholder" class="relative isolate min-h-[24rem] overflow-hidden rounded-[var(--md-sys-shape-extra-large)] shadow-lg shadow-slate-300/25 ring-1 ring-white/10 dark:shadow-black/25" :style="paletteStyle">
    <div class="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_16%_18%,var(--music-accent-soft),transparent_34%),radial-gradient(circle_at_86%_80%,var(--music-accent-soft),transparent_38%),linear-gradient(135deg,var(--music-bg-start)_0%,var(--music-bg-middle)_52%,var(--music-bg-end)_100%)]" />
    <div class="grid min-h-[24rem] gap-7 px-6 py-8 sm:px-9 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-center lg:px-12">
      <div class="relative mx-auto grid w-full max-w-[17rem] place-items-center">
        <div class="absolute size-[106%] rounded-full border border-white/15" />
        <div data-testid="music-placeholder-record" class="relative aspect-square w-full overflow-hidden rounded-full bg-slate-950 shadow-2xl ring-1 ring-white/25">
          <img v-if="cover" :src="cover" :alt="title" class="h-full w-full object-cover opacity-75" @error="coverFailed = true">
          <div v-else class="grid h-full place-items-center bg-[radial-gradient(circle,var(--music-accent-soft),var(--music-bg-end))]"><UIcon name="i-lucide-music" class="size-16 text-white/70" /></div>
          <div class="absolute inset-0 rounded-full bg-[repeating-radial-gradient(circle,transparent_0,transparent_8px,rgb(255_255_255/.08)_9px,transparent_10px)]" />
        </div>
        <button type="button" disabled :aria-label="t('music.player.play')" class="absolute grid size-16 cursor-not-allowed place-items-center rounded-full border border-white/20 bg-slate-950/35 text-white/65 shadow-xl backdrop-blur-md"><UIcon name="i-lucide-play" class="size-6" /></button>
      </div>
      <div class="min-w-0 text-center lg:text-left" style="color:var(--music-foreground)">
        <span class="text-xs font-semibold uppercase tracking-[.18em]" style="color:var(--music-muted)">{{ t('music.source.status') }}</span>
        <h2 class="mt-2 truncate text-xl font-extrabold">{{ title }}</h2>
        <p v-if="artist || album" class="mt-1 truncate text-sm" style="color:var(--music-muted)">{{ [artist, album].filter(Boolean).join(' · ') }}</p>
        <p class="mt-4 max-w-lg text-sm" style="color:var(--music-muted)">{{ t('music.source.none') }}</p>
      </div>
    </div>
  </section>
</template>
