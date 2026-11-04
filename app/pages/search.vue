<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { navigateTo, useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import { useSiteSettings } from '../composables/system/useSiteSettings'
import PageHeader from '../components/content/common/PageHeader.vue'
import CardList from '../components/content/common/CardList.vue'
import EmptyState from '../components/content/common/EmptyState.vue'
import VideoCard from '../components/content/cards/VideoCard.vue'
import VisualCard from '../components/content/cards/VisualCard.vue'
import MusicTrackCard from '../components/content/cards/MusicTrackCard.vue'
import LiteratureBookCard from '../components/content/cards/LiteratureBookCard.vue'
import UserResultCard from '../components/content/cards/UserResultCard.vue'
import ForumSearchResultRow from '../components/forum/ForumSearchResultRow.vue'
import {
  SEARCH_TAB_TYPE_MAP,
  useSearchResults,
  type SearchTabKey
} from '../composables/content/useSearch'
import {
  mapSearchContentToFeedItem,
  type SearchTopicItem,
  type SearchUser
} from '../services/search/search'
import {
  mapContentToLiteratureBook,
  mapContentToMusicTrack,
  mapContentToVideoCard,
  mapContentToVisualCard
} from '../features/content/presentation/content-feed-mappers'
import { useSeo } from '../composables/ui/useSeo'
import type { VisualCardData } from '../types/content-cards'
import type { LiteratureBookData, VideoCardData } from '../types/content'
import type { MusicTrackData } from '../types/music'

interface SearchTabDef {
  key: SearchTabKey
  labelKey: string
  icon: string
}

const TABS: SearchTabDef[] = [
  { key: 'all', labelKey: 'search.tabs.all', icon: 'i-lucide-layers' },
  { key: 'video', labelKey: 'search.tabs.video', icon: 'i-lucide-video' },
  { key: 'music', labelKey: 'search.tabs.music', icon: 'i-lucide-music' },
  { key: 'literature', labelKey: 'search.tabs.literature', icon: 'i-lucide-book-open' },
  { key: 'gallery', labelKey: 'search.tabs.gallery', icon: 'i-lucide-image' },
  { key: 'topic', labelKey: 'search.tabs.topic', icon: 'i-lucide-message-square' },
  { key: 'user', labelKey: 'search.tabs.user', icon: 'i-lucide-users' }
]

const PAGE_SIZE = 20

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const config = useRuntimeConfig()
const siteSettings = useSiteSettings()
if (siteSettings.loaded.value && !siteSettings.isModuleEnabled('search')) void navigateTo('/', { replace: true })
onMounted(async () => {
  await siteSettings.ensureLoaded()
  if (!siteSettings.isModuleEnabled('search')) await navigateTo('/', { replace: true })
})

const apiBase = computed(() => config.public.apiBase as string | undefined)
const search = useSearchResults({ apiBase: apiBase.value })

const keyword = computed(() => {
  const raw = (route.query as Record<string, string | string[] | undefined>).q
  const value = Array.isArray(raw) ? raw[0] : raw
  return (value ?? '').trim()
})

// 搜索结果页：title 跟着 ?q 实时变；robots:noindex 防止用户搜索词被索引成无意义的长尾内容
useSeo({
  title: () => keyword.value
    ? t('seo.search.titleWithQuery', { q: keyword.value })
    : t('seo.search.title'),
  robots: 'noindex,follow'
})

const activeTab = computed<SearchTabKey>(() => {
  const raw = (route.query as Record<string, string | string[] | undefined>).tab
  const value = Array.isArray(raw) ? raw[0] : raw
  if (value && TABS.some((tab) => tab.key === value)) {
    return value as SearchTabKey
  }
  return 'all'
})

const currentPage = computed(() => {
  const raw = (route.query as Record<string, string | string[] | undefined>).page
  const value = Array.isArray(raw) ? raw[0] : raw
  const parsed = Number.parseInt(value ?? '1', 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1
})

const overview = computed(() => search.overview.value)
const contentPage = computed(() => search.contentPage.value)
const userPage = computed(() => search.userPage.value)
const videoOverviewCards = computed<VideoCardData[]>(() => overview.value.videos.map((r) => mapContentToVideoCard(mapSearchContentToFeedItem(r))))
const musicOverviewCards = computed<MusicTrackData[]>(() => overview.value.musics.map((r, index) => mapContentToMusicTrack(mapSearchContentToFeedItem(r), index + 1)))
const literatureOverviewBooks = computed<LiteratureBookData[]>(() => overview.value.literatures.map((r) => mapContentToLiteratureBook(mapSearchContentToFeedItem(r))))
const galleryOverviewCards = computed<VisualCardData[]>(() => overview.value.galleries.map((r) => mapContentToVisualCard(mapSearchContentToFeedItem(r))))
const userOverviewCards = computed<SearchUser[]>(() => overview.value.users)

// 视频/图库 tab 的列表数据：拆成两个职责单一的 computed，各自类型干净。
// 早先版本写成单个 verticalCards 返回 VideoCardData[] | VisualCardData[] 联合类型，
// 模板里再用 as 强转——既给 TS 制造了无法静态验证的分支，运行时模板里 as 还写反过
// （video 分支强转成 VisualCardData），是个潜在炸弹。拆开后两边都不需要 as。
const verticalVideoCards = computed<VideoCardData[]>(() => {
  const page = contentPage.value
  if (!page || activeTab.value !== 'video') return []
  return page.content.map((r) => mapContentToVideoCard(mapSearchContentToFeedItem(r)))
})

const verticalGalleryCards = computed<VisualCardData[]>(() => {
  const page = contentPage.value
  if (!page || activeTab.value !== 'gallery') return []
  return page.content.map((r) => mapContentToVisualCard(mapSearchContentToFeedItem(r)))
})

const verticalLiteratureBooks = computed<LiteratureBookData[]>(() => {
  const page = contentPage.value
  if (!page || activeTab.value !== 'literature') return []
  return page.content.map((r) => mapContentToLiteratureBook(mapSearchContentToFeedItem(r)))
})

const verticalMusic = computed<MusicTrackData[]>(() => {
  const page = contentPage.value
  if (!page || activeTab.value !== 'music') return []
  return page.content.map((r, index) => mapContentToMusicTrack(mapSearchContentToFeedItem(r), (currentPage.value - 1) * PAGE_SIZE + index + 1))
})

const userCards = computed<SearchUser[]>(() => userPage.value?.content ?? [])
const topicPage = computed(() => search.topicPage.value)
const topicRows = computed<SearchTopicItem[]>(() => topicPage.value?.content ?? [])

const totalElements = computed(() => {
  if (activeTab.value === 'user') return userPage.value?.totalElements ?? 0
  if (activeTab.value === 'topic') return topicPage.value?.totalElements ?? 0
  return contentPage.value?.totalElements ?? 0
})
const totalPages = computed(() => {
  if (activeTab.value === 'user') return userPage.value?.totalPages ?? 0
  if (activeTab.value === 'topic') return topicPage.value?.totalPages ?? 0
  return contentPage.value?.totalPages ?? 0
})

const hasOverviewResult = computed(() =>
  overview.value.videos.length > 0 ||
  overview.value.musics.length > 0 ||
  overview.value.literatures.length > 0 ||
  overview.value.galleries.length > 0 ||
  overview.value.topics.length > 0 ||
  overview.value.users.length > 0
)

const hasVerticalResult = computed(() => {
  if (activeTab.value === 'user') return userCards.value.length > 0
  if (activeTab.value === 'topic') return topicRows.value.length > 0
  return (contentPage.value?.content.length ?? 0) > 0
})

function viewAllText(count: number): string {
  return t('search.viewAll', { count })
}

function gotoTab(key: SearchTabKey) {
  if (key === activeTab.value) return
  void router.push({ path: '/search', query: { q: keyword.value, tab: key === 'all' ? undefined : key } })
}

function gotoPage(page: number) {
  if (page < 1 || page > totalPages.value || page === currentPage.value) return
  void router.push({ path: '/search', query: { q: keyword.value, tab: activeTab.value, page: String(page) } })
}

async function reload() {
  if (!keyword.value) {
    search.reset()
    return
  }
  if (activeTab.value === 'all') {
    await search.loadOverview(keyword.value)
  } else {
    await search.loadByType({
      keyword: keyword.value,
      type: SEARCH_TAB_TYPE_MAP[activeTab.value],
      page: currentPage.value,
      size: PAGE_SIZE
    })
  }
}

watch(
  () => [keyword.value, activeTab.value, currentPage.value] as const,
  () => {
    void reload()
  }
)

onMounted(() => {
  void reload()
})
</script>

<template>
  <div data-testid="search-page">
    <PageHeader
      icon="i-lucide-search"
      :title="t('search.title')"
      :description="keyword ? t('search.description', { keyword }) : t('search.descriptionEmpty')"
    />

    <nav data-testid="search-tabs" class="mt-2 flex flex-wrap items-center gap-2">
      <button
        v-for="tab in TABS"
        :key="tab.key"
        type="button"
        :data-testid="`search-tab-${tab.key}`"
        :data-active="String(tab.key === activeTab)"
        :class="[
          'inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition',
          tab.key === activeTab
            ? 'bg-blue-600 text-white dark:bg-blue-300 dark:text-[var(--md-sys-color-on-primary)] dark:hover:bg-blue-200 dark:hover:text-[var(--md-sys-color-on-primary-container)]'
            : 'bg-white text-slate-500 ring-1 ring-slate-100 hover:text-blue-600 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800 dark:hover:text-blue-300'
        ]"
        @click="gotoTab(tab.key)"
      >
        <UIcon :name="tab.icon" class="size-3.5" />
        {{ t(tab.labelKey) }}
      </button>
    </nav>

    <section v-if="!keyword" class="mt-6">
      <EmptyState :message="t('search.emptyKeyword')" />
    </section>

    <template v-else>
      <!-- 综合 Tab -->
      <section v-if="activeTab === 'all'" class="mt-6 space-y-8">
        <EmptyState v-if="!search.pending.value && !hasOverviewResult" :message="t('search.empty')" />
        <template v-else>
          <article v-if="overview.videos.length > 0" data-testid="search-overview-video" class="space-y-3">
            <header class="flex items-center justify-between">
              <h2 class="text-base font-bold text-slate-900 dark:text-slate-100">{{ t('search.tabs.video') }}</h2>
              <button
                type="button"
                data-testid="search-overview-video-more"
                class="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-300"
                @click="gotoTab('video')"
              >
                {{ viewAllText(overview.videoCount) }}
              </button>
            </header>
            <CardList :items="videoOverviewCards" variant="grid" grid-gap-class="gap-5">
              <template #default="{ item }">
                <VideoCard :data="(item as VideoCardData)" />
              </template>
            </CardList>
          </article>

          <article v-if="overview.musics.length > 0" data-testid="search-overview-music" class="space-y-3">
            <header class="flex items-center justify-between">
              <h2 class="text-base font-bold text-slate-900 dark:text-slate-100">{{ t('search.tabs.music') }}</h2>
              <button
                type="button"
                data-testid="search-overview-music-more"
                class="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-300"
                @click="gotoTab('music')"
              >
                {{ viewAllText(overview.musicCount) }}
              </button>
            </header>
            <div class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
              <MusicTrackCard v-for="track in musicOverviewCards" :key="track.id" :data="track" />
            </div>
          </article>

          <article v-if="overview.literatures.length > 0" data-testid="search-overview-literature" class="space-y-3">
            <header class="flex items-center justify-between">
              <h2 class="text-base font-bold text-slate-900 dark:text-slate-100">{{ t('search.tabs.literature') }}</h2>
              <button
                type="button"
                data-testid="search-overview-literature-more"
                class="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-300"
                @click="gotoTab('literature')"
              >
                {{ viewAllText(overview.literatureCount) }}
              </button>
            </header>
            <div class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              <LiteratureBookCard v-for="book in literatureOverviewBooks" :key="book.id" :data="book" />
            </div>
          </article>

          <article v-if="overview.galleries.length > 0" data-testid="search-overview-gallery" class="space-y-3">
            <header class="flex items-center justify-between">
              <h2 class="text-base font-bold text-slate-900 dark:text-slate-100">{{ t('search.tabs.gallery') }}</h2>
              <button
                type="button"
                data-testid="search-overview-gallery-more"
                class="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-300"
                @click="gotoTab('gallery')"
              >
                {{ viewAllText(overview.galleryCount) }}
              </button>
            </header>
            <CardList :items="galleryOverviewCards" variant="grid" grid-gap-class="gap-5">
              <template #default="{ item }">
                <VisualCard :data="(item as VisualCardData)" />
              </template>
            </CardList>
          </article>

          <article v-if="overview.topics.length > 0" data-testid="search-overview-topic" class="space-y-3">
            <header class="flex items-center justify-between">
              <h2 class="text-base font-bold text-slate-900 dark:text-slate-100">{{ t('search.tabs.topic') }}</h2>
              <button
                type="button"
                data-testid="search-overview-topic-more"
                class="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-300"
                @click="gotoTab('topic')"
              >
                {{ viewAllText(overview.topicCount) }}
              </button>
            </header>
            <div class="divide-y divide-slate-50 rounded-[var(--md-sys-shape-extra-large)] border border-slate-200 bg-white p-2 dark:divide-slate-800/60 dark:border-slate-800 dark:bg-slate-900">
              <ForumSearchResultRow v-for="topic in overview.topics" :key="topic.id" :data="topic" />
            </div>
          </article>

          <article v-if="overview.users.length > 0" data-testid="search-overview-user" class="space-y-3">
            <header class="flex items-center justify-between">
              <h2 class="text-base font-bold text-slate-900 dark:text-slate-100">{{ t('search.tabs.user') }}</h2>
              <button
                type="button"
                data-testid="search-overview-user-more"
                class="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-300"
                @click="gotoTab('user')"
              >
                {{ viewAllText(overview.userCount) }}
              </button>
            </header>
            <CardList :items="userOverviewCards" variant="grid" grid-gap-class="gap-5">
              <template #default="{ item }">
                <UserResultCard :data="(item as SearchUser)" />
              </template>
            </CardList>
          </article>
        </template>
      </section>

      <!-- 视频垂直 -->
      <section v-else-if="activeTab === 'video'" class="mt-6">
        <EmptyState v-if="!search.pending.value && !hasVerticalResult" :message="t('search.empty')" />
        <CardList v-else :items="verticalVideoCards" variant="grid" grid-gap-class="gap-5">
          <template #default="{ item }">
            <VideoCard :data="item" />
          </template>
        </CardList>
      </section>

      <!-- 音乐垂直 -->
      <section v-else-if="activeTab === 'music'" class="mt-6">
        <EmptyState v-if="!search.pending.value && !hasVerticalResult" :message="t('search.empty')" />
        <div v-else class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
          <MusicTrackCard v-for="track in verticalMusic" :key="track.id" :data="track" />
        </div>
      </section>

      <!-- 文学垂直 -->
      <section v-else-if="activeTab === 'literature'" data-testid="search-literature-list" class="mt-6">
        <EmptyState v-if="!search.pending.value && !hasVerticalResult" :message="t('search.empty')" />
        <div v-else class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          <LiteratureBookCard v-for="book in verticalLiteratureBooks" :key="book.id" :data="book" />
        </div>
      </section>

      <!-- 图库垂直 -->
      <section v-else-if="activeTab === 'gallery'" class="mt-6">
        <EmptyState v-if="!search.pending.value && !hasVerticalResult" :message="t('search.empty')" />
        <CardList v-else :items="verticalGalleryCards" variant="grid" grid-gap-class="gap-5">
          <template #default="{ item }">
            <VisualCard :data="item" />
          </template>
        </CardList>
      </section>

      <!-- 帖子垂直 -->
      <section v-else-if="activeTab === 'topic'" data-testid="search-topic-list" class="mt-6">
        <EmptyState v-if="!search.pending.value && !hasVerticalResult" :message="t('search.empty')" />
        <div v-else class="divide-y divide-slate-50 rounded-[var(--md-sys-shape-extra-large)] border border-slate-200 bg-white p-2 dark:divide-slate-800/60 dark:border-slate-800 dark:bg-slate-900">
          <ForumSearchResultRow v-for="topic in topicRows" :key="topic.id" :data="topic" />
        </div>
      </section>

      <!-- 用户垂直 -->
      <section v-else class="mt-6">
        <EmptyState v-if="!search.pending.value && !hasVerticalResult" :message="t('search.empty')" />
        <CardList v-else :items="userCards" variant="grid" grid-gap-class="gap-5">
          <template #default="{ item }">
            <UserResultCard :data="(item as SearchUser)" />
          </template>
        </CardList>
      </section>

      <!-- 分页 -->
      <nav
        v-if="activeTab !== 'all' && totalPages > 1"
        data-testid="search-pagination"
        class="mt-6 flex items-center justify-center gap-3 text-sm"
      >
        <button
          type="button"
          data-testid="search-pagination-prev"
          class="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 font-semibold text-slate-600 hover:border-blue-200 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
          :disabled="currentPage <= 1"
          @click="gotoPage(currentPage - 1)"
        >
          <UIcon name="i-lucide-chevron-left" class="size-4" />
          {{ t('search.pagePrev') }}
        </button>
        <span data-testid="search-pagination-info" class="text-xs font-semibold text-slate-500 dark:text-slate-400">
          {{ t('search.pageInfo', { page: currentPage, total: totalPages, count: totalElements }) }}
        </span>
        <button
          type="button"
          data-testid="search-pagination-next"
          class="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 font-semibold text-slate-600 hover:border-blue-200 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
          :disabled="currentPage >= totalPages"
          @click="gotoPage(currentPage + 1)"
        >
          {{ t('search.pageNext') }}
          <UIcon name="i-lucide-chevron-right" class="size-4" />
        </button>
      </nav>
    </template>
  </div>
</template>
