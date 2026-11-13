<script setup lang="ts">
/**
 * 动态里的配图，排法对齐 B 站图文动态：
 * 1 张单独一格（4:3）；2 张一行两列；4 张 2×2；3 张及 5~9 张一行三列，多图的格子都是正方形。
 *
 * 每种排法的格子尺寸都事先定死，不等图片加载完再撑开：后端只给地址不给宽高，
 * 按图片原始比例排的话，无限滚动时每加载一张图，下面的动态就跳一次。
 *
 * 整块是一个链接（去哪儿由调用方给），宽度按排法写死而不是 w-fit：
 * 收缩到内容宽度的容器里再放百分比宽度的图片是循环依赖，浏览器会把它算成 0。
 * 地址在进模型之前已经过 safeImageUrl，这里不再重复过滤。
 */
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  images: string[]
  /** 图片的替代文字前缀（通常是帖子标题），读屏按「标题 第 N 张」念；也作链接的可读名 */
  alt: string
  to: string
  /** 最多展示几张，超出的在最后一格上标「+N」 */
  max?: number
}>(), { max: 9 })

const shown = computed(() => props.images.slice(0, props.max))
const hidden = computed(() => Math.max(0, props.images.length - shown.value.length))

const layout = computed(() => {
  const count = shown.value.length
  if (count === 1) return 'single'
  if (count === 2 || count === 4) return 'two'
  return 'three'
})

const LAYOUT_CLASS = {
  single: 'max-w-[22rem]',
  two: 'grid max-w-[20rem] grid-cols-2 gap-1',
  three: 'grid max-w-md grid-cols-3 gap-1'
} as const
</script>

<template>
  <NuxtLink
    v-if="shown.length"
    :to="to"
    data-testid="dynamic-image-grid"
    :data-layout="layout"
    :aria-label="alt"
    class="block w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
    :class="LAYOUT_CLASS[layout]"
  >
    <div
      v-for="(image, index) in shown"
      :key="`${index}:${image}`"
      class="relative overflow-hidden rounded-lg bg-[var(--ef-content-card-media)]"
      :class="layout === 'single' ? 'aspect-[4/3]' : 'aspect-square'"
    >
      <img
        decoding="async"
        :src="image"
        :alt="`${alt} ${index + 1}`"
        loading="lazy"
        class="block size-full object-cover"
      >
      <span
        v-if="hidden && index === shown.length - 1"
        data-testid="dynamic-image-grid-more"
        class="absolute inset-0 grid place-items-center bg-black/45 text-lg font-semibold text-white"
      >+{{ hidden }}</span>
    </div>
  </NuxtLink>
</template>
