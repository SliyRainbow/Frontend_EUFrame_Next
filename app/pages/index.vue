<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useI18n, useRequestFetch, useRuntimeConfig, useState } from '#imports'
import { useSeo } from '../composables/ui/useSeo'
import { useTabScrollMemory } from '../composables/ui/useTabScrollMemory'
import { useContentFeed, type ContentFeedHandle } from '../composables/content/useContentFeed'
import { useFeedRevalidation } from '../composables/content/useFeedRevalidation'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { useUserTheme } from '../composables/theme/useUserTheme'
import { initialFeed, visibleFeeds } from '../features/theme/model/theme-layout'
import { fetchRecommendations } from '../features/recommendation/api/recommendations'
import { useRecommendationCardFeedback } from '../composables/recommendation/useRecommendationCardFeedback'
import type { Fetcher } from '../services/http'
import HomeFeedPanel from '../components/content/home/HomeFeedPanel.vue'
import HomeFollowingPanel from '../components/content/home/HomeFollowingPanel.vue'
import InterestOnboarding from '../components/recommendation/InterestOnboarding.vue'

const { t } = useI18n()
const config = useRuntimeConfig()

useSeo({
  title: () => t('seo.home.title'),
  description: () => t('seo.home.description')
})

/**
 * 走 useContentFeed 的两个频道，游客也能看。
 * 「推荐」由推荐接口决定：登录且开着个性化的人按兴趣推荐，游客与关掉个性化的人是随时间衰减的热度；
 * 「最新」按发布时间。两者都随查看者的分级上限而变。
 */
type FeedChannel = 'recommended' | 'latest'
/**
 * 关注频道整份因人而异，必须登录，也不进任何共享缓存，所以它不是 FeedChannel——
 * 在类型上就分开，免得哪天有人顺手把它塞进 feeds 表里跟着一起预取、一起缓存。
 */
type ChannelKey = FeedChannel | 'following'

const CHANNEL_TABS: Record<ChannelKey, { testId: string; icon: string; labelKey: string }> = {
  recommended: { testId: 'home-recommended-button', icon: 'i-lucide-sparkles', labelKey: 'home.recommended' },
  latest: { testId: 'home-latest-button', icon: 'i-lucide-clock-3', labelKey: 'home.latest' },
  following: { testId: 'home-following-button', icon: 'i-lucide-users', labelKey: 'home.following' }
}

/**
 * 用户主题里的首页：频道的先后、显隐与先看哪个，横幅的样子，瀑布流的列数。没有主题就是站点默认。
 * 编辑主题时读的是草稿，这一页跟着实时变。
 */
const userTheme = useUserTheme()
const homeLayout = computed(() => userTheme.settings.value.home)
const tabs = computed(() => visibleFeeds(homeLayout.value.feeds).map(id => ({ id, ...CHANNEL_TABS[id] })))
const hero = computed(() => homeLayout.value.hero)
const heroImage = computed(() => hero.value.image ?? '/home/hero.png')

// 频道选择也进入 Nuxt state：返回首页时恢复用户上次浏览的 tab
const activeTab = useState<ChannelKey>('home-active-feed-tab', () => initialFeed(homeLayout.value.feeds))
/**
 * 三个标签共用首页这一个滚动容器：各记各的位置，切回来还在原处（见 useTabScrollMemory）。
 * 在旧面板淡出、新面板显示出来之后才还原，否则还原的是旧面板的高度。
 */
const scrollMemory = useTabScrollMemory<ChannelKey>('home-feed-tab-scroll', {
  container: scrollContainer,
  stuckScrollTop
})

const TRANSITION_MS = 300
/** 标签栏吸顶检测的偏移：滚动容器上内边距那么多（见 setupStickyObserver） */
const STICKY_OFFSET_PX = 16
const panelPhase = reactive<Record<ChannelKey, 'shown' | 'fading' | 'hidden'>>({
  recommended: activeTab.value === 'recommended' ? 'shown' : 'hidden',
  latest: activeTab.value === 'latest' ? 'shown' : 'hidden',
  following: activeTab.value === 'following' ? 'shown' : 'hidden'
})
// 新面板进入时挂 fade-in 动画，播完移除以便下次切换复用
const entering = reactive<Record<ChannelKey, boolean>>({ recommended: false, latest: false, following: false })
let panelHideTimer: ReturnType<typeof setTimeout> | null = null

function isFeedChannel(id: ChannelKey): id is FeedChannel {
  return id === 'recommended' || id === 'latest'
}

