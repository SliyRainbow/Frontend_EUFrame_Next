<script setup lang="ts">
import type { GalleryCardData } from '../../../types/content'
import GalleryMiniCard from './GalleryMiniCard.vue'

/**
 * 首页图库热门画作排行：标题 + 紧凑 6 列网格，卡片复用 [GalleryMiniCard](./GalleryMiniCard.vue)
 * （与子分类页「本分类热门」横滚货架同一张卡，名次角标由 rank 属性驱动）。
 */
defineProps<{
  items: GalleryCardData[]
  title: string
  subtitle?: string
}>()
</script>

<template>
  <section data-testid="gallery-ranking-section" class="space-y-3">
    <!-- 头部：纯粹中文标题与简短说明 -->
    <header class="flex items-end justify-between px-0.5">
      <div>
        <h2 class="text-lg font-bold tracking-tight text-slate-950 dark:text-slate-100">{{ title }}</h2>
        <p v-if="subtitle" class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{{ subtitle }}</p>
      </div>
    </header>

    <!-- 紧凑 6 列热门画作排行网格 -->
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
      <GalleryMiniCard
        v-for="(item, index) in items.slice(0, 6)"
        :key="item.id"
        :data="item"
        :rank="index + 1"
      />
    </div>
  </section>
</template>
