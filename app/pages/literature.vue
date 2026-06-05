<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import PageHeader from '../components/content/common/PageHeader.vue'
import LiteratureBookCard from '../components/content/cards/LiteratureBookCard.vue'
import LiteratureBookCardSkeleton from '../components/content/skeletons/LiteratureBookCardSkeleton.vue'
import EmptyState from '../components/content/common/EmptyState.vue'
import InfiniteScrollSentinel from '../components/content/common/InfiniteScrollSentinel.vue'
import { useResourceFeed } from '../composables/content/useResourceFeed'
import { useSeo } from '../composables/ui/useSeo'
import { mapResourceToLiteratureBook } from '../services/content/resource-feed-mappers'
import type { LiteratureBookData } from '../types/content'

// 文学分区分两段：
//   1. "编辑荐读" hero：左大封面 + 长简介 + 作者/字数/估读 + tags + 数据条；右侧"同时在读" 3 本
//      仿微信读书/Medium 那种"详读 vs 速览"的双层信息密度
//   2. "最新作品"网格：横版书卡 1/2/3 列断点 + 无限滚动
type FeedSkeletonItem = { id: string; __skeleton: true }
type ListItem = LiteratureBookData | FeedSkeletonItem
function isSkeletonItem(item: ListItem): item is FeedSkeletonItem {
  return (item as FeedSkeletonItem).__skeleton === true
}

const { t } = useI18n()
const config = useRuntimeConfig()

const feed = useResourceFeed({
  type: 'literature',
  sort: 'latest',
  size: 20,
  apiBase: config.public.apiBase,
  cacheKey: 'literature-feed:latest'
})

useSeo({
  title: () => t('seo.literature.title'),
  description: () => t('seo.literature.description')
})

const items = computed(() => feed.items.value.map(mapResourceToLiteratureBook))

// "编辑荐读"窄竖版小书架：仿 Goodreads / 微信读书发现页的"一排小封面"——
// 单卡仅封面 + 一行标题 + 一行作者，靠"窄竖 + 横滚"的形态跟下面横版书卡区分，
// 而不是把横版卡放大。不足 5 本时整段隐藏。
//
// 注意：策展位 = items 的子集，不从主列表里"切掉"——后端 seed 总数有限时
// 切掉会导致"最新作品"为空。Steam/TapTap 一样：精选位也出现在全量列表里，重叠正常。
const FEATURED_COUNT = 8
const featuredItems = computed(() => items.value.slice(0, FEATURED_COUNT))
const featuredReady = computed(() => featuredItems.value.length >= 5)
const gridItems = computed(() => items.value)

// 兜底封面调色板：跟 LiteratureBookCard / ReadingCard 同一套灰调，保持系列统一
const FALLBACK_PALETTES: Array<{ from: string; to: string }> = [
  { from: '#e2e8f0', to: '#cbd5e1' },
  { from: '#e7e5e4', to: '#d6d3d1' },
  { from: '#dde7f0', to: '#bfd3e6' },
  { from: '#e8e1ec', to: '#cdbcd6' },
  { from: '#ecd9d4', to: '#d8b8b0' },
  { from: '#ddead4', to: '#bbd6ad' }
]
function fallbackBg(title: string): string {
  const idx = title.charCodeAt(0) % FALLBACK_PALETTES.length
  const p = FALLBACK_PALETTES[idx]!
  return `linear-gradient(135deg, ${p.from} 0%, ${p.to} 100%)`
}

const listItems = computed<ListItem[]>(() => {
  const real: ListItem[] = gridItems.value
  if (!feed.loadingMore.value) return real
  const skeletons: FeedSkeletonItem[] = []
  for (let i = 0; i < 4; i++) {
    skeletons.push({ id: `__skel_${i}`, __skeleton: true })
  }
  return [...real, ...skeletons]
})

const showContent = computed(() => items.value.length > 0)
const showSkeleton = computed(() => !feed.loaded.value && items.value.length === 0)
const showEmpty = computed(() => feed.loaded.value && items.value.length === 0)
</script>