/**
 * 关注面板挂载之前一个请求都不发——它要登录才有数据，从没点开过的人不该为它付这次往返。
 * 点开过一次之后就和另外两个面板一样常驻：切回来不必重建，取数也能在淡出动画期间就开始。
 */
const followingActivated = ref(activeTab.value === 'following')
watch(activeTab, (id) => { if (id === 'following') followingActivated.value = true })

function currentVisibleChannel(): ChannelKey {
  // 过渡期间旧面板是 fading、新面板还是 hidden，所以任一时刻恰好只有一个不是 hidden
  return (Object.keys(panelPhase) as ChannelKey[]).find(key => panelPhase[key] !== 'hidden') ?? activeTab.value
}

// 服务端渲染时带上本次请求的登录态：首屏就是他自己的推荐，而不是先闪一屏游客的热度
const requestFetch = import.meta.server ? useRequestFetch() as Fetcher : undefined
// 进首页先看哪个频道（用户主题可以改成「最新」）就先取哪个、随首屏一起渲染；另一个点开时才取
const recommendedFeed = useContentFeed({
  sort: 'trending',
  size: 20,
  apiBase: config.public.apiBase,
  cacheKey: 'home-feed:recommended',
  immediate: activeTab.value === 'recommended',
  fetchFeed: (params, context) => fetchRecommendations(
    { cursor: params.cursor, size: params.size, seed: params.seed },
    { apiBase: params.apiBase, fetcher: requestFetch, signal: context?.signal }
  )
})
const latestFeed = useContentFeed({
  sort: 'latest',
  size: 20,
  apiBase: config.public.apiBase,
  cacheKey: 'home-feed:latest',
  immediate: activeTab.value === 'latest'
})
const feeds: Record<FeedChannel, ContentFeedHandle> = {
  recommended: recommendedFeed,
  latest: latestFeed
}
/**
 * 换了查看者（登录、登出、换账号）：生命周期插件已把全部列表作废，这里把正在显示的那个立刻清掉重取——
 * 登出后不能继续留着上一个人的推荐。flush: 'post' 保证排在插件的作废之后，重取不会被作废掐断。
 */
const auth = useAuthSession()
watch(() => auth.currentUser.value?.id ?? null, (next, previous) => {
  if (next === previous) return
  scrollMemory.forget()
  const id = activeTab.value
  if (isFeedChannel(id)) void feeds[id].loadInitial()
}, { flush: 'post' })

/**
 * 「不感兴趣」只放在按他本人兴趣排的推荐上：游客和关掉个性化的人看到的是热度排序，说了也不会有任何变化。
 * 由服务端在每页里告知（personalized），不在前端猜。
 */
const cardFeedback = useRecommendationCardFeedback()
const recommendedCardFeedback = computed(() => recommendedFeed.personalized.value ? cardFeedback : undefined)

/** 兴趣引导里选好了：服务端已作废旧的推荐，这里按新兴趣重取第一页。 */
function reloadRecommended() {
  void recommendedFeed.loadInitial()
}

const recommendedRevalidation = useFeedRevalidation(recommendedFeed, { active: () => activeTab.value === 'recommended' })
const latestRevalidation = useFeedRevalidation(latestFeed, { active: () => activeTab.value === 'latest' })
const revalidations: Record<FeedChannel, { revalidate: () => Promise<void> }> = {
  recommended: recommendedRevalidation,
  latest: latestRevalidation
}

/**
 * 换一换只属于「推荐」：服务端在热度前列里按新种子加权打乱，之后能接着往下翻。
 * 「最新」「关注」按时间倒序，打乱没有意义——那里要的是刷新。
 * 较新的一次换一换会让旧的作废（reshuffle 自己保证），这里只管按钮的转圈。
 */
const shuffling = ref(false)
const shuffleSequence = ref(0)
const canShuffle = computed(() => activeTab.value === 'recommended')
/** 登录的人在「推荐」旁多一个推荐设置入口：个性化开关、兴趣标签、不想看的内容都从那里进。 */
const canManageRecommendations = computed(() => canShuffle.value && auth.isAuthenticated.value)
const activeShuffling = computed(() => canShuffle.value && shuffling.value)

/** 关注频道的取数由面板按登录态自理，公共频道则在这里预热。 */
async function ensureChannelLoaded(id: ChannelKey) {
  if (!isFeedChannel(id)) return
  await feeds[id].ensureLoaded()
  await revalidations[id].revalidate()
}

