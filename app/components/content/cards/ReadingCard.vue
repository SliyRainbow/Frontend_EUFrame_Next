<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { ReadingCardData } from '../../../mocks/sample-content'

const props = defineProps<{ data: ReadingCardData }>()

const coverFailed = ref(false)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })

const hasCover = computed(() => Boolean(props.data.coverUrl && !coverFailed.value))

// 没封面时的 fallback 色卡——统一灰调 + 微点缀色，跟视频/图集卡的白底克制风格对齐，
// 不再用前一版 violet/rose/amber 那种高饱和"banner 色"，避免在瀑布流里抢戏。
const FALLBACK_PALETTES: Array<{ from: string; to: string }> = [
  { from: '#e2e8f0', to: '#cbd5e1' }, // slate
  { from: '#e7e5e4', to: '#d6d3d1' }, // stone
  { from: '#dde7f0', to: '#bfd3e6' }, // dusty blue
  { from: '#e8e1ec', to: '#cdbcd6' }, // dusty purple
  { from: '#ecd9d4', to: '#d8b8b0' }, // dusty rose
  { from: '#ddead4', to: '#bbd6ad' }  // dusty sage
]

const fallbackBg = computed(() => {
  const idx = props.data.title.charCodeAt(0) % FALLBACK_PALETTES.length
  const p = FALLBACK_PALETTES[idx]!
  return `linear-gradient(135deg, ${p.from} 0%, ${p.to} 100%)`
})
</script>

<template>
  <article
    data-testid="reading-card"
    class="group flex flex-col gap-2 rounded-xl bg-white p-2 ring-1 ring-slate-100 transition hover:ring-slate-200 dark:bg-slate-900 dark:ring-slate-800 dark:hover:ring-slate-700"
  >
    <!-- 封面区：让图片本身说话——不在封面上叠任何文字/装饰。
         三层装饰仅做"书"的形态识别：
         1. 左侧 3px 暗色书脊条（保留 testid，type-tag 作用）
         2. 右侧 1px 高光线（模拟书页切面，让卡看着像合上的书而不是矩形图片）
         3. 整体 ring + shadow-sm 描边 -->
    <div
      data-testid="reading-card-cover"
      class="relative aspect-[3/4] w-full overflow-hidden rounded-md bg-slate-100 shadow-sm ring-1 ring-slate-900/10 dark:bg-slate-800 dark:ring-white/10"
      :style="hasCover ? undefined : { background: fallbackBg }"
    >
      <img
        v-if="hasCover"
        data-testid="reading-card-cover-image"
        class="absolute inset-0 h-full w-full object-cover"
        :src="data.coverUrl!"
        :alt="data.title"
        loading="lazy"
        @error="coverFailed = true"
      >
      <!-- 书脊：窄 3px，半透明黑叠在封面左侧，让真实封面颜色仍然透出来一点 -->
      <div
        data-testid="reading-card-spine"
        class="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-black/25 mix-blend-multiply dark:bg-black/40"
      />
      <!-- 书页右切面高光：1px 白线，让封面右缘有"翻页厚度"的细节 -->
      <div class="pointer-events-none absolute inset-y-0 right-0 w-px bg-white/30" />
    </div>
    <div class="flex min-w-0 flex-col gap-1 px-1">
      <h2
        data-testid="reading-card-title"
        class="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400"
      >
        {{ data.title }}
      </h2>
      <!-- summary 在 6 列网格里宽度太窄会被切成 2-3 个字，反而干扰信息层级；
           保留在 DOM 里供详情/搜索页等更宽场景，但视觉上 line-clamp-1 + 灰阶弱化。 -->
      <p
        data-testid="reading-card-summary"
        class="line-clamp-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400"
      >
        {{ data.summary }}
      </p>
      <p data-testid="reading-card-meta" class="truncate text-[11px] text-slate-400 dark:text-slate-500">
        {{ data.author }} · {{ data.words }} · {{ data.ago }}
      </p>
      <div class="flex flex-wrap items-center gap-1">
        <span
          v-for="tag in data.tags"
          :key="tag"
          data-testid="reading-card-tag"
          class="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
        >{{ tag }}</span>
      </div>
    </div>
  </article>
</template>
