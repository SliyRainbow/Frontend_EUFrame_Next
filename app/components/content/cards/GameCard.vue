<script setup lang="ts">
/**
 * 游戏分区专属卡（不要复用 [VisualCard](./VisualCard.vue)——后者还在首页/搜索用，
 * 给它加引擎徽章会污染那些场景）。
 *
 * 设计参考：TapTap 列表卡（封面 + 评分/标签 + 一句话推荐）+ itch.io（引擎/类型徽章）。
 * 信息层级：
 *   1. 封面（aspect-ratio 占位锁住高度，瀑布流不抖）
 *   2. 引擎徽章右上 absolute——同人/独立游戏分区，引擎本身就是社交信号
 *   3. 封底渐变 + 标题悬浮：把"作品名"和"截图"贴在一起，避免标题在白底上又一行
 *   4. 简介 + tag 条 + meta（views/likes）三段堆叠
 */
import { computed, ref, watch } from 'vue'
import type { GameCardData } from '../../../types/content'

const props = defineProps<{ data: GameCardData }>()

const ratioClass = computed(() => {
  switch (props.data.ratio) {
    case '16:9': return 'aspect-video'
    case '1:1':  return 'aspect-square'
    case '4:5':  return 'aspect-[4/5]'
  }
})

const coverFailed = ref(false)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })
const hasCover = computed(() => Boolean(props.data.coverUrl && !coverFailed.value))

const gradient = computed(() => {
  const h = props.data.thumbHue
  return `linear-gradient(135deg, hsl(${h} 70% 60%) 0%, hsl(${(h + 40) % 360} 65% 40%) 100%)`
})

// tag 截断：超 3 个就只渲染前 3，再加一个 "+N" 徽章——卡片宽度有限，
// 4 个以上 tag 会换行把卡撑高，瀑布流跟着抖。
const visibleTags = computed(() => props.data.tags.slice(0, 3))
const remainingTags = computed(() => Math.max(0, props.data.tags.length - 3))
</script>

<template>
  <article
    data-testid="game-card"
    class="group mb-3 break-inside-avoid overflow-hidden rounded-lg bg-white ring-1 ring-slate-100 transition hover:ring-blue-200 dark:bg-slate-900 dark:ring-slate-800 dark:hover:ring-blue-900/50"
  >
    <div
      :class="[ratioClass, 'relative w-full overflow-hidden']"
      :style="hasCover ? undefined : { background: gradient }"
    >
      <img
        v-if="hasCover"
        data-testid="game-card-cover"
        class="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
        :src="data.coverUrl!"
        :alt="data.title"
        loading="lazy"
        @error="coverFailed = true"
      >
      <!-- 引擎徽章：黑色半透明胶囊，右上角浮在封面上。
           缺 engine 时不渲染——避免出现"未知引擎"这种占位语 -->
      <span
        v-if="data.engine"
        data-testid="game-card-engine"
        class="absolute right-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white backdrop-blur-sm"
      >{{ data.engine }}</span>
      <!-- 封底渐变 + 悬浮标题：让标题"附着"在封面上 -->
      <div class="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent p-3">
        <h2
          data-testid="game-card-title"
          class="line-clamp-2 text-sm font-bold leading-snug text-white drop-shadow"
        >{{ data.title }}</h2>
      </div>
    </div>
    <div class="space-y-2 p-3">
      <p
        data-testid="game-card-summary"
        class="line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300"
      >{{ data.summary }}</p>
      <div
        v-if="visibleTags.length > 0"
        data-testid="game-card-tags"
        class="flex flex-wrap items-center gap-1"
      >
        <span
          v-for="tag in visibleTags"
          :key="tag"
          class="rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
        >{{ tag }}</span>
        <span
          v-if="remainingTags > 0"
          class="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400"
        >+{{ remainingTags }}</span>
      </div>
      <div
        data-testid="game-card-meta"
        class="flex items-center gap-3 pt-1 text-[11px] text-slate-400 dark:text-slate-500"
      >
        <span class="truncate text-slate-500 dark:text-slate-400">{{ data.author }}</span>
        <span aria-hidden="true">·</span>
        <span class="text-slate-400 dark:text-slate-500">{{ data.ago }}</span>
        <span class="ml-auto inline-flex items-center gap-1">
          <UIcon name="i-lucide-eye" class="size-3" />
          <span class="tabular-nums">{{ data.views }}</span>
        </span>
        <span class="inline-flex items-center gap-1">
          <UIcon name="i-lucide-heart" class="size-3" />
          <span class="tabular-nums">{{ data.likes }}</span>
        </span>
      </div>
    </div>
  </article>
</template>
