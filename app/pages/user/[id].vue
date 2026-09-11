<script setup lang="ts">
/**
 * 用户主页（公开）：横幅 + 头像 + 昵称 + 操作按钮 + 内容 tab。
 *
 * 操作按钮放在名片右侧（aside-actions slot）：
 * - 自己看：单按钮"用户中心"（与 account 的"个人主页"按钮形状/位置对齐）
 * - 别人看：关注 + 私信
 *
 * 作品、收藏、评论与关注数据均由正式 API 加载。
 */
import { computed, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRoute, useRouter } from '#imports'
import ProfileHero from '../../components/shared/ProfileHero.vue'
import ReportDialog from '../../components/common/ReportDialog.vue'
import SmileyText from '../../components/common/SmileyText.vue'
import UserContentCard from '../../components/content/cards/UserContentCard.vue'
import ForumTopicItem from '../../components/forum/ForumTopicItem.vue'
import EmptyState from '../../components/content/common/EmptyState.vue'
import VideoCardSkeleton from '../../components/content/skeletons/VideoCardSkeleton.vue'
import CommentItemSkeleton from '../../components/content/skeletons/CommentItemSkeleton.vue'
import UserCardSkeleton from '../../components/content/skeletons/UserCardSkeleton.vue'
import { useAuthNavigation } from '../../composables/auth/useAuthNavigation'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useFollow } from '../../composables/user/useFollow'
import { useReportDialog } from '../../composables/moderation/useReportDialog'
import { usePublicProfile } from '../../composables/user/usePublicProfile'
import { useUserContent, type UserContentTabKey } from '../../composables/user/useUserContent'
import { useSeo } from '../../composables/ui/useSeo'
import { safeImageUrl } from '../../composables/ui/useSafeUrl'
import { resolveArticleDetailRoute } from '../../features/content/presentation/article-detail-route'
import type { UserContentItem } from '../../features/content/api/user-content'
import type { ForumTopicSummary } from '../../services/forum/forum'

definePageMeta({
  layout: 'default'
})

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { currentUser, isAuthenticated } = useAuthSession()
const { goToAuthPage } = useAuthNavigation()
const feedback = useFeedback()

const userId = computed(() => Array.isArray(route.params.id) ? route.params.id[0] : route.params.id)
const { profile, pending, error, setFollowed } = usePublicProfile(userId)
const { toggle: toggleFollow, pending: followBusy } = useFollow()
const report = useReportDialog()

const isSelf = computed(() => Boolean(currentUser.value && profile.value && String(currentUser.value.id) === String(profile.value.id)))

useSeo({
  title: () => profile.value?.nickname ?? '',
  description: () => {
    const p = profile.value
    if (!p) return ''
    return p.bio
      ? t('seo.user.descriptionWithBio', { nickname: p.nickname, bio: p.bio })
      : t('seo.user.descriptionFallback', { nickname: p.nickname })
  },
  image: () => profile.value?.avatar ?? null,
  ogType: 'profile'
})

interface TabDef {
  key: UserContentTabKey
  labelKey: string
  icon: string
}
const tabs: TabDef[] = [
  { key: 'works',     labelKey: 'userHome.tabs.works',     icon: 'i-lucide-layout-grid' },
  { key: 'posts',     labelKey: 'userHome.tabs.posts',     icon: 'i-lucide-message-square-text' },
  { key: 'favorites', labelKey: 'userHome.tabs.favorites', icon: 'i-lucide-bookmark' },
  { key: 'comments',  labelKey: 'userHome.tabs.comments',  icon: 'i-lucide-message-square' },
  { key: 'followers', labelKey: 'userHome.tabs.followers', icon: 'i-lucide-users' }
]
const activeTab = ref<UserContentTabKey>('works')

const content = useUserContent()

/**
 * Tab 后挂的数字 badge：来自 profile 上的字段。
 * 收藏/评论用 commentCount/favoriteCount；粉丝用 followerCount。
 * 作品计数来自 Content 模块，不包含未来 Forum 模块中的帖子。
 */
function tabCount(key: UserContentTabKey): number {
  const p = profile.value
  if (!p) return 0
  switch (key) {
    case 'works':     return Math.max(0, p.contentCount ?? 0)
    case 'posts':     return p.postCount ?? 0
    case 'favorites': return p.favoriteCount ?? 0
    case 'comments':  return p.commentCount ?? 0
    case 'followers': return p.followerCount ?? 0
  }
}

/** 切换 user/[id] 路径时清掉所有 tab 缓存，避免上一个用户的数据串到下一个 */
watch(userId, (id) => {
  content.reset()
  activeTab.value = 'works'
  if (id) void loadTab('works', id)
}, { immediate: true })

/** 切 tab 时按需加载——已加载过的 slot 内部会短路，不会重发 */
watch(activeTab, (key) => {
  const id = userId.value
  if (id) void loadTab(key, id)
})

