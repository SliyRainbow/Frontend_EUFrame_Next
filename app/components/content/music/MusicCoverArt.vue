<script setup lang="ts">
/**
 * 播放器里的专辑封面：方形，图片铺满方框，多出来的部分从两边（或上下）裁掉。
 * 老站迁来的封面大多是 16:9 的横图，整张缩进方框里上下会空出一大块，所以不留白。
 * 没有封面或加载失败时显示音符占位。尺寸与圆角由使用处给。
 */
import { computed, ref, watch } from 'vue'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'

const props = defineProps<{ url: string; alt: string }>()
const failed = ref(false)
const source = computed(() => (failed.value ? '' : safeImageUrl(props.url)))
watch(() => props.url, () => { failed.value = false })
</script>

<template>
  <div class="aspect-square overflow-hidden bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]">
    <img v-if="source" loading="lazy" decoding="async" :src="source" :alt="alt" class="size-full object-cover" @error="failed = true">
    <div v-else data-testid="music-cover-placeholder" class="grid size-full place-items-center">
      <UIcon name="i-mdi-music-note" class="size-[40%]" />
    </div>
  </div>
</template>
