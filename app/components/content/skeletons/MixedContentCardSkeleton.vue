<script setup lang="ts">
import { computed } from 'vue'
import VideoCardSkeleton from './VideoCardSkeleton.vue'
import LiteratureBookCardSkeleton from './LiteratureBookCardSkeleton.vue'
import GalleryCardSkeleton from './GalleryCardSkeleton.vue'

// 异构列表的骨架不知道未来卡片是哪种类型，所以按槽位 index 轮换三种形态——
// 这样用户提前感知到"信息流是异构的"，真实数据返回后视觉跳变更小。
//
// 形态分布按手挑模式（VLGGVLGVLGVG 这种伪随机感）而不是 index%3 死板轮换，
// 第一屏视觉密度更"乱中有序"，避免每列都是同形态导致看起来像 mosaic。
// 比例同样按手挑模式给 gallery 槽位制造瀑布流的高度差。
//
// 三种骨架形态对齐 [MixedContentCard](../cards/MixedContentCard.vue) 路由的真实卡：
// video（VideoCard 横版） / literature（LiteratureBookCard 横版书）/
// gallery（GalleryCard chromeless tile，也兜底所有图片型 type 包括 game）。
const props = defineProps<{ index: number }>()

const VARIANT_PATTERN: Array<'video' | 'literature' | 'gallery'> = [
  'video', 'literature', 'gallery', 'gallery',
  'video', 'literature', 'gallery', 'video',
  'literature', 'gallery', 'video', 'gallery'
]
const RATIO_PATTERN: Array<'16:9' | '1:1' | '4:5'> = [
  '4:5', '1:1', '16:9', '4:5', '1:1', '4:5'
]

const variant = computed(() => VARIANT_PATTERN[props.index % VARIANT_PATTERN.length]!)
const galleryRatio = computed(() => RATIO_PATTERN[props.index % RATIO_PATTERN.length]!)
</script>

<template>
  <div data-testid="mixed-content-card-skeleton" class="mb-3 break-inside-avoid rounded-[var(--md-sys-shape-extra-large)]">
    <VideoCardSkeleton v-if="variant === 'video'" plain />
    <LiteratureBookCardSkeleton v-else-if="variant === 'literature'" plain />
    <GalleryCardSkeleton v-else :ratio="galleryRatio" />
  </div>
</template>
