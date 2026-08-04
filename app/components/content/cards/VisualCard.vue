<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { VisualCardData } from '../../../types/content-cards'

const props = defineProps<{ data: VisualCardData }>()

const ratioClass = computed(() => {
  switch (props.data.ratio) {
    case '16:9': return 'aspect-video'
    case '1:1':  return 'aspect-square'
    case '4:5':  return 'aspect-[4/5]'
    default: return 'aspect-video'
  }
})

// 图片加载失败时回落到渐变色块——picsum.photos 偶尔抽风、CDN 临时挂掉时
// 仍能保留卡片骨形，不会出现空白裂缝。
const coverFailed = ref(false)
const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
watch(coverUrl, () => { coverFailed.value = false })

const hasCover = computed(() => Boolean(coverUrl.value && !coverFailed.value))

const gradient = computed(() => {
  const h = props.data.thumbHue
  return `linear-gradient(135deg, hsl(${h} 70% 78%) 0%, hsl(${(h + 30) % 360} 70% 88%) 100%)`
})
</script>

<template>
  <article class="md3-card mb-3 break-inside-avoid overflow-hidden rounded-[var(--md-sys-shape-extra-large)] border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
    <div
      data-testid="visual-card-thumb"
      :class="[ratioClass, 'relative w-full overflow-hidden']"
      :style="hasCover ? undefined : { background: gradient }"
    >
      <img
        v-if="hasCover"
        data-testid="visual-card-cover"
        class="absolute inset-0 h-full w-full object-cover"
        :src="coverUrl"
        :alt="data.title"
        loading="lazy"
        @error="coverFailed = true"
      >
    </div>
    <div class="space-y-1 p-3">
      <h2 data-testid="visual-card-title" class="line-clamp-1 text-sm font-bold text-slate-900 dark:text-slate-100">
        {{ data.title }}
      </h2>
      <p data-testid="visual-card-meta" class="text-xs text-slate-400">
        {{ data.author }} · {{ data.ago }}
      </p>
    </div>
  </article>
</template>
