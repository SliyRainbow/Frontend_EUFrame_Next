<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useI18n, useRequestFetch, useRuntimeConfig, useState } from '#imports'
import { useSeo } from '../composables/ui/useSeo'
import { useReducedMotion } from '../composables/ui/useReducedMotion'
import { useViewportPinnedBar } from '../composables/ui/useViewportPinnedBar'
import { useScrollPaddingOffset } from '../composables/ui/useScrollPadding'
import { useRequestScope } from '../composables/ui/useRequestScope'
import { useTabScrollMemory } from '../composables/ui/useTabScrollMemory'
import { scrollMainTo, suspendScrollAnchoring } from '../utils/scrollNavigation'
import { useContentFeed, type ContentFeedHandle } from '../composables/content/useContentFeed'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { useSiteSettings } from '../composables/system/useSiteSettings'
import { useUserTheme } from '../composables/theme/useUserTheme'
import { initialFeed, visibleFeeds } from '../features/theme/model/layout'
import { fetchRecommendations } from '../features/recommendation/api/recommendations'
import type { Fetcher } from '../services/http'
import HomeChannelTabIcon from '../components/content/home/HomeChannelTabIcon.vue'
import HomeFeedPanel from '../components/content/home/HomeFeedPanel.vue'

const HomeFollowingPanel = defineAsyncComponent(() => import('../components/content/home/HomeFollowingPanel.vue'))
const InterestOnboarding = defineAsyncComponent(() => import('../components/recommendation/InterestOnboarding.vue'))

const { t } = useI18n()
const config = useRuntimeConfig()
const siteSettings = useSiteSettings()

