<script setup lang="ts">
import { computed } from 'vue'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { GalleryCardData } from '../../../types/content'

/**
 * 图库方形迷你卡：方封面 + 卡底标题/画师/赞数。
 * 从 [GalleryRankingRow](./GalleryRankingRow.vue) 抽出的通用单元——首页热门排行（6 列网格）
 * 与子分类页「本分类热门」横滚货架共用同一卡；rank>0 时显示名次角标（第 1 名高亮），0 不显示。
 */
const props = withDefaults(defineProps<{ data: GalleryCardData; rank?: number }>(), { rank: 0 })

const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
</script>

<template>
  <NuxtLink
    :to="`/gallery/${encodeURIComponent(data.id)}`"
    data-testid="gallery-mini-card"
    class="group flex flex-col gap-1.5 select-none"
  >
    <!-- 画作封面框 -->
    <div class="relative aspect-square w-full overflow-hidden rounded-[var(--md-sys-shape-large)] bg-slate-100 dark:bg-slate-800 transition duration-200 group-hover:scale-[1.02] border border-slate-200/60 dark:border-slate-800/80">
      <img
        v-if="coverUrl"
        :src="coverUrl"
        :alt="data.title"
        class="size-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
        loading="lazy"
      >
      <div v-else class="grid size-full place-items-center bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
        <UIcon name="i-lucide-images" class="size-7 opacity-40" />
      </div>

      <!-- 极简半透明名次角标（rank>0 时显示） -->
      <div v-if="rank" class="absolute left-2 top-2 z-10">
        <span
          data-testid="gallery-mini-card-rank"
          class="inline-flex size-5.5 items-center justify-center rounded-full text-[11px] font-bold tabular-nums font-mono shadow-xs backdrop-blur-xs"
          :class="rank === 1 ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950' : 'bg-black/45 text-white'"
        >
          {{ rank }}
        </span>
      </div>

      <!-- 右上角多图标示 -->
      <div class="absolute right-2 top-2 z-10">
        <span class="inline-flex items-center rounded bg-black/45 px-1 py-0.5 text-[9px] font-bold text-white shadow-xs backdrop-blur-xs">
          <UIcon name="i-lucide-layers" class="size-2.5" />
        </span>
      </div>
    </div>

    <!-- 紧凑卡底：标题 + 画师微条 -->
    <div class="px-0.5">
      <h3 class="line-clamp-1 text-xs font-semibold text-slate-900 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400 transition-colors">
        {{ data.title }}
      </h3>
      <div class="mt-0.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <div class="flex items-center gap-1 min-w-0 max-w-[75%]">
          <img
            v-if="data.avatarUrl"
            :src="safeImageUrl(data.avatarUrl)"
            :alt="data.author"
            class="size-3.5 shrink-0 rounded-full object-cover"
            loading="lazy"
          >
          <span class="truncate">{{ data.author }}</span>
        </div>
        <span class="inline-flex items-center gap-0.5 font-mono text-[10px] text-slate-400 dark:text-slate-500">
          <UIcon name="i-lucide-heart" class="size-2.5" />
          <span>{{ data.likes }}</span>
        </span>
      </div>
    </div>
  </NuxtLink>
</template>