async function loadTab(key: UserContentTabKey, id: number | string) {
  switch (key) {
    case 'works':     return content.loadWorks(id)
    case 'posts':     return content.loadPosts(id)
    case 'favorites': return content.loadFavorites(id)
    case 'comments':  return content.loadComments(id)
    case 'followers': return content.loadFollowers(id)
  }
}

async function loadMoreActive() {
  const id = userId.value
  if (!id) return
  switch (activeTab.value) {
    case 'works':     return content.loadMoreWorks(id)
    case 'posts':     return content.loadMorePosts(id)
    case 'favorites': return content.loadMoreFavorites(id)
    case 'comments':  return content.loadMoreComments(id)
    case 'followers': return content.loadMoreFollowers(id)
  }
}

/** 当前 tab 的状态切片，模板里读这个判定 loading/empty/list 三态 */
const activeSlot = computed(() => {
  switch (activeTab.value) {
    case 'works':     return content.works
    case 'posts':     return content.posts
    case 'favorites': return content.favorites
    case 'comments':  return content.comments
    case 'followers': return content.followers
    default: return content.works
  }
})

const showTabSkeleton = computed(() => activeSlot.value.pending.value && !activeSlot.value.loaded.value)
const showTabEmpty    = computed(() => activeSlot.value.loaded.value && activeSlot.value.items.value.length === 0)

const hasMoreActive = computed(() => {
  switch (activeTab.value) {
    case 'works':     return content.hasMoreWorks()
    case 'posts':     return content.hasMorePosts()
    case 'favorites': return content.hasMoreFavorites()
    case 'comments':  return content.hasMoreComments()
    case 'followers': return content.hasMoreFollowers()
    default: return false
  }
})

function commentRoute(articleType: string, articleId: string | number, commentId: string | number) {
  const path = resolveArticleDetailRoute(articleType, articleId)
  return path ? { path, query: { comment: String(commentId) }, hash: `#comment-${commentId}` } : null
}

async function onFollowToggle() {
  if (!profile.value) return
  if (!isAuthenticated.value) {
    void goToAuthPage('login')
    return
  }
  const before = profile.value.followed ?? false
  setFollowed(!before)
  try {
    const result = await toggleFollow(profile.value.id)
    setFollowed(result.followed)
    feedback.success(result.followed ? t('feedback.actions.followed') : t('feedback.actions.unfollowed'))
  } catch {
    setFollowed(before)
  }
}

function goAccount() {
  void router.push('/account')
}

/**
 * 私信入口：跳到 /messages?with=<id>&name=<昵称>，由 messages 页面在 setup 阶段读取 query 打开会话。
 * name 参数让 seedConversation 用真名占位，避免会话列表先显示"用户 N"再被后端覆盖的闪烁。
 * 未登录时拉起登录弹窗，避免到了 /messages 再被路由守卫弹回。
 */
function onMessage() {
  if (!profile.value) return
  if (!isAuthenticated.value) {
    void goToAuthPage('login')
    return
  }
  void router.push({
    path: '/messages',
    query: { with: String(profile.value.id), name: profile.value.nickname }
  })
}
</script>

