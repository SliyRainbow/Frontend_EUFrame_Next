<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import ContentFeedbackCard from '../../recommendation/ContentFeedbackCard.vue'
import type { RecommendationCardFeedback } from '../../../composables/recommendation/useRecommendationCardFeedback'
import VideoCard from './VideoCard.vue'
import GalleryCard from './GalleryCard.vue'
import GameCard from './GameCard.vue'
import LiteratureBookCard from './LiteratureBookCard.vue'
import MusicMiniCard from './MusicMiniCard.vue'
import {
  mapContentToGalleryCard,
  mapContentToGameCard,
  mapContentToLiteratureBook,
  mapContentToMusicTrack,
  mapContentToVideoCard
} from '../../../features/content/presentation/feedMappers'
import type { ContentFeedItem } from '../../../features/content/model/feed'

const props = defineProps<{ item: ContentFeedItem; feedback?: RecommendationCardFeedback; flush?: boolean }>()

/** 根据作品类型分派现有分区卡片；反馈层在所有发现入口复用。 */
type Variant = 'video' | 'gallery' | 'game' | 'literature' | 'music'

const variant = computed<Variant>(() => {
  const t = (props.item.type || '').toUpperCase()
  if (t === 'VIDEO') return 'video'
  if (t === 'LITERATURE') return 'literature'
  if (t === 'GAME') return 'game'
  if (t === 'MUSIC') return 'music'
  // GALLERY 以及任何未来未知的图片型 type 都回落到 GalleryCard——
  // 它是 chromeless 的，对宽列断点最稳。
  return 'gallery'
})

const { locale } = useI18n()
const videoData = computed(() => mapContentToVideoCard(props.item, locale.value))
const galleryData = computed(() => mapContentToGalleryCard(props.item, locale.value))
const gameData = computed(() => mapContentToGameCard(props.item, locale.value))
const literatureData = computed(() => mapContentToLiteratureBook(props.item, locale.value))
// 异构列表不分榜，rank 传 0 占位（卡内不显示 rank）
const musicData = computed(() => mapContentToMusicTrack(props.item, 0, locale.value))
</script>

<template>
  <div data-testid="mixed-content-card" class="isolate min-w-0 break-inside-avoid" :class="flush ? '' : 'mb-3'">
    <ContentFeedbackCard :item="item" :feedback="feedback">
      <VideoCard v-if="variant === 'video'" :data="videoData" />
      <LiteratureBookCard v-else-if="variant === 'literature'" :data="literatureData" />
      <GameCard v-else-if="variant === 'game'" :data="gameData" />
      <MusicMiniCard v-else-if="variant === 'music'" :data="musicData" />
      <GalleryCard v-else :data="galleryData" />
    </ContentFeedbackCard>
  </div>
</template>
