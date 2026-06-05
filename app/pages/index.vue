<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useSeo } from '../composables/ui/useSeo'
import { useResourceFeed } from '../composables/content/useResourceFeed'
import HomeFeedCard from '../components/content/cards/HomeFeedCard.vue'
import HomeFeedCardSkeleton from '../components/content/skeletons/HomeFeedCardSkeleton.vue'
import EmptyState from '../components/content/common/EmptyState.vue'
import InfiniteScrollSentinel from '../components/content/common/InfiniteScrollSentinel.vue'
import MasonryGrid from '../components/content/common/MasonryGrid.vue'
import type { ResourceListDTO, ResourceSort } from '../services/content/resource-feed'

// 瀑布流里 loadMore 期间塞几张占位骨架卡：用合成 item 注入，跟真实卡片共用
// 同一套最矮列追加算法，骨架自然落在视觉底端最矮列下方，比"页脚一行小转圈"
// 更贴近系统其它地方的骨架风格。
//
// 安全前提（曾经踩过坑）：
//   1. MasonryGrid 必须每次 relayout 全量重算，骨架卸载后不能留 colHeights 鬼影
//   2. 骨架 id 必须与真实数据 / 同批骨架两两不同，否则 v-for key 冲突会让算法
//      把同一张卡的高度累加两次 → 中间留大空白
// 当前 always-rebuild + `__skel_${i}` 唯一前缀，两条都满足。
//
// skelIndex 衔接 real.length 持续走 VARIANT_PATTERN 轮换——直接传 0 / i 的话
// 会让骨架全部命中 'video' 槽位（pattern[0]='video'），加载更多时满屏 16:9 视频骨架。
type FeedSkeletonItem = { id: string; __skeleton: true; skelIndex: number }
type FeedItem = ResourceListDTO | FeedSkeletonItem
function isSkeletonItem(item: FeedItem): item is FeedSkeletonItem {
  return (item as FeedSkeletonItem).__skeleton === true
}

const { t } = useI18n()
const config = useRuntimeConfig()

useSeo({
  title: () => t('seo.home.title'),
  description: () => t('seo.home.description')
})

// 首页"热门 / 最新"直接复用资源流，不带 type 过滤——后端按 sort 排序混合返回。
// "我的关注"目前后端没有"按关注关系筛选资源"的接口，先保留 tab 但禁用点击+提示，
// 等 /api/feeds/following 上线再点亮。这样我们可以不阻塞首屏先发版。
type ChannelKey = 'hot' | 'latest' | 'following'
const tabs: Array<{ id: ChannelKey; testId: string; icon: string; labelKey: string; disabled?: boolean }> = [
  { id: 'hot', testId: 'home-hot-button', icon: 'i-lucide-flame', labelKey: 'home.hot' },
  { id: 'latest', testId: 'home-latest-button', icon: 'i-lucide-clock-3', labelKey: 'home.latest' },
  { id: 'following', testId: 'home-following-button', icon: 'i-lucide-plus', labelKey: 'home.following', disabled: true }
]

const activeTab = ref<ChannelKey>('hot')

// useResourceFeed 内部用闭包持有 options 引用，每次 loadPage 都从 options 读取
// sort——所以这里必须传同一个 reactive 对象，再在 watch 里就地改属性，否则
// 切换 tab 后下次 fetch 仍会用初始 sort。
const feedOptions = reactive({
  sort: 'popular' as ResourceSort,
  size: 20,
  apiBase: config.public.apiBase,
  // 跨路由共享：详情页 → 返回首页时直接命中缓存的 items，免骨架闪烁。
  // tab 切换走 loadInitial() 主动刷新，不依赖此 key。
  cacheKey: 'home-feed'
})
const feed = useResourceFeed(feedOptions)

const sort = computed<ResourceSort>(() => activeTab.value === 'latest' ? 'latest' : 'popular')

watch(sort, (next) => {
  feedOptions.sort = next
  // 切 tab 是用户主动行为，需要新数据；loadInitial 会先清空 items 再 refresh，
  // 让 showSkeleton 翻 true 由骨架接管，避免"卡一拍再啪一下整片替换"。
  void feed.loadInitial()
})

const items = computed<ResourceListDTO[]>(() => feed.items.value)

// MasonryGrid 喂的是"真卡 + loadMore 骨架"的混合序列。
// loadingMore=false 时只返回真卡；翻 true 时尾部追加 6 张骨架走最矮列追加。
// loadingMore 落回 false 时骨架随 v-for 卸载，MasonryGrid 全量重算自动收回。
const masonryItems = computed<FeedItem[]>(() => {
  const real = items.value
  if (!feed.loadingMore.value) return real
  const skeletons: FeedSkeletonItem[] = []
  for (let i = 0; i < 6; i++) {
    skeletons.push({ id: `__skel_${i}`, __skeleton: true, skelIndex: real.length + i })
  }
  return [...real, ...skeletons]
})

