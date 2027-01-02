<script setup lang="ts">
import EmptyState from '../../ui/EmptyState.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
/**
 * 当前用户的关注时间线，按发布时间展示作品和论坛动态。
 *
 * 按面板宽度挂载侧栏，支持来源与作者筛选；空态提供对应范围的引导，个人时间线不进入共享缓存。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useAuthDialog } from '../../../composables/auth/useAuthDialog'
import { useFollowingTimeline } from '../../../composables/feed/useFollowingTimeline'
import { useCopyWithFeedback } from '../../../composables/ui/useCopyWithFeedback'
import { useElementWidth } from '../../../composables/ui/useElementWidth'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { prefersReducedMotion } from '../../../composables/ui/useReducedMotion'
import { useTablist } from '../../../composables/ui/useTablist'
import {
  followingEntryKey,
  type FollowingAuthor,
  type FollowingEntry,
  type FollowingFilter
} from '../../../features/discovery/model/followingTimeline'
import { setFollowing } from '../../../features/user/api/follow'
import { resolveErrorMessage } from '../../../utils/errorMessage'
import InfiniteScrollSentinel from '../common/InfiniteScrollSentinel.vue'
import DynamicCard from '../../feed/DynamicCard.vue'
import DynamicCardSkeleton from '../../feed/DynamicCardSkeleton.vue'
import FollowingAuthorList from '../../feed/FollowingAuthorList.vue'
import SuggestedCreatorList from '../../feed/SuggestedCreatorList.vue'
import ViewerProfileCard from '../../feed/ViewerProfileCard.vue'

const props = defineProps<{ active: boolean }>()

const { t } = useI18n()
const { isAuthenticated } = useAuthSession()
const { openAuthDialog } = useAuthDialog()
const timeline = useFollowingTimeline()
const feedback = useFeedback()
const { copyText } = useCopyWithFeedback()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined

const FILTERS: FollowingFilter[] = ['ALL', 'CONTENT', 'FORUM_TOPIC']
/**
 * 版式门槛，单位 rem。动态流最宽 42rem、放不下时可以收窄，门槛按「流还剩多宽」来定：
 * - 三栏：左栏 16 + 右栏 18 + 两道 1.5 的间距，流至少留 38rem → 75rem；
 * - 两栏：右栏 18 + 一道间距，流至少留 36rem → 55.5rem。
 * 按 rem 算，用户调大浏览器字号时三栏不会挤爆。
 */
const THREE_COLUMNS_REM = 75
const TWO_COLUMNS_REM = 55.5

/**
 * 两条侧栏共用：吸顶，内容比可视区高时整列内部滚动（吸顶元素比屏幕高，下半截要等整页滚到底才露出来）。
 * 14.5rem = 顶栏 4.5 + 内容区上内边距 1.25 + 吸顶偏移 5（top-20）+ 底栏 2.5 + 余量 1.25；
 * 改了其中任何一项（尤其 top-20），这里要一起改。
 */
const RAIL_CLASS = 'sticky top-20 max-h-[calc(100dvh-14.5rem)] shrink-0 space-y-3 overflow-y-auto'

const panel = ref<HTMLElement | null>(null)
const stream = ref<HTMLElement | null>(null)
const panelWidth = useElementWidth(panel)
const rootFontSize = ref(16)
onMounted(() => {
  rootFontSize.value = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
})
const layout = computed<'one' | 'two' | 'three'>(() => {
  const rem = panelWidth.value / rootFontSize.value
  if (rem >= THREE_COLUMNS_REM) return 'three'
  if (rem >= TWO_COLUMNS_REM) return 'two'
  return 'one'
})

/** 关注关系变了（推荐里关注、动态里取关）就加一，「我的关注」据此重取 */
const followRevision = ref(0)

const hasItems = computed(() => timeline.items.value.length > 0)
const showSkeleton = computed(() => isAuthenticated.value && !hasItems.value
  && !timeline.loaded.value && !timeline.error.value)
const showError = computed(() => Boolean(timeline.error.value) && !hasItems.value)
const showEmpty = computed(() => isAuthenticated.value && timeline.loaded.value && !hasItems.value)
/** 一个人都没关注时，推荐关注挪到正文里（侧栏此时不出现） */
const suggestInline = computed(() => showEmpty.value && !timeline.followingAnyone.value)
/** 侧栏只在放得下、而且关注着人的时候出现：一个人都没关注时侧栏没有可说的，正文居中 */
const showRails = computed(() => layout.value !== 'one' && timeline.followingAnyone.value)
const selectedAuthorId = computed(() => timeline.author.value?.id ?? null)
const emptyMessage = computed(() => {
  if (!timeline.followingAnyone.value) return t('feed.following.empty.none')
  if (timeline.author.value) return t('feed.following.empty.author', { name: timeline.author.value.name })
  return timeline.filter.value === 'ALL' ? t('feed.following.empty.quiet') : t('feed.following.empty.filtered')
})

