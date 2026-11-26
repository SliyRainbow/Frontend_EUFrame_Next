<script setup lang="ts">
/**
 * 管理端通用用户头像：支持安全图片加载与首字符占位回退。
 *
 * 首字符通过 CSS `attr(data-initial)` 渲染，不向 DOM 注入额外文本节点，
 * 使其可直接嵌入链接内部而不污染链接的可访问文本与文本断言。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { safeImageUrl } from '../../utils/safe-url'

const props = withDefaults(defineProps<{
  src: string | null | undefined
  name: string | null | undefined
  size?: 'xs' | 'sm' | 'md'
  muted?: boolean
}>(), {
  size: 'sm',
  muted: false
})

const SIZE_CLASSES = {
  xs: 'size-5 text-[10px]',
  sm: 'size-7 text-xs',
  md: 'size-8 text-xs'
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
    data-testid="admin-user-avatar"
    aria-hidden="true"
    :data-initial="!loaded && initial ? initial : undefined"
    class="admin-user-avatar relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold leading-none ring-1 ring-[var(--md-sys-color-outline-variant)]/50 select-none"
    :class="[
      SIZE_CLASSES[size],
      muted
        ? 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]'
        : 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
    ]"
  >
    <UIcon v-if="!loaded && !initial" name="i-lucide-user-round" class="size-3.5" />
    <img
      v-if="imageUrl"
      ref="image"
      :src="imageUrl"
      alt=""
      loading="lazy"
      decoding="async"
      class="absolute inset-0 block size-full bg-[var(--md-sys-color-surface-container-lowest)] object-cover transition-opacity duration-150"
      :class="loaded ? 'opacity-100' : 'opacity-0'"
      @load="handleLoad"
      @error="handleError"
    >
  </span>
</template>

<style scoped>
.admin-user-avatar[data-initial]::before {
  content: attr(data-initial);
  line-height: 1;
}
</style>
