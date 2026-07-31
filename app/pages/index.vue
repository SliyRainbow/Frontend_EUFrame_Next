<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useI18n, useRuntimeConfig, useState } from '#imports'
import { useSeo } from '../composables/ui/useSeo'
import { useContentFeed, type ContentFeedHandle } from '../composables/content/useContentFeed'
import { useFeedRevalidation } from '../composables/content/useFeedRevalidation'
import { fetchDiscoveryContent } from '../features/content/api/content-discovery'
import HomeFeedPanel from '../components/content/home/HomeFeedPanel.vue'

const { t } = useI18n()
const config = useRuntimeConfig()

useSeo({
  title: () => t('seo.home.title'),
  description: () => t('seo.home.description')
})

type FeedChannel = 'popular' | 'latest'
type ChannelKey = FeedChannel | 'following'

const tabs: Array<{ id: ChannelKey; testId: string; icon: string; labelKey: string; disabled?: boolean }> = [
  { id: 'popular', testId: 'home-hot-button', icon: 'i-lucide-flame', labelKey: 'home.hot' },
  { id: 'latest', testId: 'home-latest-button', icon: 'i-lucide-clock-3', labelKey: 'home.latest' },
  { id: 'following', testId: 'home-following-button', icon: 'i-lucide-plus', labelKey: 'home.following', disabled: true }
]

// 频道选择也进入 Nuxt state：返回首页时恢复用户上次浏览的 tab；following 在接口
// 上线前仍只作为 disabled 占位，不会成为有效 activeTab。
const activeTab = useState<FeedChannel>('home-active-feed-tab', () => 'popular')
const popularFeed = useContentFeed({
  sort: 'popular',
  size: 20,
  apiBase: config.public.apiBase,
  cacheKey: 'home-feed:popular',
  immediate: true
})
const latestFeed = useContentFeed({
  sort: 'latest',
  size: 20,
  apiBase: config.public.apiBase,
  cacheKey: 'home-feed:latest',
  immediate: false
})
const feeds: Record<FeedChannel, ContentFeedHandle> = {
  popular: popularFeed,
  latest: latestFeed
}
const popularRevalidation = useFeedRevalidation(popularFeed, { active: () => activeTab.value === 'popular' })
const latestRevalidation = useFeedRevalidation(latestFeed, { active: () => activeTab.value === 'latest' })
const revalidations: Record<FeedChannel, { revalidate: () => Promise<void> }> = {
  popular: popularRevalidation,
  latest: latestRevalidation
}

// spinner 和请求序号按频道隔离。换一换开始时捕获目标 channel/feed，切 tab 不会
// 把响应写进新频道；同频道较新的随机请求会让旧响应失效。
const shuffling = reactive<Record<FeedChannel, boolean>>({ popular: false, latest: false })
const randomSequence: Record<FeedChannel, number> = { popular: 0, latest: 0 }
const activeShuffling = computed(() => shuffling[activeTab.value])

async function selectTab(id: ChannelKey, disabled?: boolean) {
  if (disabled || id === 'following') return
  // 先切可见面板，再触发按需加载；已访问频道 ensureLoaded 会直接命中 snapshot。
  activeTab.value = id
  await feeds[id].ensureLoaded()
  await revalidations[id].revalidate()
}

async function shuffleActiveFeed() {
  const channel = activeTab.value
  const targetFeed = feeds[channel]
  const sequence = ++randomSequence[channel]
  shuffling[channel] = true
  try {
    const randomItems = await fetchDiscoveryContent({ size: 20, apiBase: config.public.apiBase })
    if (randomSequence[channel] !== sequence) return

    targetFeed.replaceSnapshot({
      items: randomItems,
      nextCursor: null,
      hasMore: false,
      loaded: true
    })
  } catch {
    // 随机失败保留当前 snapshot；初始加载与分页错误分别由 HomeFeedPanel 重试。
  } finally {
    if (randomSequence[channel] === sequence) shuffling[channel] = false
  }
}

// channel panel 吸顶检测：用 IntersectionObserver 看一个 0px 高的哨兵是否被滚出
// main 滚动容器顶部，避免 scroll 监听和手工坐标计算。
const channelPanelStuck = ref(false)
const channelPanelSentinel = ref<HTMLElement | null>(null)
let stickyObserver: IntersectionObserver | null = null

function setupStickyObserver() {
  if (!channelPanelSentinel.value || typeof IntersectionObserver === 'undefined') return
  const root = channelPanelSentinel.value.closest('[data-testid="app-content"]') as HTMLElement | null
  stickyObserver = new IntersectionObserver(
    ([entry]) => {
      if (entry) channelPanelStuck.value = !entry.isIntersecting
    },
    { root, threshold: 0, rootMargin: '-16px 0px 0px 0px' }
  )
  stickyObserver.observe(channelPanelSentinel.value)
}