<template>
  <div>
    <PageHeader
      icon="i-lucide-book-open"
      :title="t('pages.literature.title')"
      :description="t('pages.literature.description')"
    />

    <template v-if="showSkeleton">
      <section data-testid="literature-hero-skeleton" class="mt-3">
        <div class="ef-shimmer mb-2 h-3 w-24 rounded-full" />
        <div class="flex gap-3 overflow-hidden">
          <div v-for="i in 6" :key="i" class="flex w-28 shrink-0 flex-col gap-1.5">
            <div class="ef-shimmer aspect-[3/4] rounded-md" />
            <div class="ef-shimmer h-3 w-4/5 rounded-full" />
            <div class="ef-shimmer h-2.5 w-2/3 rounded-full" />
          </div>
        </div>
      </section>
      <section
        data-testid="literature-skeleton"
        class="mt-6 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3"
      >
        <LiteratureBookCardSkeleton v-for="i in 9" :key="i" />
      </section>
    </template>

    <EmptyState v-else-if="showEmpty" />

    <template v-if="showContent">
      <!-- "编辑荐读"窄竖版小书架：纯封面 + 标题 + 作者，横滚浏览。
           跟下面横版书卡是两种完全不同的形态（窄 vs 宽），不是把同一种卡放大。 -->
      <section
        v-if="featuredReady"
        data-testid="literature-featured"
        class="mt-3"
      >
        <div class="mb-2 flex items-baseline gap-2 px-1">
          <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {{ t('pages.literature.sections.editor') }}
          </h2>
          <span class="text-[11px] text-slate-400 dark:text-slate-500">
            {{ t('pages.literature.sections.editorSubtext') }}
          </span>
        </div>
        <div
          data-testid="literature-featured-rail"
          class="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 [scrollbar-width:thin]"
        >
          <a
            v-for="item in featuredItems"
            :key="item.id"
            href="#"
            class="group flex w-28 shrink-0 snap-start flex-col gap-1.5 sm:w-32"
          >
            <div
              class="relative aspect-[3/4] w-full overflow-hidden rounded-md shadow-sm ring-1 ring-slate-900/10 transition group-hover:shadow-md dark:ring-white/10"
              :style="item.coverUrl ? undefined : { background: fallbackBg(item.title) }"
            >
              <img
                v-if="item.coverUrl"
                class="absolute inset-0 h-full w-full object-cover"
                :src="item.coverUrl"
                :alt="item.title"
                loading="lazy"
              >
              <div class="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-black/25 mix-blend-multiply dark:bg-black/40" />
              <div class="pointer-events-none absolute inset-y-0 right-0 w-px bg-white/30" />
            </div>
            <div class="line-clamp-1 text-xs font-semibold text-slate-900 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400">
              {{ item.title }}
            </div>
            <div class="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
              <img
                v-if="item.avatarUrl"
                class="size-3.5 shrink-0 rounded-full object-cover"
                :src="item.avatarUrl"
                :alt="item.author"
                loading="lazy"
              >
              <span
                v-else
                class="grid size-3.5 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
              >
                <UIcon name="i-lucide-user" class="size-2" />
              </span>
              <span class="truncate">{{ item.author }}</span>
            </div>
          </a>
        </div>
      </section>

      <section data-testid="literature-latest" class="mt-6">
        <h2 class="mb-2 px-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
          {{ t('pages.literature.sections.latest') }}
        </h2>
        <div
          data-testid="literature-book-grid"
          class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3"
        >
          <template v-for="item in listItems" :key="item.id">
            <LiteratureBookCardSkeleton v-if="isSkeletonItem(item)" />
            <LiteratureBookCard v-else :data="item" />
          </template>
        </div>
        <InfiniteScrollSentinel
          data-testid="literature-feed-sentinel"
          silent-loading
          :has-more="feed.hasMore.value"
          :loading-more="feed.loadingMore.value"
          @load-more="feed.loadMore"
        />
      </section>
    </template>
  </div>
</template>
