<script setup lang="ts">
/** 视频 Hero 骨架与加载后的轮播复用结构，右侧排列两行三列推荐卡。 */
import VideoCardSkeleton from './VideoCardSkeleton.vue'
import VideoFeatureCarousel from '../cards/VideoFeatureCarousel.vue'
import { ref } from 'vue'
import { useVideoHeroHeight } from '../../../composables/content/useVideoHeroHeight'

const sideGrid = ref<HTMLElement | null>(null)
const heroHeight = useVideoHeroHeight(sideGrid)
</script>

<template>
  <section data-testid="video-hero-skeleton" class="video-hero-layout mt-3 grid items-start gap-3 xl:grid-cols-5" :style="heroHeight ? { '--video-hero-height': `${heroHeight}px` } : undefined" aria-hidden="true">
    <VideoFeatureCarousel :items="[]" loading class="xl:col-span-2" />

    <!-- 右侧推荐卡仅在宽桌面显示 -->
    <div ref="sideGrid" data-testid="video-hero-skeleton-side-grid" class="hidden items-start grid-cols-3 gap-3 xl:col-span-3 xl:grid">
      <VideoCardSkeleton v-for="i in 6" :key="i" />
    </div>
  </section>
</template>
