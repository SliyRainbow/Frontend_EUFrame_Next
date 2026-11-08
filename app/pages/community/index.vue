<script setup lang="ts">
/**
 * 社区讨论（论坛）首页：帖子流（置顶区 + 游标翻页）。
 * 版块切换完全交给侧栏"社区讨论"子菜单（?board=slug），页面不再放版块 tab；
 * 选中某个版块时顶部展示该版块的信息卡（简介/统计/关注）。
 * 发帖统一走创作者中心 /creator/new?type=FORUM。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRoute, navigateTo } from '#imports'
import PageHeader from '../../components/content/common/PageHeader.vue'
import EmptyState from '../../components/content/common/EmptyState.vue'
import ForumBoardCard from '../../components/forum/ForumBoardCard.vue'
import ForumBoardCardSkeleton from '../../components/forum/ForumBoardCardSkeleton.vue'
import ForumTopicItem from '../../components/forum/ForumTopicItem.vue'
import ForumTopicItemSkeleton from '../../components/forum/ForumTopicItemSkeleton.vue'
import { useForumBoards } from '../../composables/forum/useForumBoards'
import { useForumModeration } from '../../composables/forum/useForumModeration'
import { useForumTopics } from '../../composables/forum/useForumTopics'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useAuthDialog } from '../../composables/auth/useAuthDialog'
import { useSeo } from '../../composables/ui/useSeo'
import type { ForumTopicFilter, ForumTopicSort } from '../../services/forum/forum'

/** 模块级常量：activeFilter 的白名单校验在 setup 顶部就要用到。 */
const FILTER_TABS: Array<{ key: ForumTopicFilter, labelKey: string }> = [
  { key: 'all', labelKey: 'forum.filter.all' },
  { key: 'featured', labelKey: 'forum.filter.featured' },
  { key: 'question', labelKey: 'forum.filter.question' },
  { key: 'solved', labelKey: 'forum.filter.solved' },
  { key: 'poll', labelKey: 'forum.filter.poll' },
  { key: 'following', labelKey: 'forum.filter.following' }
]

const { t } = useI18n()
const route = useRoute()
const { isAuthenticated } = useAuthSession()
const { openAuthDialog } = useAuthDialog()

useSeo({
  title: () => t('seo.forum.index.title'),
  description: () => t('seo.forum.index.description')
})

// immediate：SSR 直出版块卡、客户端跳转 onMounted 兜底，页面无需手动 load
const { setFollowing: setBoardFollowing, following, findBySlug, loaded: boardsLoaded } = useForumBoards({ immediate: true })
// 治理权限只决定要不要显示"待审队列"入口，拉失败静默降级（见 useForumModeration）
const { hasAnyAuthority } = useForumModeration({ immediate: true })

const activeBoard = computed<string | null>(() => {
  const value = route.query.board
  const slug = Array.isArray(value) ? value[0] : value
  return typeof slug === 'string' && slug ? slug : null
})
const currentBoard = computed(() => findBySlug(activeBoard.value))
const sort = ref<ForumTopicSort>('latest-reply')

/**
 * 栏目筛选走 URL（?filter=），这样"精华""问答"这些栏目可以被分享和收藏，
 * 前进/后退也符合预期；排序仍是纯前端态（属于查看偏好，不值得进历史）。
 */
const activeFilter = computed<ForumTopicFilter>(() => {
  const value = route.query.filter
  const key = Array.isArray(value) ? value[0] : value
  return FILTER_TABS.some(tab => tab.key === key) ? key as ForumTopicFilter : 'all'
})

// 首屏加载由 useForumTopics 内部的 useAsyncData 接管：SSR 直出、客户端跳转由骨架屏兜底
const {
  pinned, items, hasMore, pending, loadingMore, error,
  refresh, loadMore
} = useForumTopics(activeBoard, sort, activeFilter)

// 兼容旧的 ?compose=1 入口：发帖已统一到创作者中心
watch(() => route.query.compose, (value) => {
  if (value === '1') navigateTo('/creator/new?type=FORUM', { replace: true })
}, { immediate: true })

function openComposer() {
  if (isAuthenticated.value) navigateTo('/creator/new?type=FORUM')
  else openAuthDialog('login', { redirect: '/creator/new?type=FORUM' })
}

async function onFollowBoard() {
  if (!isAuthenticated.value) {
    openAuthDialog('login')
    return
  }
  if (currentBoard.value) await setBoardFollowing(currentBoard.value.slug, !currentBoard.value.followed)
}

const sortTabs: Array<{ key: ForumTopicSort, labelKey: string }> = [
  { key: 'latest-reply', labelKey: 'forum.sort.latestReply' },
  { key: 'newest', labelKey: 'forum.sort.newest' },
  { key: 'hot', labelKey: 'forum.sort.hot' },
  { key: 'score', labelKey: 'forum.sort.score' }
]

/** 栏目筛选，对齐老站论坛首页。following 只对登录用户有意义，游客不显示。 */
const visibleFilterTabs = computed(() =>
  FILTER_TABS.filter(tab => tab.key !== 'following' || isAuthenticated.value))

function pickFilter(key: ForumTopicFilter) {
  if (key === activeFilter.value) return
  const query = { ...route.query }
  if (key === 'all') delete query.filter
  else query.filter = key
  // 换栏目要回到第一页，cursor 不在 URL 里，refresh 由 composable 的 watch 触发
  navigateTo({ path: route.path, query })
}
</script>

