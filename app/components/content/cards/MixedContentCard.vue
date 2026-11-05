<script setup lang="ts">
import { computed } from 'vue'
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
} from '../../../features/content/presentation/content-feed-mappers'
import type { ContentFeedItem } from '../../../features/content/model/content-feed'

const props = defineProps<{ item: ContentFeedItem }>()

// 异构内容（一个列表里混着视频/文学/游戏/图集/音乐）的卡片分派：首页信息流、
// 综合搜索、个人主页的作品与收藏都用它。直接复用各分区已有的卡片，不再维护 ReadingCard /
// VisualCard 这种"通用版"——之前两套并行造成"分区改了首页没跟"的不一致问题；
// 后来个人主页又自己写了一份分派（UserContentCard），同样分叉了，已并回这里。
//
// 各分区卡片的高度天生不同，**必须放进 [MasonryGrid](../common/MasonryGrid.vue)
// 瀑布流**，不能放进等高的 CSS grid：grid 会把同一行拉成一样高，横版文学卡被撑出
// 大片空白，视频/游戏卡的 h-full 也会跟着被拉长。
//
// 文学卡用横版（左小封面 + 右文本）。竖版在瀑布流宽列里 3:4 封面会被拉得过高，
// 视觉上压过周围的视频/图集封面；横版用 w-20 固定小封面，宽窄列都稳。
// 音乐的分区卡是列表行（MusicTrackCard），放进瀑布流格子里不成形，
// 单独有 [MusicMiniCard](./MusicMiniCard.vue) 兜底。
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

const videoData = computed(() => mapContentToVideoCard(props.item))
const galleryData = computed(() => mapContentToGalleryCard(props.item))
const gameData = computed(() => mapContentToGameCard(props.item))
const literatureData = computed(() => mapContentToLiteratureBook(props.item))
// 异构列表不分榜，rank 传 0 占位（卡内不显示 rank）
const musicData = computed(() => mapContentToMusicTrack(props.item, 0))
</script>

<template>
  <div data-testid="mixed-content-card" class="mb-3 break-inside-avoid rounded-[var(--md-sys-shape-extra-large)]">
    <VideoCard v-if="variant === 'video'" :data="videoData" />
    <LiteratureBookCard v-else-if="variant === 'literature'" :data="literatureData" />
    <GameCard v-else-if="variant === 'game'" :data="gameData" />
    <MusicMiniCard v-else-if="variant === 'music'" :data="musicData" />
    <GalleryCard v-else :data="galleryData" />
  </div>
</template>
