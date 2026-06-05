<script setup lang="ts">
/**
 * 文学专属横版书卡：左封面 3:4 + 右四段堆叠（标题/简介/meta/tag）。
 * 给文学分区 1-3 列宽行用，能撑起 Medium 那种"信息丰满"的横版宽度；
 * 首页瀑布流的窄列（2 列）也用这张卡，封面固定 w-20 视觉上仍然稳。
 *
 * 封面失败时按 fallback 调色板兜底，与 [ReadingCard](./ReadingCard.vue) 共用一套灰调
 * 色卡——分区页和首页文学卡之间风格一致。
 */
import { computed, ref, watch } from 'vue'
import { safeUrl } from '../../../composables/ui/useSafeUrl'
import type { LiteratureBookData } from '../../../types/content'

const props = defineProps<{ data: LiteratureBookData }>()

const coverFailed = ref(false)
const avatarFailed = ref(false)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })
watch(() => props.data.avatarUrl, () => { avatarFailed.value = false })
const hasCover = computed(() => Boolean(props.data.coverUrl && !coverFailed.value))
const hasAvatar = computed(() => Boolean(props.data.avatarUrl && !avatarFailed.value))

// 与 [ReadingCard](./ReadingCard.vue) 同款灰调 fallback 调色板，保持系列内一致。
const FALLBACK_PALETTES: Array<{ from: string; to: string }> = [
  { from: '#e2e8f0', to: '#cbd5e1' },
  { from: '#e7e5e4', to: '#d6d3d1' },
  { from: '#dde7f0', to: '#bfd3e6' },
  { from: '#e8e1ec', to: '#cdbcd6' },
  { from: '#ecd9d4', to: '#d8b8b0' },
  { from: '#ddead4', to: '#bbd6ad' }
]
const fallbackBg = computed(() => {
  const idx = props.data.title.charCodeAt(0) % FALLBACK_PALETTES.length
  const p = FALLBACK_PALETTES[idx]!
  return `linear-gradient(135deg, ${p.from} 0%, ${p.to} 100%)`
})

const visibleTags = computed(() => props.data.tags.slice(0, 3))
</script>

<template>
  <article
    data-testid="literature-book-card"
    class="group flex gap-3 rounded-lg bg-white p-3 ring-1 ring-slate-100 transition hover:ring-blue-200 hover:shadow-sm dark:bg-slate-900 dark:ring-slate-800 dark:hover:ring-blue-900/50"
  >
    <!-- 封面：固定宽度 + 3:4 比例。书脊条 + 高光线对齐 [ReadingCard](./ReadingCard.vue)
         的"识别为书"装饰，让两个卡片明显是同一系列的两种排版 -->
    <div
      data-testid="literature-book-card-cover"
      class="relative aspect-[3/4] w-20 shrink-0 overflow-hidden rounded-md shadow-sm ring-1 ring-slate-900/10 sm:w-24 dark:ring-white/10"
      :style="hasCover ? undefined : { background: fallbackBg }"
    >
      <img
        v-if="hasCover"
        class="absolute inset-0 h-full w-full object-cover"
        :src="data.coverUrl!"
        :alt="data.title"
        loading="lazy"
        @error="coverFailed = true"
      >
      <div class="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-black/25 mix-blend-multiply dark:bg-black/40" />
      <div class="pointer-events-none absolute inset-y-0 right-0 w-px bg-white/30" />
    </div>

    <div class="flex min-w-0 flex-1 flex-col gap-1.5">
      <h2
        data-testid="literature-book-card-title"
        class="line-clamp-1 text-base font-bold text-slate-900 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400"
      >{{ data.title }}</h2>
      <p
        data-testid="literature-book-card-summary"
        class="line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400"
      >{{ data.summary }}</p>

      <!-- 阅读元数据条：作者（头像+名）/ 字数 / 估读 / 阅读量 / 点赞 -->
      <div
        data-testid="literature-book-card-meta"
        class="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400 dark:text-slate-500"
      >
        <span class="inline-flex min-w-0 items-center gap-1.5">
          <img
            v-if="hasAvatar"
            data-testid="literature-book-card-avatar"
            class="size-4 shrink-0 rounded-full object-cover"
            :src="safeUrl(data.avatarUrl)"
            :alt="data.author"
            loading="lazy"
            @error="avatarFailed = true"
          >
          <span
            v-else
            data-testid="literature-book-card-avatar-fallback"
            class="grid size-4 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
          >
            <UIcon name="i-lucide-user" class="size-2.5" />
          </span>
          <span class="truncate font-medium text-slate-600 dark:text-slate-300">{{ data.author }}</span>
        </span>
        <span aria-hidden="true">·</span>
        <span class="tabular-nums">{{ data.words }}</span>
        <template v-if="data.readingMinutes > 0">
          <span aria-hidden="true">·</span>
          <span class="inline-flex items-center gap-0.5">
            <UIcon name="i-lucide-clock-3" class="size-3" />
            <span class="tabular-nums">约 {{ data.readingMinutes }} 分钟</span>
          </span>
        </template>
        <span class="ml-auto inline-flex items-center gap-1">
          <UIcon name="i-lucide-eye" class="size-3" />
          <span class="tabular-nums">{{ data.views }}</span>
        </span>
        <span class="inline-flex items-center gap-1">
          <UIcon name="i-lucide-heart" class="size-3" />
          <span class="tabular-nums">{{ data.likes }}</span>
        </span>
      </div>

      <div
        v-if="visibleTags.length > 0"
        data-testid="literature-book-card-tags"
        class="flex flex-wrap items-center gap-1"
      >
        <span
          v-for="tag in visibleTags"
          :key="tag"
          class="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
        >{{ tag }}</span>
      </div>
    </div>
  </article>
</template>

