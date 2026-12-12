<script setup lang="ts">
/**
 * 图集卡骨架只保留图片轮廓，支持按离散比例档位或已知封面的精确长宽比占位。
 */
defineProps<{
  ratio?: '16:9' | '1:1' | '4:5'
  aspectRatio?: number
}>()
</script>

<template>
  <div
    data-testid="gallery-card-skeleton"
    class="ef-shimmer w-full min-w-0 break-inside-avoid overflow-hidden rounded-[var(--md-sys-shape-extra-large)]"
    :class="aspectRatio ? '' : (ratio === '4:5' ? 'aspect-[4/5]' : ratio === '1:1' ? 'aspect-square' : 'aspect-video')"
    :style="aspectRatio ? { aspectRatio: String(aspectRatio) } : undefined"
    aria-hidden="true"
  />
</template>
