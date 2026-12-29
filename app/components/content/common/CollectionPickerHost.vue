<script setup lang="ts">
/**
 * 应用根级作品收藏夹选择弹窗宿主：
 * - 仅在实际打开时懒加载 `CollectionPickerDialog`，首屏零体积开销；
 * - 监听路由跳转自动收起，防止跨页面残留模态层。
 */
import { defineAsyncComponent, watch } from 'vue'
import { useRoute } from '#imports'
import { useCollectionPicker } from '../../../composables/content/useCollectionPicker'

const CollectionPickerDialog = defineAsyncComponent(() => import('./CollectionPickerDialog.vue'))

const route = useRoute()
const { pickerState, notifyMembershipChange, closeCollectionPicker } = useCollectionPicker()

watch(() => route.fullPath, closeCollectionPicker)
</script>

<template>
  <CollectionPickerDialog
    v-if="pickerState.open && pickerState.articleId"
    :open="pickerState.open"
    :article-id="pickerState.articleId"
    :title="pickerState.title"
    :api-base="pickerState.apiBase"
    @membership-change="notifyMembershipChange"
    @close="closeCollectionPicker"
  />
</template>