async function selectTab(id: ChannelKey) {
  if (id === activeTab.value) return
  const from = currentVisibleChannel()
  if (from === id) {
    if (panelHideTimer) {
      clearTimeout(panelHideTimer)
      panelHideTimer = null
    }
    panelPhase[id] = 'shown'
    activeTab.value = id
    await ensureChannelLoaded(id)
    return
  }
  // 数据层立即切换：activeTab 驱动加载/高亮/active 状态，与动画并行
  scrollMemory.remember(from)
  activeTab.value = id
  void ensureChannelLoaded(id)
  panelPhase[from] = 'fading'
  if (panelHideTimer) clearTimeout(panelHideTimer)
  panelHideTimer = setTimeout(() => {
    panelHideTimer = null
    panelPhase[from] = 'hidden'
    panelPhase[id] = 'shown'
    entering[id] = false
    void nextTick().then(() => {
      entering[id] = true
      scrollMemory.restore(id)
    })
    setTimeout(() => { entering[id] = false }, TRANSITION_MS + 50)
  }, TRANSITION_MS)
}

async function shuffleRecommended() {
  const sequence = ++shuffleSequence.value
  shuffling.value = true
  try {
    await recommendedFeed.reshuffle()
  } catch {
    // 失败时保留当前这一批；提示由全局 http 钩子负责
  } finally {
    if (shuffleSequence.value === sequence) shuffling.value = false
  }
}

// 正在看的频道被主题藏了（编辑主题时就会发生）：换到第一个看得见的
watch(tabs, (shown) => {
  if (!shown.some(tab => tab.id === activeTab.value)) void selectTab(shown[0]!.id)
})

// channel panel 吸顶检测：用 IntersectionObserver 看一个 0px 高的哨兵是否被滚出
// main 滚动容器顶部，避免 scroll 监听和手工坐标计算。
const channelPanelStuck = ref(false)
const channelPanelSentinel = ref<HTMLElement | null>(null)
let stickyObserver: IntersectionObserver | null = null

function scrollContainer(): HTMLElement | null {
  return channelPanelSentinel.value?.closest<HTMLElement>('[data-testid="app-content"]') ?? null
}

/** 标签栏刚好吸顶时的 scrollTop：哨兵刚滚出容器顶部偏移线的那一刻，与下面的吸顶检测同一个口径。 */
function stuckScrollTop(): number {
  const sentinel = channelPanelSentinel.value
  const container = scrollContainer()
  if (!sentinel || !container) return 0
  const sentinelTop = sentinel.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop
  return Math.max(0, Math.ceil(sentinelTop - STICKY_OFFSET_PX + sentinel.offsetHeight))
}