<template>
  <div>
    <!-- 选中版块时版块卡即页头，不再重复渲染标题行（用路由参数判断，避免 SSR 首帧闪现） -->
    <PageHeader
      v-if="!activeBoard"
      icon="i-lucide-message-square"
      :title="t('forum.title')"
      :description="t('forum.description')"
    />

    <ForumBoardCard
      v-if="currentBoard"
      :board="currentBoard"
      :following="following"
      class="mt-2"
      @follow="onFollowBoard"
    />
    <!-- 版块目录还没就绪时先占位，避免卡片迟到插入把帖子列表往下顶 -->
    <ForumBoardCardSkeleton v-else-if="activeBoard && !boardsLoaded" class="mt-2" />

    <!-- 帖子列表卡片：栏目筛选 + 排序 tab + 发帖入口 + 置顶区 + 时间线 -->
    <section class="mt-2 rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900">
      <!-- 栏目（精华/问答/投票/我关注的）与排序是两个正交维度，分两行避免混成一排 -->
      <div
        data-testid="forum-filter-tabs"
        class="flex flex-wrap items-center gap-1.5 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800"
      >
        <button
          v-for="tab in visibleFilterTabs"
          :key="tab.key"
          type="button"
          :data-filter-key="tab.key"
          :aria-pressed="activeFilter === tab.key ? 'true' : 'false'"
          :class="[
            'rounded-full px-3 py-1 text-xs transition-colors duration-150',
            activeFilter === tab.key
              ? 'bg-blue-600 font-semibold text-white'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
          ]"
          @click="pickFilter(tab.key)"
        >
          {{ t(tab.labelKey) }}
        </button>
      </div>
      <div class="flex items-center gap-1 border-b border-slate-100 px-4 pt-1.5 dark:border-slate-800">
        <button
          v-for="tab in sortTabs"
          :key="tab.key"
          type="button"
          :class="[
            '-mb-px border-b-2 px-3 py-2.5 text-sm transition-colors duration-150',
            sort === tab.key
              ? 'border-blue-600 font-semibold text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
          ]"
          @click="sort = tab.key"
        >
          {{ t(tab.labelKey) }}
        </button>
        <!-- 版主/管理员：待审队列入口。列表流只查已发布，本版待审帖只能从这里进 -->
        <NuxtLink
          v-if="hasAnyAuthority"
          to="/community/moderation"
          data-testid="forum-queue-link"
          class="ml-auto mb-1 inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs text-slate-500 transition-colors hover:bg-slate-100 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <UIcon name="i-lucide-clipboard-check" class="size-3.5" />
          {{ t('forum.moderation.queue.entry') }}
        </NuxtLink>
        <button
          type="button"
          data-testid="forum-compose-button"
          :class="[
            'mb-1 inline-flex h-8 items-center gap-1.5 rounded-full bg-blue-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-blue-700 dark:bg-blue-500',
            hasAnyAuthority ? 'ml-1.5' : 'ml-auto'
          ]"
          @click="openComposer"
        >
          <UIcon name="i-lucide-pen-line" class="size-3.5" />
          {{ t('forum.compose') }}
        </button>
      </div>

      <!-- 版块/排序切换的内容过渡 -->
      <Transition name="forum-list" mode="out-in">
        <div :key="`${activeBoard ?? 'all'}:${activeFilter}:${sort}`">
          <!-- 首屏/切换骨架：行结构对齐 ForumTopicItem -->
          <div v-if="pending" class="p-1" data-testid="forum-skeleton" aria-hidden="true">
            <ForumTopicItemSkeleton v-for="n in 8" :key="n" />
          </div>

          <div v-else-if="error" class="flex flex-col items-center gap-3 py-12 text-slate-400">
            <p class="text-sm">{{ t('forum.loadFailed') }}</p>
            <button type="button" data-testid="forum-retry" class="text-sm text-blue-600 hover:underline" @click="refresh">
              {{ t('forum.retry') }}
            </button>
          </div>

          <template v-else>
            <div v-if="pinned.length" class="border-b border-slate-50 bg-blue-50/40 px-2 py-1.5 dark:border-slate-800/60 dark:bg-slate-800/30">
              <ForumTopicItem v-for="topic in pinned" :key="topic.id" :topic="topic" />
            </div>

            <div class="divide-y divide-slate-50 px-2 dark:divide-slate-800/60">
              <ForumTopicItem v-for="topic in items" :key="topic.id" :topic="topic" />
            </div>

            <EmptyState v-if="!pinned.length && !items.length" :message="t('forum.empty')" class="py-10" />

            <div v-else class="flex justify-center py-4">
              <button
                v-if="hasMore"
                type="button"
                data-testid="forum-load-more"
                :disabled="loadingMore"
                class="h-10 rounded-full bg-slate-100 px-5 text-sm text-slate-600 transition-colors hover:bg-slate-200 disabled:opacity-60 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                @click="loadMore"
              >
                {{ loadingMore ? t('forum.loadingMore') : t('forum.loadMore') }}
              </button>
              <p v-else class="py-2 text-xs text-slate-400">{{ t('forum.noMore') }}</p>
            </div>
          </template>
        </div>
      </Transition>
    </section>
  </div>
</template>

<style scoped>
.forum-list-enter-active,
.forum-list-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}
.forum-list-enter-from {
  opacity: 0;
  transform: translateY(8px);
}
.forum-list-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
@media (prefers-reduced-motion: reduce) {
  .forum-list-enter-active,
  .forum-list-leave-active {
    transition-duration: 0.01ms;
  }
}
</style>