<template>
  <div data-testid="user-home" class="mx-auto w-full max-w-6xl">
    <div v-if="pending && !profile" class="py-16 text-center text-sm text-slate-400">
      {{ t('common.loading') }}
    </div>

    <div v-else-if="error && !profile" class="rounded-lg border border-red-100 bg-red-50 p-8 text-center text-red-600 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
      {{ t('userHome.loadFailed') }}
    </div>

    <template v-else-if="profile">
      <ProfileHero :profile="profile">
        <template #aside-actions>
          <div class="flex flex-wrap items-center gap-2">
            <button
              v-if="isSelf"
              type="button"
              class="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              @click="goAccount"
            >
              <UIcon name="i-lucide-settings" class="size-3.5" />
              {{ t('userHome.actions.editAccount') }}
            </button>
            <template v-else>
              <button
                type="button"
                :disabled="followBusy"
                :aria-pressed="profile.followed ? 'true' : 'false'"
                class="inline-flex h-9 items-center gap-1.5 rounded-md border px-4 text-sm font-semibold transition disabled:cursor-not-allowed"
                :class="profile.followed
                  ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                  : 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800 dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200'"
                @click="onFollowToggle"
              >
                <UIcon :name="profile.followed ? 'i-lucide-user-check' : 'i-lucide-user-plus'" class="size-3.5" />
                {{ profile.followed ? t('userHome.actions.following') : t('userHome.actions.follow') }}
              </button>
              <button
                type="button"
                class="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                @click="onMessage"
              >
                <UIcon name="i-lucide-mail" class="size-3.5" />
                {{ t('userHome.actions.message') }}
              </button>
              <button
                type="button"
                data-testid="user-home-report"
                class="inline-flex size-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
                :title="t('report.action')"
                :aria-label="t('report.action')"
                @click="report.open({ targetType: 'USER', targetId: String(userId ?? ''), label: profile.nickname })"
              >
                <UIcon name="i-lucide-flag" class="size-3.5" />
              </button>
            </template>
          </div>
        </template>
      </ProfileHero>

      <section data-testid="user-home-content" class="mt-5 rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900">
        <nav class="flex gap-1 overflow-x-auto border-b border-slate-100 px-3 dark:border-slate-800">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            type="button"
            :class="[
              'inline-flex h-12 shrink-0 items-center gap-1.5 px-4 text-sm font-semibold transition',
              activeTab === tab.key
                ? 'border-b-2 border-blue-500 text-blue-600 dark:text-blue-300'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            ]"
            @click="activeTab = tab.key"
          >
            <UIcon :name="tab.icon" class="size-4" />
            {{ t(tab.labelKey) }}
            <span
              :class="[
                'inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full px-1 text-[0.6875rem] font-bold tabular-nums',
                activeTab === tab.key
                  ? 'bg-blue-100 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
              ]"
            >
              {{ tabCount(tab.key) }}
            </span>
          </button>
        </nav>

        <div :key="activeTab" class="user-tab-panel p-4">
          <template v-if="showTabSkeleton">
            <div v-if="activeTab === 'comments'" class="space-y-3">
              <CommentItemSkeleton v-for="i in 4" :key="i" />
            </div>
            <div v-else-if="activeTab === 'followers'" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <UserCardSkeleton v-for="i in 6" :key="i" />
            </div>
            <div v-else class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              <VideoCardSkeleton v-for="i in 8" :key="i" />
            </div>
          </template>

          <EmptyState v-else-if="showTabEmpty" />

          <template v-else>
            <div
              v-if="activeTab === 'works' || activeTab === 'favorites'"
              class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
            >
              <UserContentCard
                v-for="r in (activeSlot.items.value as UserContentItem[])"
                :key="r.id"
                :content="r"
              />
            </div>

            <!-- 帖子 tab：论坛帖行组件，点击直达帖子详情 -->
            <div v-else-if="activeTab === 'posts'" class="divide-y divide-slate-50 dark:divide-slate-800/60">
              <ForumTopicItem
                v-for="r in (activeSlot.items.value as ForumTopicSummary[])"
                :key="r.id"
                :topic="r"
              />
            </div>

            <ul v-else-if="activeTab === 'comments'" class="space-y-3">
              <li
                v-for="c in (activeSlot.items.value as import('../../features/content/api/user-content').UserCommentVO[])"
                :key="c.id"
                class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
              >
                <component
                  :is="commentRoute(c.articleType, c.articleId, c.id) ? 'NuxtLink' : 'div'"
                  :to="commentRoute(c.articleType, c.articleId, c.id) ?? undefined"
                  class="flex gap-3"
                >
                  <div class="min-w-0 flex-1 space-y-1.5">
                    <p class="line-clamp-3 text-sm text-slate-700 dark:text-slate-200"><SmileyText :text="c.content" /></p>
                    <p class="text-xs text-slate-400">
                      {{ t('userHome.commentOn') }}「{{ c.articleTitle }}」 · {{ c.createTime?.slice(0, 10) }}
                    </p>
                  </div>
                  <img
                    v-if="c.articleCover"
                    :src="safeImageUrl(c.articleCover)"
                    :alt="c.articleTitle"
                    class="size-16 shrink-0 rounded-md object-cover"
                  >
                </component>
              </li>
            </ul>

            <ul v-else-if="activeTab === 'followers'" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <li
                v-for="u in (activeSlot.items.value as import('../../services/user/profile').UserProfileVO[])"
                :key="u.id"
              >
                <NuxtLink
                  :to="`/user/${u.id}`"
                  class="flex items-center gap-3 rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-3 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800"
                >
                  <img
                    v-if="safeImageUrl(u.avatar)"
                    :src="safeImageUrl(u.avatar)"
                    :alt="u.nickname"
                    class="size-12 shrink-0 rounded-full object-cover"
                  >
                  <div v-else class="grid size-12 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                    <UIcon name="i-lucide-user" class="size-6" />
                  </div>
                  <div class="min-w-0 flex-1">
                    <p class="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{{ u.nickname }}</p>
                    <p v-if="u.bio" class="truncate text-xs text-slate-400">{{ u.bio }}</p>
                  </div>
                </NuxtLink>
              </li>
            </ul>

            <div v-if="hasMoreActive" class="mt-4 flex justify-center">
              <button
                type="button"
                data-testid="user-home-load-more"
                class="rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                :disabled="activeSlot.pending.value"
                @click="loadMoreActive"
              >
                {{ activeSlot.pending.value ? t('common.loading') : t('userHome.loadMore') }}
              </button>
            </div>
          </template>
        </div>
      </section>
    </template>

    <ReportDialog
      :open="report.isOpen.value"
      :submitting="report.submitting.value"
      :target-label="report.label.value"
      @submit="report.submit"
      @close="report.close"
    />
  </div>
</template>
<style scoped>
.user-tab-panel{animation:user-tab-in .18s ease-out both}@keyframes user-tab-in{from{opacity:0;transform:translateY(.35rem)}to{opacity:1;transform:translateY(0)}}@media(prefers-reduced-motion:reduce){.user-tab-panel{animation:none}}
</style>