onMounted(setupStickyObserver)
onBeforeUnmount(() => {
  stickyObserver?.disconnect()
  stickyObserver = null
})
</script>

<template>
  <div data-testid="home-root">
    <div data-testid="home-hero-frame" class="-m-4 sm:-m-5">
      <!-- Sheet pull-up：hero 固定在滚动背景，content surface 以负 margin 覆盖。 -->
      <section
        data-testid="home-hero"
        class="sticky -top-4 z-0 flex h-60 flex-col justify-end overflow-hidden bg-slate-900 px-6 pb-12 text-white sm:-top-5 sm:h-72 sm:px-10 sm:pb-14"
      >
        <img
          data-testid="home-hero-image"
          src="/home/hero.png"
          alt=""
          aria-hidden="true"
          class="absolute inset-0 h-full w-full object-cover"
        >
        <div class="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-slate-950/70 via-slate-950/30 to-transparent" />
        <div class="relative">
          <h1 class="text-3xl font-black italic tracking-tight drop-shadow-md sm:text-4xl">
            {{ t('home.heroTitle') }}
          </h1>
          <p class="mt-2 text-xs font-bold tracking-[0.35em] text-white/85 drop-shadow">
            {{ t('home.heroSubtitle') }}
          </p>
        </div>
      </section>

      <div
        data-testid="home-content-surface"
        class="relative z-10 -mt-6 rounded-t-3xl bg-slate-50 px-4 shadow-[0_-12px_32px_-16px_rgba(15,23,42,0.45)] dark:bg-slate-950 sm:-mt-8 sm:rounded-t-[2rem] sm:px-5"
      >
        <div ref="channelPanelSentinel" data-testid="home-channel-sentinel" aria-hidden="true" class="h-px w-full" />
        <div
          data-testid="home-channel-panel"
          class="sticky -top-4 z-30 -mx-4 mt-2 flex h-12 items-center justify-between gap-2 bg-slate-50/95 px-4 backdrop-blur transition-shadow dark:bg-slate-950/95 sm:-top-5 sm:-mx-5 sm:h-14 sm:px-5"
          :class="channelPanelStuck ? 'shadow-[0_8px_16px_-12px_rgba(15,23,42,0.35)] ring-1 ring-slate-900/5 dark:ring-white/5' : ''"
          :data-stuck="String(channelPanelStuck)"
        >
          <div data-testid="home-channel-tabs" class="inline-flex min-w-0 items-center gap-1 overflow-x-auto sm:gap-2">
            <button
              v-for="tab in tabs"
              :key="tab.id"
              :data-testid="tab.testId"
              type="button"
              class="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 text-[0.9375rem] font-semibold transition hover:bg-white/70 hover:text-blue-500 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-slate-500 dark:text-slate-300 dark:hover:bg-slate-900 sm:px-4"
              :class="tab.id === activeTab ? 'bg-blue-50 font-bold text-blue-600 dark:bg-blue-950/40 dark:text-blue-300' : 'text-slate-500'"
              :disabled="tab.disabled"
              @click="selectTab(tab.id, tab.disabled)"
            >
              <UIcon v-if="tab.icon" :name="tab.icon" class="size-4" :class="tab.id === 'popular' ? 'text-orange-500' : ''" />
              {{ t(tab.labelKey) }}
            </button>
          </div>

          <button
            data-testid="home-refresh-button"
            type="button"
            class="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 text-[0.9375rem] font-semibold text-slate-500 transition hover:bg-white/70 hover:text-blue-500 dark:text-slate-300 dark:hover:bg-slate-900"
            :aria-busy="activeShuffling"
            @click="shuffleActiveFeed"
          >
            <UIcon
              :name="activeShuffling ? 'i-lucide-loader-2' : 'i-lucide-refresh-cw'"
              class="size-4"
              :class="activeShuffling ? 'animate-spin' : ''"
            />
            <span class="sr-only sm:not-sr-only">{{ t('home.refresh') }}</span>
          </button>
        </div>

        <!-- 两个 panel 常驻，切回已访问频道不重建卡片；仅 active panel 挂哨兵。 -->
        <HomeFeedPanel
          v-show="activeTab === 'popular'"
          channel="popular"
          :feed="popularFeed"
          :active="activeTab === 'popular'"
        />
        <HomeFeedPanel
          v-show="activeTab === 'latest'"
          channel="latest"
          :feed="latestFeed"
          :active="activeTab === 'latest'"
        />
      </div>
    </div>
  </div>
</template>