function setupStickyObserver() {
  if (!channelPanelSentinel.value || typeof IntersectionObserver === 'undefined') return
  stickyObserver = new IntersectionObserver(
    ([entry]) => {
      if (entry) channelPanelStuck.value = !entry.isIntersecting
    },
    { root: scrollContainer(), threshold: 0, rootMargin: `-${STICKY_OFFSET_PX}px 0px 0px 0px` }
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
        v-if="hero.display !== 'HIDDEN'"
        data-testid="home-hero"
        :data-display="hero.display"
        :data-custom-image="hero.image ? 'true' : undefined"
        :class="[
          'sticky -top-4 z-0 flex flex-col justify-end overflow-hidden bg-slate-900 px-6 text-white sm:-top-5 sm:px-10',
          hero.display === 'COMPACT' ? 'h-36 pb-10 sm:h-44 sm:pb-12' : 'h-60 pb-12 sm:h-72 sm:pb-14'
        ]"
      >
        <img
          data-testid="home-hero-image"
          :src="heroImage"
          alt=""
          aria-hidden="true"
          class="absolute inset-0 h-full w-full object-cover"
        >
        <!-- 自己换的横幅图照原样显示，底部压一层暗色渐变托住白字 -->
        <div v-if="hero.image" data-testid="home-hero-scrim" aria-hidden="true" class="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
        <div class="relative">
          <h1 data-testid="home-hero-title" class="text-3xl font-black tracking-tight sm:text-4xl">
            {{ hero.title ?? t('home.heroTitle') }}
          </h1>
          <p data-testid="home-hero-subtitle" class="mt-2 text-xs font-bold tracking-[0.35em]">
            {{ hero.subtitle ?? t('home.heroSubtitle') }}
          </p>
        </div>
      </section>

      <div
        data-testid="home-content-surface"
        :class="[
          'relative z-10 bg-slate-50 px-4 dark:bg-slate-950 sm:px-5',
          hero.display === 'HIDDEN' ? '' : '-mt-6 sm:-mt-8'
        ]"
      >
        <div ref="channelPanelSentinel" data-testid="home-channel-sentinel" aria-hidden="true" class="h-px w-full" />
        <div
          data-testid="home-channel-panel"
          class="sticky -top-4 z-30 -mx-4 mt-2 flex h-12 items-center justify-between gap-2 bg-[var(--md-sys-color-surface)] px-4 sm:-top-5 sm:-mx-5 sm:h-14 sm:px-5"
          :data-stuck="String(channelPanelStuck)"
        >
          <div data-testid="home-channel-tabs" class="inline-flex min-w-0 items-center gap-1 overflow-x-auto sm:gap-2">
            <button
              v-for="tab in tabs"
              :key="tab.id"
              :data-testid="tab.testId"
              type="button"
              class="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 text-[0.9375rem] font-semibold transition hover:bg-white/70 hover:text-blue-500 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-blue-300 sm:px-4"
              :class="tab.id === activeTab ? 'bg-blue-50 font-bold text-blue-600 dark:bg-blue-950/40 dark:text-blue-300' : 'text-slate-500'"
              @click="selectTab(tab.id)"
            >
              <UIcon v-if="tab.icon" :name="tab.icon" class="size-4" :class="tab.id === 'recommended' ? 'text-orange-500' : ''" />
              {{ t(tab.labelKey) }}
            </button>
          </div>

          <div class="flex shrink-0 items-center gap-1">
            <NuxtLink
              v-if="canManageRecommendations"
              to="/account/recommendation"
              data-testid="home-manage-recommendations"
              class="inline-flex size-10 items-center justify-center rounded-full text-slate-500 transition hover:bg-white/70 hover:text-blue-500 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-blue-300"
              :aria-label="t('home.manageRecommendations')"
              :title="t('home.manageRecommendations')"
            >
              <UIcon name="i-lucide-sliders-horizontal" class="size-4" />
            </NuxtLink>
            <button
              v-if="canShuffle"
              data-testid="home-refresh-button"
              type="button"
              class="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 text-[0.9375rem] font-semibold text-slate-500 transition hover:bg-white/70 hover:text-blue-500 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-blue-300"
              :aria-busy="activeShuffling"
              @click="shuffleRecommended"
            >
              <UIcon
                :name="activeShuffling ? 'i-lucide-loader-2' : 'i-lucide-refresh-cw'"
                class="size-4"
                :class="activeShuffling ? 'animate-spin' : ''"
              />
              <span class="sr-only sm:not-sr-only">{{ t('home.refresh') }}</span>
            </button>
          </div>
        </div>

        <div
          v-show="panelPhase.recommended !== 'hidden'"
          data-testid="home-feed-stage-recommended"
          class="transition-opacity duration-300"
          :class="[
            panelPhase.recommended === 'fading' ? 'opacity-0' : '',
            entering.recommended ? 'is-panel-entering' : ''
          ]"
        >
          <InterestOnboarding v-if="auth.isAuthenticated.value" @completed="reloadRecommended" />
          <HomeFeedPanel
            channel="recommended"
            :feed="recommendedFeed"
            :active="activeTab === 'recommended'"
            :columns="homeLayout.columns"
            :shuffling="activeShuffling"
            :card-feedback="recommendedCardFeedback"
          />
        </div>
        <div
          v-show="panelPhase.latest !== 'hidden'"
          data-testid="home-feed-stage-latest"
          class="transition-opacity duration-300"
          :class="[
            panelPhase.latest === 'fading' ? 'opacity-0' : '',
            entering.latest ? 'is-panel-entering' : ''
          ]"
        >
          <HomeFeedPanel
            channel="latest"
            :feed="latestFeed"
            :active="activeTab === 'latest'"
            :columns="homeLayout.columns"
          />
        </div>
        <!-- 关注面板要点开过才挂载（见 followingActivated），之后与另外两个面板同样常驻 -->
        <template v-if="followingActivated">
          <div
            v-show="panelPhase.following !== 'hidden'"
            data-testid="home-feed-stage-following"
            class="transition-opacity duration-300"
            :class="[
              panelPhase.following === 'fading' ? 'opacity-0' : '',
              entering.following ? 'is-panel-entering' : ''
            ]"
          >
            <HomeFollowingPanel :active="activeTab === 'following'" />
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.is-panel-entering {
  animation: euframe-panel-fade-in 300ms ease-out both;
}
@keyframes euframe-panel-fade-in {
  from { opacity: 0 }
  to { opacity: 1 }
}
</style>