const showContent = computed(() => items.value.length > 0)
// 骨架触发条件：还没成功加载过（首次访问） + 当前没数据。pending 不在判据里——
// 返回页面时 useAsyncData 命中 getCachedData，loaded 已被拨成 true，骨架不再闪。
const showSkeleton = computed(() => !feed.loaded.value && items.value.length === 0)
const showEmpty = computed(() => feed.loaded.value && items.value.length === 0 && !feed.error.value)
const showError = computed(() => !!feed.error.value && items.value.length === 0)

function selectTab(id: ChannelKey, disabled?: boolean) {
  if (disabled || id === activeTab.value) return
  activeTab.value = id
}

function refreshFeed() {
  // 软刷新：旧 items 留在 DOM 上让用户继续浏览，按钮自身转圈表示"刷新中"。
  // 新数据到位后整体替换。对齐 B 站"换一换"按钮的体感。
  void feed.softRefresh()
}

// channel panel 吸顶检测：用 IntersectionObserver 看一个 0px 高的"哨兵"
// 是否被滚出视口顶部——是的话 channel panel 就处于 sticky 粘住状态，加阴影/
// 边框提示用户"现在浮在内容上面"。比直接监听 scroll 事件性能好，也不用算坐标。
//
// 触发原理：哨兵被钉在 channel panel 上方第 1px，root 用 main 容器自身，
// rootMargin top:-1px 让"刚刚滚过 panel 顶边"的瞬间 isIntersecting 翻 false。
const channelPanelStuck = ref(false)
const channelPanelSentinel = ref<HTMLElement | null>(null)
let stickyObserver: IntersectionObserver | null = null

function setupStickyObserver() {
  if (!channelPanelSentinel.value || typeof IntersectionObserver === 'undefined') return
  // sticky 元素的滚动祖先是 AppShell 里那个 <main class="overflow-auto">；
  // 不传 root 会回落到 viewport，在我们这套布局里观察不到任何相交变化。
  const root = channelPanelSentinel.value.closest('[data-testid="app-content"]') as HTMLElement | null
  // panel 用 sticky -top-4：滚动祖先是 <main class="overflow-auto p-4">，
  // 它的 scroll port 顶边是 content-box 顶（也就是 padding-top 下面），不
  // 是 padding-box 顶。纯 top:0 会让 panel 卡在距 topbar 下沿 16px (sm 20px)
  // 的位置——这就是用户看到的间隙。负 top 把 panel "穿透"这层 padding 贴到
  // topbar 下沿。
  // 阴影状态判定线对齐：rootMargin 顶边向下收 16px，让"已吸顶"翻 true 的
  // 时刻和 panel 实际贴住 topbar 的时刻一致。sm 断点 padding 实际是 20px，
  // 差 4px 视觉上看不出来。
  stickyObserver = new IntersectionObserver(
    ([entry]) => {
      if (entry) channelPanelStuck.value = !entry.isIntersecting
    },
    { root, threshold: 0, rootMargin: '-16px 0px 0px 0px' }
  )
  stickyObserver.observe(channelPanelSentinel.value)
}

onMounted(() => {
  // useAsyncData 在 setup 阶段已经触发首次 fetch（命中缓存时同步返回，
  // 未命中时异步 settle 并自动管 pending），这里只负责 sticky 观察器。
  setupStickyObserver()
})

onBeforeUnmount(() => {
  stickyObserver?.disconnect()
  stickyObserver = null
})
</script>

