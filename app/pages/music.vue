<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import PageHeader from '../components/content/common/PageHeader.vue'
import MusicTrackCard from '../components/content/cards/MusicTrackCard.vue'
import MusicMiniCard from '../components/content/cards/MusicMiniCard.vue'
import MusicTrackSkeleton from '../components/content/skeletons/MusicTrackSkeleton.vue'
import EmptyState from '../components/content/common/EmptyState.vue'
import InfiniteScrollSentinel from '../components/content/common/InfiniteScrollSentinel.vue'
import { useResourceFeed } from '../composables/content/useResourceFeed'
import { useSeo } from '../composables/ui/useSeo'
import { mapResourceToMusicTrack } from '../services/content/resource-feed-mappers'
import type { MusicTrackData } from '../mocks/sample-content'

// 音乐分区改造：抛弃旧的"playlist 彩块 + tracks 假数据 + charts 假榜单"三段式，
// 改成两段：
//   1. 精选条幅（featured）：取最新 6 条做封面优先的卡片，替代原"歌单彩块"
//   2. 曲目流（tracks）：剩余条目逐行展示 + 无限滚动
//
// 之所以丢掉 chart 段：后端 ResourceListDTO 里没有"榜单"实体，硬要拼一个就得
// 在前端瞎分组（按 like_count 排序、按 tags 切分），那都是假榜——还不如不显示。
// 真要做榜单，等后端有 /api/charts 接口或 sort=popular 的合理切片再加回来。
type FeedSkeletonItem = { id: string; __skeleton: true }
type ListItem = MusicTrackData | FeedSkeletonItem
function isSkeletonItem(item: ListItem): item is FeedSkeletonItem {
  return (item as FeedSkeletonItem).__skeleton === true
}

const { t } = useI18n()
const config = useRuntimeConfig()

const feed = useResourceFeed({
  type: 'music',
  sort: 'latest',
  size: 20,
  apiBase: config.public.apiBase,
  cacheKey: 'music-feed:latest'
})

useSeo({
  title: () => t('seo.music.title'),
  description: () => t('seo.music.description')
})

// 全表先映射成 MusicTrackData，再在两个 section 各取一片——
// rank 用 1-based index，跨 section 不重叠：featured 占 1-6，tracks 从 7 开始。
const allTracks = computed<MusicTrackData[]>(() =>
  feed.items.value.map((resource, idx) => mapResourceToMusicTrack(resource, idx + 1))
)

// 精选段：最新 6 条；不足时整段隐藏（避免只有 1-2 张卡时网格塌成一行半）
const FEATURED_COUNT = 6
const featuredTracks = computed(() => allTracks.value.slice(0, FEATURED_COUNT))
const tracksSection = computed(() => allTracks.value.slice(FEATURED_COUNT))

// loadMore 期间在曲目段尾部追加 4 条骨架行（紧凑列表，不需要更多）
const tracksListItems = computed<ListItem[]>(() => {
  const real: ListItem[] = tracksSection.value
  if (!feed.loadingMore.value) return real
  const skeletons: FeedSkeletonItem[] = []
  for (let i = 0; i < 4; i++) {
    skeletons.push({ id: `__skel_${i}`, __skeleton: true })
  }
  return [...real, ...skeletons]
})

const showContent = computed(() => allTracks.value.length > 0)
const showSkeleton = computed(() => !feed.loaded.value && allTracks.value.length === 0)
const showEmpty = computed(() => feed.loaded.value && allTracks.value.length === 0)
</script>

<template>
  <div>
    <PageHeader
      icon="i-lucide-music"
      :title="t('pages.music.title')"
      :description="t('pages.music.description')"
    />

    <!-- 首屏骨架：模拟"精选条幅 + 曲目列表"两段结构 -->
    <template v-if="showSkeleton">
      <section data-testid="music-featured-skeleton" class="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4 xl:grid-cols-6">
        <div v-for="i in 6" :key="i" class="flex flex-col gap-1.5">
          <div class="ef-shimmer aspect-square w-full rounded-md" />
          <div class="ef-shimmer h-3 w-4/5 rounded-full" />
          <div class="ef-shimmer h-2.5 w-2/3 rounded-full" />
        </div>
      </section>
      <section
        data-testid="music-tracks-skeleton"
        class="mt-6 space-y-1 rounded-lg bg-white p-2 ring-1 ring-slate-100 dark:bg-slate-900 dark:ring-slate-800"
      >
        <MusicTrackSkeleton v-for="i in 8" :key="i" />
      </section>
    </template>

    <EmptyState v-else-if="showEmpty" />

    <template v-if="showContent">
      <!-- 精选段：封面优先的卡片网格，替代旧版"歌单彩块"。
           用 [MusicMiniCard](../components/content/cards/MusicMiniCard.vue)——
           跟首页瀑布流的音乐卡是同一张，分区/首页视觉一致。 -->
      <section v-if="featuredTracks.length > 0" data-testid="music-featured" class="mt-3">
        <h2 class="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {{ t('pages.music.sections.playlists') }}
        </h2>
        <div class="grid grid-cols-3 gap-3 sm:grid-cols-4 xl:grid-cols-6">
          <MusicMiniCard
            v-for="track in featuredTracks"
            :key="track.id"
            data-testid="music-featured-card"
            :data="track"
          />
        </div>
      </section>

      <!-- 曲目段：紧凑列表 + 无限滚动 -->
      <section data-testid="music-tracks" class="mt-6">
        <h2 class="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {{ t('pages.music.sections.tracks') }}
        </h2>
        <div class="space-y-1 rounded-lg bg-white p-2 ring-1 ring-slate-100 dark:bg-slate-900 dark:ring-slate-800">
          <template v-for="item in tracksListItems" :key="item.id">
            <MusicTrackSkeleton v-if="isSkeletonItem(item)" />
            <MusicTrackCard v-else :data="item" />
          </template>
        </div>
        <InfiniteScrollSentinel
          data-testid="music-feed-sentinel"
          silent-loading
          :has-more="feed.hasMore.value"
          :loading-more="feed.loadingMore.value"
          @load-more="feed.loadMore"
        />
      </section>
    </template>
  </div>
</template>
