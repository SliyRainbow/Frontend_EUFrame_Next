<script setup lang="ts">
/**
 * 图集卡骨架：贴近 [GalleryCard](../cards/GalleryCard.vue) 的 chromeless 形态。
 * 只有一块按比例的 shimmer 矩形，没有标题/作者占位（hover 才出，骨架不画）。
 */
defineProps<{ ratio?: '16:9' | '1:1' | '4:5' }>()
</script>

<template>
  <div
    :class="[
      'ef-shimmer mb-2 w-full break-inside-avoid rounded-[var(--md-sys-shape-extra-large)]',
      ratio === '4:5' ? 'aspect-[4/5]' : ratio === '1:1' ? 'aspect-square' : 'aspect-video'
    ]"
    aria-hidden="true"
  />
</template>