function activate() {
  if (props.active && isAuthenticated.value) void timeline.ensureLoaded()
}

onMounted(activate)
watch([() => props.active, isAuthenticated], activate)

/** 推荐关注只出现在两处：侧栏，和「一个人都没关注」的空态。两处都不出现就不为它发请求 */
const needsSuggestions = computed(() => props.active && isAuthenticated.value
  && (layout.value !== 'one' || suggestInline.value))
watch(needsSuggestions, (needed) => {
  if (needed) void timeline.ensureSuggestedCreators()
}, { immediate: true })

function selectFilter(filter: FollowingFilter) {
  void timeline.setFilter(filter)
}

const {
  tablistRef: filterTablistRef,
  tablistAttrs: filterTablistAttrs,
  tabAttrs: filterTabAttrs,
  panelAttrs: filterPanelAttrs,
  onKeydown: onFilterTabKeydown
} = useTablist<FollowingFilter>({
  keys: FILTERS,
  activeKey: () => timeline.filter.value,
  onSelect: selectFilter,
  isPanelMounted: filter => filter === timeline.filter.value
})

/** 侧栏是吸顶的，往下翻很远时也能点；换了人就把流的开头带回视野，而不是停在一片空白里。 */
function selectAuthor(author: FollowingAuthor | null) {
  void timeline.setAuthor(author)
  const top = stream.value?.getBoundingClientRect().top ?? 0
  if (top < 0) {
    const reduced = prefersReducedMotion()
    stream.value?.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' })
  }
}

async function share(href: string) {
  if (typeof window === 'undefined') return
  // 剪贴板不可用（非安全上下文、权限被拒）时静默：分享不是关键路径
  await copyText(new URL(href, window.location.origin).toString(), {
    successMessage: { title: t('feed.following.footer.shareCopied') }
  })
}

/** 正在取关的作者：同一个人连点两下只发一次请求、只弹一次提示 */
const unfollowing = new Set<string>()

async function unfollow(author: { id: string, name: string }) {
  if (unfollowing.has(author.id)) return
  unfollowing.add(author.id)
  try {
    // 幂等的 DELETE：就算已经在别处取关过，结果也还是「未关注」，不会被翻转成重新关注
    await setFollowing(author.id, false, { apiBase })
    // 正在「只看 TA」时这会回到全部并重取；否则就地拿掉 TA 的动态
    await timeline.removeAuthor(author.id)
    followRevision.value += 1
    feedback.success({ title: t('feed.following.unfollowed', { name: author.name }) })
    // 取关的恰好是最后一位有动态的人：重取一次，空态才能如实说明「还没关注谁」还是「没人更新」
    if (!hasItems.value) await timeline.refresh()
  } catch {
    // 失败提示由全局 http 钩子负责
  } finally {
    unfollowing.delete(author.id)
  }
}

/** 刚在推荐里关注了某人：把这张卡移出推荐，动态重取一遍（新关注的人的作品应当立刻出现）。 */
async function onCreatorFollowed(id: string) {
  timeline.dismissCreator(id)
  followRevision.value += 1
  await timeline.refresh()
}

function react(entry: FollowingEntry) {
  void timeline.toggleReaction(entry)
}
</script>

