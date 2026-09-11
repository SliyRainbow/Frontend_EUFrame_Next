<script setup lang="ts">
/**
 * 文学专属横版书卡（现代化重构）：
 *   - 左侧开本封面（3:4 比例）：告别伪拟物书脊黑白条，改用真实自然景深微阴影 + 悬浮抬升（Lift effect）；
 *     缺封面时以轻雅的淡彩质感书衣（Book-Jacket）排版呈现，优雅不冷清；
 *   - 右侧阅读信息层级：
 *     1. 主标题（text-base font-bold），呼吸感更强；
 *     2. 故事摘要（line-clamp-2），适度弱化；
 *     3. 文学关键阅读指标（字数 / 估读时长）收敛为极简胶囊徽章；
 *     4. 底部作者（头像+名）与阅读/喜欢指标自然分布。
 */
import { computed, ref, watch } from 'vue'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { LiteratureBookData } from '../../../types/content'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'

const props = withDefaults(defineProps<{ data: LiteratureBookData; rank?: number }>(), { rank: 0 })

const coverFailed = ref(false)
const avatarFailed = ref(false)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })
watch(() => props.data.avatarUrl, () => { avatarFailed.value = false })

const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
const hasCover = computed(() => Boolean(coverUrl.value && !coverFailed.value))
const avatarUrl = computed(() => safeImageUrl(props.data.avatarUrl))
const hasAvatar = computed(() => Boolean(avatarUrl.value && !avatarFailed.value))

const visibleTags = computed(() => props.data.tags.slice(0, 3))
const detailHref = computed(() => `/literature/${encodeURIComponent(props.data.id)}`)

// 根据标题哈希生成素雅质感书衣色阶（米白/淡蓝灰/冷灰/青灰等淡雅色调），深浅色自适应
const JACKET_PALETTES = [
  { bg: 'bg-stone-100 dark:bg-stone-800/70', text: 'text-stone-700 dark:text-stone-300', accent: 'bg-stone-400/30' },
  { bg: 'bg-slate-100 dark:bg-slate-800/70', text: 'text-slate-700 dark:text-slate-300', accent: 'bg-slate-400/30' },
  { bg: 'bg-zinc-100 dark:bg-zinc-800/70', text: 'text-zinc-700 dark:text-zinc-300', accent: 'bg-zinc-400/30' },
  { bg: 'bg-neutral-100 dark:bg-neutral-800/70', text: 'text-neutral-700 dark:text-neutral-300', accent: 'bg-neutral-400/30' }
]

const paletteIndex = computed(() => {
  let hash = 0
  const str = props.data.title || props.data.id || ''
  for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) >>> 0
  return hash % JACKET_PALETTES.length
})

const jacketPalette = computed(() => JACKET_PALETTES[paletteIndex.value]!)
</script>

<template>
  <NuxtLink
    data-testid="literature-book-card"
    :to="detailHref"
    :aria-label="data.title"
    class="group flex gap-4 rounded-[var(--md-sys-shape-extra-large)] bg-white p-3.5 transition-all duration-200 hover:shadow-md dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/80"
  >
    <!-- 左侧图书开本封面（3:4 比例，微投影+内封边缘线） -->
    <div
      data-testid="literature-book-card-cover"
      class="relative aspect-[3/4] w-22 sm:w-26 shrink-0 overflow-hidden rounded-[var(--md-sys-shape-medium)] shadow-[0_2px_8px_rgba(0,0,0,0.06)] ring-1 ring-slate-900/5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)] dark:ring-white/10"
    >
      <img
        v-if="hasCover"
        class="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        :src="coverUrl"
        :alt="data.title"
        loading="lazy"
        @error="coverFailed = true"
      >

      <!-- 无封面时的素雅书衣排版（保留 testid 供测试断言） -->
      <template v-else>
        <div
          class="absolute inset-0 flex flex-col justify-between p-2 select-none"
          :class="[jacketPalette.bg, jacketPalette.text]"
        >
          <div class="flex items-center justify-between">
            <span class="size-1.5 rounded-full opacity-60" :class="jacketPalette.accent" />
            <UIcon name="i-lucide-book-marked" class="size-3.5 opacity-40" />
          </div>
          <p class="line-clamp-3 text-center text-xs font-serif font-bold leading-snug tracking-tight">
            {{ data.title }}
          </p>
          <div class="h-0.5 w-full rounded-full opacity-40" :class="jacketPalette.accent" />
        </div>
        <ContentCoverPlaceholder class="hidden" kind="literature" :title="data.title" />
      </template>

      <!-- 名次角标（若有） -->
      <span
        v-if="rank"
        data-testid="literature-book-card-rank"
        class="absolute left-1.5 top-1.5 z-10 rounded-[20px] bg-[var(--md-sys-color-surface-container-lowest)] px-2 py-1 text-[11px] font-black tabular-nums text-[var(--md-sys-color-on-surface)] backdrop-blur shadow-xs"
      >{{ String(rank).padStart(2, '0') }}</span>
    </div>

    <!-- 右侧阅读信息区 -->
    <div class="flex min-w-0 flex-1 flex-col justify-between py-0.5">
      <div>
        <!-- 标题与微胶囊指标行 -->
        <div class="flex items-start justify-between gap-2">
          <h2
            data-testid="literature-book-card-title"
            class="line-clamp-1 text-[15px] font-bold tracking-tight text-slate-900 transition-colors group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400"
          >{{ data.title }}</h2>
        </div>

        <!-- 故事简介 -->
        <p
          data-testid="literature-book-card-summary"
          class="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400"
        >{{ data.summary }}</p>

        <!-- 文学专属微徽章：字数 / 估读时长 / 标签 -->
        <div
          v-if="data.words || data.readingMinutes > 0 || visibleTags.length"
          class="mt-2 flex flex-wrap items-center gap-1.5"
        >
          <span
            v-if="data.words"
            class="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
          >
            <UIcon name="i-lucide-file-text" class="size-3 text-slate-400 dark:text-slate-500" />
            <span class="tabular-nums">{{ data.words }}</span>
          </span>

          <span
            v-if="data.readingMinutes > 0"
            class="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
          >
            <UIcon name="i-lucide-clock-3" class="size-3 text-slate-400 dark:text-slate-500" />
            <span class="tabular-nums">约 {{ data.readingMinutes }} 分钟</span>
          </span>

          <span
            v-for="tag in visibleTags"
            :key="tag"
            data-testid="literature-book-card-tags"
            class="rounded-md border border-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400"
          >{{ tag }}</span>
        </div>
      </div>

      <!-- 底部作者与互动指标条 -->
      <div
        data-testid="literature-book-card-meta"
        class="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-400 dark:border-slate-800/80 dark:text-slate-500"
      >
        <span class="inline-flex min-w-0 items-center gap-1.5">
          <img
            v-if="hasAvatar"
            data-testid="literature-book-card-avatar"
            class="size-4 shrink-0 rounded-full object-cover"
            :src="avatarUrl"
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

        <span class="inline-flex shrink-0 items-center gap-3">
          <span class="inline-flex items-center gap-1">
            <UIcon name="i-lucide-eye" class="size-3" />
            <span class="tabular-nums">{{ data.views }}</span>
          </span>
          <span class="inline-flex items-center gap-1">
            <UIcon name="i-lucide-heart" class="size-3" />
            <span class="tabular-nums">{{ data.likes }}</span>
          </span>
        </span>
      </div>
    </div>
  </NuxtLink>
</template>
