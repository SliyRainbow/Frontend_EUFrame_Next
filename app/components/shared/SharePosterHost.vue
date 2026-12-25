<script setup lang="ts">
/**
 * 应用根级分享海报弹窗宿主：
 * - 仅在实际打开时懒加载 `SharePosterDialog` 及 Canvas / 二维码渲染模块，首屏零体积开销；
 * - 监听路由跳转自动收起，防止跨页面残留模态层。
 */
import { defineAsyncComponent, watch } from 'vue'
import { useRoute } from '#imports'
import { useSharePoster } from '../../composables/ui/useSharePoster'

const SharePosterDialog = defineAsyncComponent(() => import('./SharePosterDialog.vue'))

const route = useRoute()
const { posterState, closeSharePoster } = useSharePoster()

watch(() => route.fullPath, closeSharePoster)
</script>

<template>
  <SharePosterDialog
    v-if="posterState.open && posterState.payload"
    :open="posterState.open"
    :payload="posterState.payload"
    @close="closeSharePoster"
  />
</template>
