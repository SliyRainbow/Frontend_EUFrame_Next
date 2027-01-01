<script setup lang="ts">
/**
 * 详情页标题下的封面。原图铺满正文宽度，高度由图片自然比例决定，
 * 默认保留自然比例；书籍使用统一 3:4 框，横幅按响应式宽高比居中裁切铺满。
 * 没有封面或图片加载失败时整块不显示，不拿占位图充数。
 */
import { computed } from 'vue'
import { useSafeImageState } from '../../../composables/ui/useSafeImageState'
import { vImageFailure } from '../../../utils/imageFailure'

const props = withDefaults(defineProps<{
  url: string
  alt: string
  width?: number | null
  height?: number | null
  variant?: 'natural' | 'book' | 'banner'
}>(), { width: null, height: null, variant: 'natural' })
const emit = defineEmits<{ error: [] }>()
const { url: source, hasImage: hasCover, onError: onCoverError } = useSafeImageState(() => props.url)
const hasDimensions = computed(() => Number.isFinite(props.width) && Number.isFinite(props.height)
  && (props.width ?? 0) > 0 && (props.height ?? 0) > 0)
function markCoverFailed() {
  onCoverError()
  emit('error')
}
</script>

<template>
  <div
    v-if="hasCover"
    class="w-full overflow-hidden rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-high)]"
    :class="{ 'aspect-[3/4]': variant === 'book', 'aspect-video sm:aspect-[2/1]': variant === 'banner' }"
  >
    <img
      v-image-failure="markCoverFailed"
      decoding="async"
      :src="source"
      :alt="alt"
      :width="hasDimensions ? width! : undefined"
      :height="hasDimensions ? height! : undefined"
      class="block w-full"
      :class="variant === 'natural' ? 'h-auto object-contain' : 'h-full object-cover'"
    >
  </div>
</template>
