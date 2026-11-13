<script setup lang="ts">
/**
 * 详情页标题下的封面。原图铺满正文宽度，高度由图片自然比例决定，
 * 不限高、不裁切，也不使用虚化副本填充。
 * 没有封面或图片加载失败时整块不显示，不拿占位图充数。
 */
import { computed, ref, watch } from 'vue'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'

const props = withDefaults(defineProps<{
  url: string
  alt: string
  width?: number | null
  height?: number | null
}>(), { width: null, height: null })
const failed = ref(false)
const source = computed(() => safeImageUrl(props.url))
const hasDimensions = computed(() => Number.isFinite(props.width) && Number.isFinite(props.height)
  && (props.width ?? 0) > 0 && (props.height ?? 0) > 0)
watch(source, () => { failed.value = false })
</script>

<template>
  <div
    v-if="source && !failed"
    class="w-full overflow-hidden rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-high)]"
  >
    <img
      loading="lazy"
      decoding="async"
      :src="source"
      :alt="alt"
      :width="hasDimensions ? width! : undefined"
      :height="hasDimensions ? height! : undefined"
      class="block h-auto w-full object-contain"
      @error="failed = true"
    >
  </div>
</template>