<template>
  <div data-testid="home-root">
    <div data-testid="home-hero-frame" class="-mx-4 -mt-4 sm:-mx-5 sm:-mt-5">
      <!-- Sheet pull-up 设计：hero 用 sticky top-0 z-0 钉在 main 滚动容器的
           顶层背景，content-surface 用 relative z-10 + 负 margin + 圆角顶
           叠在它上面。用户往下滚动时，hero 视觉钉住，content sheet 从下方
           被"拉起"覆盖 hero——iOS 系统应用（设置 / Apple Music）常见的
           "lifted card on hero" 交互。
           副作用一并消除：原本在 hero 底部和 panel 之间的"暗带 / 缝隙"问题
           不复存在，因为视觉上 hero 不再有"底端"，它直接没入 content sheet。 -->
      <!-- sticky 参考线对齐：scroll 祖先是 <main class="overflow-auto p-4 sm:p-5">，
           其 content-box 顶 = padding-box 顶 + 16/20px。纯 top:0 会让 hero 钉在
           content-box 顶，跟 -mt-4 把 frame 拉到 padding-box 顶之间差出一条白带。
           用负 top 让 sticky 参考线下沉到 padding-box 顶，与顶栏严丝合缝。 -->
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
        <!-- 标题对比度遮罩：覆盖底部 2/3，从透明过渡到 slate-950/70。
             不要 inset-0 撑满，否则 hero 最底端会被染成纯黑色。 -->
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
        class="relative z-10 -mt-6 rounded-t-3xl bg-slate-50 px-4 pb-4 shadow-[0_-12px_32px_-16px_rgba(15,23,42,0.45)] dark:bg-slate-950 sm:-mt-8 sm:rounded-t-[2rem] sm:px-5"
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
              <UIcon v-if="tab.icon" :name="tab.icon" class="size-4" :class="tab.id === 'hot' ? 'text-orange-500' : ''" />
              {{ t(tab.labelKey) }}
            </button>
          </div>

          <button
            data-testid="home-refresh-button"
            type="button"
            class="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 text-[0.9375rem] font-semibold text-slate-500 transition hover:bg-white/70 hover:text-blue-500 disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-900"
            :disabled="feed.refreshing.value"
            @click="refreshFeed"
          >
            <UIcon
              :name="feed.refreshing.value ? 'i-lucide-loader-2' : 'i-lucide-refresh-cw'"
              class="size-4"
              :class="feed.refreshing.value ? 'animate-spin' : ''"
            />
            <span class="sr-only sm:not-sr-only">{{ t('home.refresh') }}</span>
          </button>
        </div>

        <section data-testid="home-feed-section" class="mt-6">
          <Transition name="home-feed" mode="out-in">
            <div
              v-if="showSkeleton"
              key="skeleton"
              data-testid="home-card-waterfall-skeleton"
              class="columns-2 gap-2 sm:columns-2 sm:gap-3 xl:columns-4"
            >
              <HomeFeedCardSkeleton v-for="i in 12" :key="i" :index="i" />
            </div>

            <MasonryGrid
              v-else-if="showContent"
              :key="`content-${activeTab}`"
              :items="masonryItems"
              :gap="8"
              :column-breakpoints="[
                { minWidth: 1280, columns: 4 },
                { minWidth: 0, columns: 2 }
              ]"
              data-testid="home-card-waterfall"
            >
              <template #default="{ item }">
                <!-- 真卡 vs loadMore 骨架同走最矮列追加；骨架挂在合成 id 上，
                     loadingMore 翻 false 时随 v-for 一并卸载，瀑布自动收回。
                     skelIndex 接着真实卡片数量继续往后跑 VARIANT_PATTERN，
                     避免骨架全部命中 'video' 槽位。 -->
                <HomeFeedCardSkeleton v-if="isSkeletonItem(item)" :index="item.skelIndex" />
                <HomeFeedCard v-else :item="item" />
              </template>
            </MasonryGrid>

            <EmptyState v-else-if="showEmpty" key="empty" />

            <div
              v-else-if="showError"
              key="error"
              data-testid="home-feed-error"
              class="flex flex-col items-center gap-3 py-16 text-slate-400"
            >
              <UIcon name="i-lucide-cloud-off" class="size-10" />
              <p class="text-sm">{{ (feed.error.value as Error)?.message || t('pages.common.empty') }}</p>
              <button
                type="button"
                data-testid="home-feed-retry"
                class="rounded-full border border-blue-100 bg-white px-4 py-2 text-sm font-semibold text-blue-600 shadow-sm transition hover:border-blue-200 hover:bg-blue-50 dark:border-blue-900/50 dark:bg-slate-900 dark:text-blue-300 dark:hover:bg-slate-800"
                @click="refreshFeed"
              >{{ t('home.refresh') }}</button>
            </div>
          </Transition>

          <InfiniteScrollSentinel
            v-if="showContent"
            data-testid="home-feed-sentinel"
            silent-loading
            :has-more="feed.hasMore.value"
            :loading-more="feed.loadingMore.value"
            @load-more="feed.loadMore"
          />
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* 切换 tab 时给 feed 区做一个轻量的淡入淡出 + 上移微动效，
   配合 watch 里的 items.value=[] 让骨架接管，让"热门 ↔ 最新"
   不再是硬切。mode="out-in" 保证旧的先离场再进场，避免重叠跳动。 */
.home-feed-enter-active,
.home-feed-leave-active {
  transition: opacity 200ms ease, transform 200ms ease;
}
.home-feed-enter-from {
  opacity: 0;
  transform: translateY(6px);
}
.home-feed-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