useSeo({
  title: () => t('seo.home.title'),
  description: () => siteSettings.site.value.description?.trim() || t('seo.home.description')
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

const CHANNEL_TABS: Record<ChannelKey, { testId: string, labelKey: string }> = {
  recommended: { testId: 'home-recommended-button', labelKey: 'home.recommended' },
  latest: { testId: 'home-latest-button', labelKey: 'home.latest' },
  following: { testId: 'home-following-button', labelKey: 'home.following' }
}

/**
 * 用户主题里的首页：频道的先后、显隐与先看哪个，横幅的样子，瀑布流的列数。没有主题就是站点默认。
 * 编辑主题时读的是草稿，这一页跟着实时变。
 */
const userTheme = useUserTheme()
const homeLayout = computed(() => userTheme.settings.value.home)
const tabs = computed(() => visibleFeeds(homeLayout.value.feeds).map(id => ({ id, ...CHANNEL_TABS[id] })))
const hero = computed(() => homeLayout.value.hero)
const heroImage = computed(() => hero.value.image ?? (siteSettings.site.value.homeHeroUrl?.trim() || '/home/hero.png'))

// 频道选择也进入 Nuxt state：返回首页时恢复用户上次浏览的 tab
const activeTab = useState<ChannelKey>('home-active-feed-tab', () => initialFeed(homeLayout.value.feeds))
/** 用户每次点击频道按钮递增序号以触发对应频道的语义微动效，首屏水合保持 0 不自动播放。 */
const tabBurstSeq = reactive<Record<ChannelKey, number>>({
  recommended: 0,
  latest: 0,
  following: 0
})
/**
 * 三个标签共用首页这一个滚动容器：各记各的位置，切回来还在原处（见 useTabScrollMemory）。
 * 在旧面板淡出、新面板显示出来之后才还原，否则还原的是旧面板的高度。
 */
const scrollMemory = useTabScrollMemory<ChannelKey>('home-feed-tab-scroll', {
  container: scrollContainer,
  stuckScrollTop
})

const TRANSITION_MS = 300
const panelPhase = reactive<Record<ChannelKey, 'shown' | 'fading' | 'hidden'>>({
  recommended: activeTab.value === 'recommended' ? 'shown' : 'hidden',
  latest: activeTab.value === 'latest' ? 'shown' : 'hidden',
  following: activeTab.value === 'following' ? 'shown' : 'hidden'
})
// 新面板进入时挂 fade-in 动画，播完移除以便下次切换复用
const entering = reactive<Record<ChannelKey, boolean>>({ recommended: false, latest: false, following: false })
let panelHideTimer: ReturnType<typeof setTimeout> | null = null
let panelEnterTimer: ReturnType<typeof setTimeout> | null = null

function clearPanelTimers() {
  if (panelHideTimer !== null) {
    clearTimeout(panelHideTimer)
    panelHideTimer = null
  }
  if (panelEnterTimer !== null) {
    clearTimeout(panelEnterTimer)
    panelEnterTimer = null
  }
}

function isFeedChannel(id: ChannelKey): id is FeedChannel {
  return id === 'recommended' || id === 'latest'
}

/**
 * 各频道面板在首次激活前不挂载：避免未点开过的频道在首屏渲染隐藏骨架屏、多余的 ResizeObserver 或发起请求。
 * 点开过一次之后即保持挂载（配合 v-show），切回来不必重建，取数也能在淡出动画期间就开始。
 */
const activatedChannels = reactive<Record<ChannelKey, boolean>>({
  recommended: activeTab.value === 'recommended',
  latest: activeTab.value === 'latest',
  following: activeTab.value === 'following'
})
watch(activeTab, (id) => {
  activatedChannels[id] = true
})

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
 * 会话或角色变化后重新加载当前频道，与认证生命周期插件的缓存失效条件保持一致。
 * 登录后的资料请求会补全角色；仅监听用户 ID 会遗漏这次失效，使正在加载的列表无法恢复。
 * 使用 post 调度，确保缓存失效完成后再发起请求。
 */
const auth = useAuthSession()
watch(auth.sessionKey, () => {
  scrollMemory.forget()
  snapScrollToStickyThreshold()
  const id = activeTab.value
  if (isFeedChannel(id)) void feeds[id].loadInitial()
}, { flush: 'post' })

/** 兴趣引导里选好了：服务端已作废旧的推荐，这里按新兴趣重取第一页。 */
function reloadRecommended() {
  snapScrollToStickyThreshold()
  void recommendedFeed.loadInitial()
}

/**
 * 换一换只属于「推荐」：服务端在热度前列里按新种子加权打乱，之后能接着往下翻。
 * 「最新」「关注」按时间倒序，打乱没有意义——那里要的是刷新。
 * 较新的一次换一换会让旧的作废（reshuffle 自己保证），这里只管按钮的转圈。
 */
const shuffling = ref(false)
const refreshSpinning = ref(false)
const shuffleSequence = ref(0)
const reducedMotion = useReducedMotion()
const shuffleRequests = useRequestScope(() => `${auth.sessionKey.value}:${activeTab.value}`)
const canShuffle = computed(() => activeTab.value === 'recommended')
/** 登录的人在「推荐」旁多一个推荐设置入口：个性化开关、兴趣标签、不想看的内容都从那里进。 */
const canManageRecommendations = computed(() => canShuffle.value && auth.isAuthenticated.value)
const activeShuffling = computed(() => canShuffle.value && shuffling.value)
const activeRefreshBusy = computed(() => canShuffle.value && (refreshSpinning.value || shuffling.value))

/** 关注频道的取数由面板按登录态自理，公共频道在首次进入或身份失效后按需拉取，保持已渲染浏览快照稳定。 */
async function ensureChannelLoaded(id: ChannelKey) {
  if (!isFeedChannel(id)) return
  await feeds[id].ensureLoaded()
}

async function selectTab(id: ChannelKey) {
  activatedChannels[id] = true
  if (id === activeTab.value) {
    tabBurstSeq[id]++
    return
  }
  const from = currentVisibleChannel()
  if (from === id) {
    clearPanelTimers()
    panelPhase[id] = 'shown'
    activeTab.value = id
    tabBurstSeq[id]++
    await ensureChannelLoaded(id)
    return
  }
  // 数据层立即切换：activeTab 驱动加载/高亮/active 状态，与动画并行
  scrollMemory.remember(from)
  activeTab.value = id
  tabBurstSeq[id]++
  void ensureChannelLoaded(id)
  panelPhase[from] = 'fading'
  clearPanelTimers()
  panelHideTimer = setTimeout(() => {
    panelHideTimer = null
    panelPhase[from] = 'hidden'
    panelPhase[id] = 'shown'
    entering[id] = false
    void nextTick().then(() => {
      entering[id] = true
      scrollMemory.restore(id)
    })
    panelEnterTimer = setTimeout(() => {
      panelEnterTimer = null
      entering[id] = false
    }, TRANSITION_MS + 50)
  }, TRANSITION_MS)
}

/** 若滚动位置已越过标签栏吸顶阈值，则归位至吸顶线以便从首行展示新批次；未越过头图时保持不动。 */
function snapScrollToStickyThreshold() {
  const container = scrollContainer()
  const stuckTop = stuckScrollTop()
  if (container && container.scrollTop > stuckTop) {
    container.scrollTop = stuckTop
  }
}

async function shuffleRecommended() {
  const sequence = ++shuffleSequence.value
  const request = shuffleRequests.begin(true)
  refreshSpinning.value = true
  const container = scrollContainer()
  const stuckTop = stuckScrollTop()
  const restoreAnchoring = container ? suspendScrollAnchoring(container, request.signal) : undefined

  try {
    // 已深滚越过吸顶线时，对齐分区页交互：先保持原列表高度平滑上滚至精确吸顶位（零头图漏缝），抵达后再切骨架洗牌
    if (container && container.scrollTop > stuckTop + 1) {
      if (container.scrollHeight > container.clientHeight) {
        const arrived = await scrollMainTo(container, stuckTop, {
          signal: request.signal,
          reducedMotion: reducedMotion.value
        })
        if (!arrived || !request.current()) return
      } else {
        container.scrollTop = stuckTop
      }
    }
    if (!request.current()) return
    shuffling.value = true
    await recommendedFeed.reshuffle()
  } catch {
    // 失败时保留当前这一批；提示由全局 http 钩子负责
  } finally {
    restoreAnchoring?.()
    request.finish()
    if (shuffleSequence.value === sequence) {
      shuffling.value = false
      refreshSpinning.value = false
    }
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
const channelPanelRef = ref<HTMLElement | null>(null)
const channelPanelSpacerRef = ref<HTMLElement | null>(null)
let stickyObserver: IntersectionObserver | null = null

const {
  isPinned: channelPanelPinned,
  pinnedStyle: channelPanelPinnedStyle,
  spacerStyle: channelPanelSpacerStyle,
  marginTopPx: channelPanelPinnedMarginTop
} = useViewportPinnedBar(channelPanelRef, channelPanelSpacerRef, {
  fullBleed: true,
  pinAtRest: false
})
useScrollPaddingOffset(channelPanelRef)

function scrollContainer(): HTMLElement | null {
  return channelPanelSentinel.value?.closest<HTMLElement>('[data-testid="app-content"]') ?? null
}

/**
 * 标签栏精确吸顶时的 scrollTop：标签栏通过负 top（-top-4 / sm:-top-5）抵消滚动容器上内边距，
 * 吸顶位置直接贴合滚动视口上沿（gap = 0），因此需滚过哨兵底边及标签栏自身上外边距（mt-2），不留头图缝隙。
 */
function stuckScrollTop(): number {
  const sentinel = channelPanelSentinel.value
  const container = scrollContainer()
  if (!sentinel || !container) return 0
  const panelMarginTop = channelPanelPinned.value
    ? channelPanelPinnedMarginTop.value
    : (channelPanelRef.value && typeof getComputedStyle === 'function'
        ? (Number.parseFloat(getComputedStyle(channelPanelRef.value).marginTop) || 0)
        : 0)
  const sentinelBottom = sentinel.getBoundingClientRect().top
    - container.getBoundingClientRect().top
    - container.clientTop
    + container.scrollTop
    + sentinel.offsetHeight
  return Math.max(0, Math.ceil(sentinelBottom + panelMarginTop))
}

function setupStickyObserver() {
  if (!channelPanelSentinel.value || typeof IntersectionObserver === 'undefined') return
  stickyObserver = new IntersectionObserver(
    ([entry]) => {
      if (entry) channelPanelStuck.value = !entry.isIntersecting
    },
    { root: scrollContainer(), threshold: 0, rootMargin: '-1px 0px 0px 0px' }
  )
  stickyObserver.observe(channelPanelSentinel.value)
}

onMounted(setupStickyObserver)
onBeforeUnmount(() => {
  clearPanelTimers()
  stickyObserver?.disconnect()
  stickyObserver = null
})
</script>

<template>
  <div data-testid="home-root">
    <div data-testid="home-hero-frame" class="-mx-4 -mt-4 sm:-mx-5 sm:-mt-5 lg:-mx-8">
      <!-- 氛围头图：背景 100% 铺满主区，内部标题文字对齐下方 96rem 居中内容列。 -->
      <section
        v-if="hero.display !== 'HIDDEN'"
        data-testid="home-hero"
        :data-display="hero.display"
        :data-custom-image="hero.image ? 'true' : undefined"
        :class="[
          'relative flex flex-col justify-end overflow-hidden bg-[var(--ef-scrim-surface)] px-4 text-[var(--ef-on-scrim)] sm:px-5 lg:px-8',
          hero.display === 'COMPACT' ? 'h-36 pb-6 sm:h-44 sm:pb-8' : 'h-52 pb-8 sm:h-64 sm:pb-10'
        ]"
      >
        <img
          loading="eager"
          fetchpriority="high"
          decoding="async"
          data-testid="home-hero-image"
          :src="heroImage"
          alt=""
          aria-hidden="true"
          class="absolute inset-0 h-full w-full object-cover"
        >
        <!-- 自己换的横幅图照原样显示，底部压一层暗色渐变托住白字 -->
        <div v-if="hero.image" data-testid="home-hero-scrim" aria-hidden="true" class="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
        <div class="relative mx-auto w-full max-w-[96rem]">
          <h1 data-testid="home-hero-title" class="text-3xl font-black tracking-tight sm:text-4xl">
            {{ hero.title ?? (siteSettings.site.value.siteName && siteSettings.site.value.siteName !== 'EUFrame' ? siteSettings.site.value.siteName : t('home.heroTitle')) }}
          </h1>
          <p data-testid="home-hero-subtitle" class="mt-2 text-xs font-bold tracking-[0.35em]">
            {{ hero.subtitle ?? (siteSettings.site.value.slogan?.trim() || t('home.heroSubtitle')) }}
          </p>
        </div>
      </section>
    </div>

    <div
      data-testid="home-content-surface"
      class="relative z-10"
    >
      <div ref="channelPanelSentinel" data-testid="home-channel-sentinel" aria-hidden="true" class="h-px w-full" />
      <div
        v-show="channelPanelPinned"
        ref="channelPanelSpacerRef"
        data-viewport-pinned-spacer="true"
        aria-hidden="true"
        class="pointer-events-none w-full"
        :style="channelPanelSpacerStyle"
      />
      <div
        ref="channelPanelRef"
        data-testid="home-channel-panel"
        :data-viewport-pinned="channelPanelPinned ? 'true' : undefined"
        :data-viewport-pinned-bleed="channelPanelPinned ? 'true' : undefined"
        :style="channelPanelPinnedStyle"
        :class="[
          'sticky -top-4 z-30 -mx-4 bg-[var(--md-sys-color-surface)] px-4 sm:-top-5 sm:-mx-5 sm:px-5 lg:-mx-8 lg:px-8',
          hero.display === 'HIDDEN' ? '' : 'mt-2'
        ]"
        :data-stuck="String(channelPanelStuck)"
      >
        <div class="mx-auto flex h-12 w-full max-w-[96rem] items-center justify-between gap-2 sm:h-14">
          <div
            data-testid="home-channel-tabs"
            role="group"
            class="home-channel-tabs inline-flex h-full min-w-0 items-center gap-1 overflow-x-auto sm:gap-2"
          >
            <button
              v-for="tab in tabs"
              :key="tab.id"
              :data-testid="tab.testId"
              :data-channel="tab.id"
              type="button"
              :aria-pressed="tab.id === activeTab"
              class="home-channel-tab relative inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 text-[0.9375rem] font-semibold sm:px-4"
              @click="selectTab(tab.id)"
            >
              <md-ripple />
              <HomeChannelTabIcon
                :channel="tab.id"
                :active="tab.id === activeTab"
                :burst-seq="tabBurstSeq[tab.id]"
              />
              <span>{{ t(tab.labelKey) }}</span>
            </button>
          </div>

          <div class="flex shrink-0 items-center gap-1">
            <NuxtLink
              v-if="canManageRecommendations"
              to="/account/recommendation"
              data-testid="home-manage-recommendations"
              class="home-toolbar-action relative inline-flex size-10 items-center justify-center overflow-hidden rounded-full"
              :aria-label="t('home.manageRecommendations')"
              :title="t('home.manageRecommendations')"
            >
              <md-ripple />
              <UIcon name="i-lucide-sliders-horizontal" class="size-4" />
            </NuxtLink>
            <button
              v-if="canShuffle"
              data-testid="home-refresh-button"
              type="button"
              class="home-toolbar-action relative inline-flex h-10 shrink-0 items-center gap-2 overflow-hidden whitespace-nowrap rounded-full px-3 text-[0.9375rem] font-semibold"
              :aria-busy="activeRefreshBusy"
              @click="shuffleRecommended"
            >
              <md-ripple />
              <UIcon
                name="i-lucide-refresh-cw"
                class="size-4"
                :class="activeRefreshBusy ? 'animate-spin' : ''"
              />
              <span class="sr-only sm:not-sr-only">{{ t('home.refresh') }}</span>
            </button>
          </div>
        </div>
      </div>

      <div class="mx-auto w-full max-w-[96rem]">
        <template v-if="activatedChannels.recommended">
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
            />
          </div>
        </template>
        <template v-if="activatedChannels.latest">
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
        </template>
        <!-- 各频道面板均在首次激活后才挂载（见 activatedChannels），之后配合 v-show 常驻 -->
        <template v-if="activatedChannels.following">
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
.home-channel-tabs {
  scrollbar-width: none;
}
.home-channel-tabs::-webkit-scrollbar {
  display: none;
}

.home-channel-tab,
.home-toolbar-action {
  background: transparent;
  color: var(--md-sys-color-on-surface-variant);
  cursor: pointer;
  --md-ripple-hover-color: var(--md-sys-color-on-surface);
  --md-ripple-pressed-color: var(--md-sys-color-primary);
  transition:
    color var(--ui-duration-fast) var(--md-motion-emphasized),
    background-color var(--ui-duration-fast) var(--md-motion-emphasized),
    transform 100ms var(--md-motion-emphasized);
}
.home-channel-tab:active {
  transform: scale(0.96);
}
.home-channel-tab[aria-pressed='false']:hover,
.home-toolbar-action:hover {
  background: var(--md-sys-color-surface-container-highest);
  color: var(--md-sys-color-on-surface);
}
.home-channel-tab[aria-pressed='true'] {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  --md-ripple-hover-color: var(--md-sys-color-on-secondary-container);
  --md-ripple-pressed-color: var(--md-sys-color-on-secondary-container);
}

.is-panel-entering {
  animation: euframe-panel-fade-in 300ms var(--md-motion-emphasized-decelerate) both;
}
@keyframes euframe-panel-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .home-channel-tab,
  .home-toolbar-action {
    transition: none;
  }
  .home-channel-tab:active {
    transform: none;
  }
  .is-panel-entering {
    animation: none;
  }
}
</style>