<template>
  <section ref="panel" data-testid="home-following-panel" :data-layout="layout" class="relative mt-6">
    <div
      v-if="!isAuthenticated"
      data-testid="following-signin-prompt"
      class="flex flex-col items-center gap-3 py-16 text-slate-400"
    >
      <UIcon name="i-lucide-user-round-plus" class="size-10" />
      <p class="text-sm">
        {{ t('feed.following.signIn.message') }}
      </p>
      <button
        type="button"
        data-testid="following-signin-link"
        class="rounded-full border border-blue-100 bg-white px-4 py-2 text-sm font-semibold text-blue-600 transition hover:bg-blue-50 dark:border-blue-900/50 dark:bg-slate-900 dark:text-blue-300 dark:hover:bg-slate-800"
        @click="openAuthDialog('login')"
      >
        {{ t('feed.following.signIn.action') }}
      </button>
    </div>

    <div v-else class="flex items-start justify-center gap-6">
      <aside
        v-if="showRails && layout === 'three'"
        data-testid="following-rail-start"
        :aria-label="t('feed.following.railStartLabel')"
        :class="[RAIL_CLASS, 'w-64']"
      >
        <ViewerProfileCard />
        <FollowingAuthorList :selected-id="selectedAuthorId" :revision="followRevision" @select="selectAuthor" />
      </aside>

      <div ref="stream" data-testid="following-stream" class="min-w-0 max-w-2xl flex-1 scroll-mt-20">
        <div
          ref="filterTablistRef"
          v-bind="filterTablistAttrs"
          data-testid="following-filters"
          :aria-label="t('feed.following.filter.label')"
          class="mb-3 flex items-center gap-1"
          @keydown="onFilterTabKeydown"
        >
          <button
            v-for="filter in FILTERS"
            :key="filter"
            type="button"
            v-bind="filterTabAttrs(filter)"
            :data-testid="`following-filter-${filter}`"
            class="h-8 rounded-full px-3.5 text-sm font-medium transition-colors"
            :class="timeline.filter.value === filter
              ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
              : 'text-slate-500 hover:bg-[var(--md-sys-color-surface-container)] dark:text-slate-400'"
            @click="selectFilter(filter)"
          >
            {{ t(`feed.following.filter.${filter}`) }}
          </button>
        </div>

        <div v-bind="filterPanelAttrs()">
          <div
            v-if="timeline.author.value"
            data-testid="following-author-scope"
            class="mb-3 flex items-center gap-3 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] px-4 py-3"
          >
            <img
              v-if="timeline.author.value.avatar"
              loading="lazy"
              decoding="async"
              :src="timeline.author.value.avatar"
              alt=""
              class="size-9 shrink-0 rounded-full object-cover"
            >
            <span v-else class="grid size-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
              <UIcon name="i-lucide-user" class="size-4" />
            </span>
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                {{ t('feed.following.scope.title', { name: timeline.author.value.name }) }}
              </p>
              <NuxtLink
                :to="`/user/${encodeURIComponent(timeline.author.value.id)}`"
                data-testid="following-author-scope-profile"
                class="text-xs text-blue-600 hover:text-blue-500 dark:text-blue-300"
              >{{ t('feed.following.scope.profile') }}</NuxtLink>
            </div>
            <button
              type="button"
              data-testid="following-author-scope-clear"
              class="inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-semibold text-slate-600 transition-colors hover:bg-[var(--md-sys-color-surface-container)] dark:text-slate-300"
              @click="selectAuthor(null)"
            >
              <UIcon name="i-lucide-x" class="size-3.5" />
              {{ t('feed.following.scope.clear') }}
            </button>
          </div>

          <div v-if="showSkeleton" data-testid="home-following-skeleton" class="space-y-3">
            <DynamicCardSkeleton v-for="index in 4" :key="index" />
          </div>

          <LoadErrorState v-else-if="showError" data-testid="home-following-error" :pending="timeline.pending.value" :message="resolveErrorMessage(timeline.error.value, t, 'home.loadFailed')" retry-test-id="home-following-retry" @retry="timeline.refresh()" />

          <template v-else-if="showEmpty">
            <EmptyState plain data-testid="home-following-empty" icon="i-lucide-users" :message="emptyMessage" />
            <SuggestedCreatorList
              v-if="suggestInline"
              :creators="timeline.suggestedCreators.value"
              :pending="timeline.suggestedCreatorsPending.value"
              @followed="onCreatorFollowed"
            />
          </template>

          <template v-else>
            <ul data-testid="following-timeline" class="space-y-3">
              <li v-for="entry in timeline.items.value" :key="followingEntryKey(entry)">
                <DynamicCard
                  :entry="entry"
                  :reacting="timeline.reacting.value.includes(followingEntryKey(entry))"
                  @react="react"
                  @share="share"
                  @unfollow="unfollow"
                />
              </li>
            </ul>

            <div v-if="timeline.loadingMore.value" class="mt-3 space-y-3">
              <DynamicCardSkeleton v-for="index in 2" :key="index" />
            </div>

            <LoadErrorState v-if="timeline.error.value" data-testid="home-following-load-more-error" compact :pending="timeline.loadingMore.value" :message="t('home.loadMoreFailed')" retry-test-id="home-following-load-more-retry" @retry="timeline.loadMore()" />

            <InfiniteScrollSentinel
              v-if="active && !timeline.error.value"
              data-testid="home-following-sentinel"
              silent-loading
              :has-more="timeline.hasMore.value"
              :loading-more="timeline.loadingMore.value"
              @load-more="timeline.loadMore()"
            />
          </template>
        </div>
      </div>

      <aside
        v-if="showRails"
        data-testid="following-sidebar"
        :aria-label="t('feed.following.sidebarLabel')"
        :class="[RAIL_CLASS, 'w-72']"
      >
        <FollowingAuthorList
          v-if="layout === 'two'"
          :selected-id="selectedAuthorId"
          :revision="followRevision"
          @select="selectAuthor"
        />
        <SuggestedCreatorList
          v-if="timeline.suggestedCreatorsPending.value || timeline.suggestedCreators.value.length"
          dense
          :creators="timeline.suggestedCreators.value"
          :pending="timeline.suggestedCreatorsPending.value"
          @followed="onCreatorFollowed"
        />
      </aside>
    </div>
  </section>
</template>
