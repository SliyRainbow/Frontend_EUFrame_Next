<script setup lang="ts">
/**
 * 买家头像组件。
 *
 * 用于商户订单列表与订单详情面板展示下单买家头像；在图片完成解码前及加载失败时保持显示昵称首字或默认图标，避免出现空白圆圈。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { safeImageUrl } from '../../utils/safe-url'

const props = withDefaults(defineProps<{
  src: string | null | undefined
  name: string | null | undefined
  size?: 'xs' | 'sm' | 'md'
}>(), {
  size: 'xs'
})

const SIZE_CLASSES = {
  xs: 'size-[18px] text-[10px]',
  sm: 'size-5 text-[11px]',
  md: 'size-6 text-xs'
} as const

const loaded = ref(false)
const failed = ref(false)
const image = ref<HTMLImageElement | null>(null)

const imageUrl = computed(() => (failed.value ? '' : safeImageUrl(props.src)))
const initial = computed(() => Array.from((props.name ?? '').trim())[0]?.toLocaleUpperCase() ?? '')

watch(() => props.src, () => {
  loaded.value = false
  failed.value = false
})

onMounted(() => {
  const el = image.value
  if (!el || !el.complete) return
  if (el.naturalWidth > 0) loaded.value = true
  else failed.value = true
})

function handleLoad() {
  loaded.value = true
}

function handleError() {
  loaded.value = false
  failed.value = true
}
</script>

<template>
  <span
    data-testid="buyer-avatar"
    aria-hidden="true"
    class="relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--md-sys-color-primary-container)] font-semibold leading-none text-[var(--md-sys-color-on-primary-container)] ring-1 ring-[var(--md-sys-color-outline-variant)]/60 select-none"
    :class="SIZE_CLASSES[size]"
  >
    <span v-if="!loaded && initial" class="leading-none">{{ initial }}</span>
    <UIcon v-else-if="!loaded" name="i-lucide-user-round" class="size-3/5" />
    <img
      v-if="imageUrl"
      ref="image"
      data-testid="buyer-avatar-img"
      :src="imageUrl"
      alt=""
      loading="eager"
      decoding="async"
      class="absolute inset-0 block size-full bg-[var(--md-sys-color-surface-container-lowest)] object-cover transition-opacity duration-150"
      :class="loaded ? 'opacity-100' : 'opacity-0'"
      @load="handleLoad"
      @error="handleError"
    >
  </span>
</template>
