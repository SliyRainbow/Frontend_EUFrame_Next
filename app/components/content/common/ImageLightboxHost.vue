<script setup lang="ts">
/**
 * 应用根级图片灯箱宿主：承接 `useImageLightbox()` 发起的正文与评论插图预览，
 * 在路由发生切换时自动收起，避免跨页面残留模态层。
 */
import { defineAsyncComponent, watch } from 'vue'
import { useRoute } from '#imports'
import { useImageLightbox } from '../../../composables/ui/useImageLightbox'

const ImageLightbox = defineAsyncComponent(() => import('./ImageLightbox.vue'))

const route = useRoute()
const { lightbox, selectLightboxImage, closeImageLightbox } = useImageLightbox()

watch(() => route.fullPath, closeImageLightbox)
</script>

<template>
  <ImageLightbox
    v-if="lightbox.open && lightbox.images.length"
    data-testid="rich-text-image-lightbox"
    :title="lightbox.title"
    :images="lightbox.images"
    :index="lightbox.index"
    @select="selectLightboxImage"
    @close="closeImageLightbox"
  />
</template>
