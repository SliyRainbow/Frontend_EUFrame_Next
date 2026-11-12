<script setup lang="ts">
/** 视频 Hero 骨架：封面与下方标题，宽桌面右侧排列两行三列推荐卡。 */
import VideoCardSkeleton from './VideoCardSkeleton.vue'
import { ref } from 'vue'
import { useVideoHeroHeight } from '../../../composables/content/useVideoHeroHeight'

const sideGrid = ref<HTMLElement | null>(null)
const heroHeight = useVideoHeroHeight(sideGrid)
</script>

<template>
  <section data-testid="video-hero-skeleton" class="video-hero-layout mt-3 grid items-start gap-3 xl:grid-cols-5" :style="heroHeight ? { '--video-hero-height': `${heroHeight}px` } : undefined" aria-hidden="true">
    <!-- 主封面占位 -->
    <div data-testid="video-hero-skeleton-carousel" class="video-hero-layout__carousel flex min-h-0 flex-col overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] xl:col-span-2">
      <div data-testid="video-hero-skeleton-frame" class="video-hero-layout__frame ef-shimmer aspect-video w-full shrink-0" />
      <!-- 封面下方标题占位 -->
      <div class="video-hero-layout__caption p-4">
        <div class="ef-shimmer h-6 w-full rounded" />
        <div class="ef-shimmer h-6 w-2/3 rounded" />
      </div>
    </div>

    <!-- 右侧推荐卡仅在宽桌面显示 -->
    <div ref="sideGrid" data-testid="video-hero-skeleton-side-grid" class="hidden items-start grid-cols-3 gap-3 xl:col-span-3 xl:grid">
      <VideoCardSkeleton v-for="i in 6" :key="i" />
    </div>
  </section>
</template>

<style src="../../../assets/css/video-hero-layout.css" />
