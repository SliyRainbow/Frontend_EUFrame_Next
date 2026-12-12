<script setup lang="ts">
import { computed } from 'vue'
import type { RecommendedFeedItem } from '../../../features/recommendation/model/recommendation'
import {
  resolveItemSkeletonAnatomy,
  resolveNeutralMixedSkeletonPreset
} from '../../../features/content/presentation/mixedSkeletonLayout'
import VideoCardSkeleton from './VideoCardSkeleton.vue'
import LiteratureBookCardSkeleton from './LiteratureBookCardSkeleton.vue'
import GameCardSkeleton from './GameCardSkeleton.vue'
import MusicMiniCardSkeleton from './MusicMiniCardSkeleton.vue'
import GalleryCardSkeleton from './GalleryCardSkeleton.vue'

/**
 * 异构信息流卡片骨架屏，区分两种渲染模式以消除骨架与实际卡片的预期落差：
 *
 * 1. 同构精确态（传入已知 `item`，如 SSR 首屏水合阶段）：
 *    严格对齐 [MixedContentCard](../cards/MixedContentCard.vue) 的五类卡片路由、摘要/标签/规格/字数的有无、
 *    图集精确宽高比以及顶部个性化推荐理由占位条，实现 1:1 零跳变揭幕。
 * 2. 中性最大公约数盲态（未传入 `item`，如网络请求在途阶段）：
 *    采用全站占比超八成的「顶媒画框 + 标题/可选摘要/标签/作者统计底栏」结构化卡片轮廓并保持温和高度错落，
 *    在个性化推荐流中同步预留顶部推荐理由行，避免盲画左封书脊、黑胶唱盘或 4:5 巨幅纯灰块造成语义错位。
 */
const props = withDefaults(defineProps<{
  index?: number
  item?: RecommendedFeedItem
  showReason?: boolean
  flush?: boolean
}>(), {
  index: 0,
  item: undefined,
  showReason: false,
  flush: false
})

const anatomy = computed(() => props.item ? resolveItemSkeletonAnatomy(props.item) : null)
const neutralPreset = computed(() => resolveNeutralMixedSkeletonPreset(props.index))
const hasReasonPlaceholder = computed(() => anatomy.value ? anatomy.value.hasReason : props.showReason)
</script>

<template>
  <div
    data-testid="mixed-content-card-skeleton"
    class="min-w-0 rounded-[var(--md-sys-shape-extra-large)]"
    :class="flush ? '' : 'mb-3 break-inside-avoid'"
  >
    <div
      v-if="hasReasonPlaceholder"
      data-testid="mixed-content-card-skeleton-reason"
      class="mb-1.5 flex h-4 items-center px-1"
      aria-hidden="true"
    >
      <div class="ef-shimmer h-3 w-32 rounded-[var(--md-sys-shape-extra-large)]" />
    </div>

    <template v-if="anatomy">
      <VideoCardSkeleton
        v-if="anatomy.variant === 'video'"
        plain
        :has-summary="anatomy.hasSummary"
        :has-tags="anatomy.hasTags"
      />
      <LiteratureBookCardSkeleton
        v-else-if="anatomy.variant === 'literature'"
        plain
        :has-summary="anatomy.hasSummary"
        :has-facts="anatomy.hasLiteratureFacts"
        :has-tags="anatomy.hasTags"
      />
      <GameCardSkeleton
        v-else-if="anatomy.variant === 'game'"
        plain
        :has-spec="anatomy.hasGameSpec"
        :has-summary="anatomy.hasSummary"
        :has-tags="anatomy.hasTags"
      />
      <MusicMiniCardSkeleton
        v-else-if="anatomy.variant === 'music'"
        plain
        :has-summary="anatomy.hasSummary"
        :has-tags="anatomy.hasTags"
      />
      <GalleryCardSkeleton
        v-else
        :aspect-ratio="anatomy.galleryAspectRatio"
      />
    </template>

    <template v-else>
      <VideoCardSkeleton
        v-if="neutralPreset.mediaKind === 'video'"
        plain
        :has-summary="neutralPreset.hasSummary"
        :title-width-class="neutralPreset.titleWidthClass"
        :tags-width-class="neutralPreset.tagsWidthClass"
      />
      <GameCardSkeleton
        v-else
        plain
        :has-spec="false"
        :has-summary="neutralPreset.hasSummary"
        :title-width-class="neutralPreset.titleWidthClass"
        :tags-width-class="neutralPreset.tagsWidthClass"
      />
    </template>
  </div>
</template>
