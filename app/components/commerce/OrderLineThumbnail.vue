<script setup lang="ts">
/**
 * 订单行商品缩略图组件。
 *
 * 统一处理订单快照图片的 URL 安全过滤与加载异常降级，供商户订单、买家订单及管理后台订单共用。
 */
import { computed, ref, watch } from 'vue'
import { safeImageUrl } from '../../utils/safe-url'

const props = withDefaults(defineProps<{
  src?: string | null
  alt?: string
  size?: 'sm' | 'md' | 'lg'
  fallbackIcon?: string
}>(), {
  src: null,
  alt: '',
  size: 'md',
  fallbackIcon: 'i-lucide-shopping-bag'
})

const broken = ref(false)
const resolvedUrl = computed(() => safeImageUrl(props.src))
const showImage = computed(() => Boolean(resolvedUrl.value) && !broken.value)

watch(resolvedUrl, () => {
  broken.value = false
})

const sizeClasses = computed(() => {
  if (props.size === 'sm') return 'size-10 rounded-[var(--md-sys-shape-small)]'
  if (props.size === 'lg') return 'size-14 rounded-[var(--md-sys-shape-medium)] sm:size-16'
  return 'size-12 rounded-[var(--md-sys-shape-medium)]'
})

const iconClasses = computed(() => {
  if (props.size === 'sm') return 'size-4'
  if (props.size === 'lg') return 'size-6'
  return 'size-5'
})
</script>

<template>
  <div
    data-testid="order-line-thumbnail"
    class="relative shrink-0 overflow-hidden border border-[var(--md-sys-color-outline-variant)]/55 bg-[var(--md-sys-color-surface-container)]"
    :class="sizeClasses"
  >
    <img
      v-if="showImage"
      data-testid="order-line-thumbnail-img"
      :src="resolvedUrl"
      :alt="alt"
      loading="lazy"
      decoding="async"
      class="size-full object-cover"
      @error="broken = true"
    >
    <span
      v-else
      data-testid="order-line-thumbnail-fallback"
      class="grid size-full place-items-center text-[var(--md-sys-color-on-surface-variant)]"
      aria-hidden="true"
    >
      <UIcon :name="fallbackIcon" :class="iconClasses" />
    </span>
  </div>
</template>
