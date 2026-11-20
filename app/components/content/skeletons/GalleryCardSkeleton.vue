<script setup lang="ts">
/**
 * 图集卡骨架只保留图片轮廓，各端均与整图卡片共用比例。
 */
defineProps<{ ratio?: '16:9' | '1:1' | '4:5' }>()
</script>

<template>
  <div
    class="ef-shimmer w-full min-w-0 break-inside-avoid overflow-hidden rounded-[var(--md-sys-shape-extra-large)]"
    :class="ratio === '4:5' ? 'aspect-[4/5]' : ratio === '1:1' ? 'aspect-square' : 'aspect-video'"
    aria-hidden="true"
  />
</template>
