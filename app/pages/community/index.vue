<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n, useRoute, navigateTo } from '#imports'
import UMdMenu, { type UMdMenuItem } from '../../components/ui/UMdMenu.vue'
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import InfiniteScrollSentinel from '../../components/content/common/InfiniteScrollSentinel.vue'
import ForumTopicItem from '../../components/forum/ForumTopicItem.vue'
import ForumTopicCard from '../../components/forum/ForumTopicCard.vue'
import ForumTopicCardSkeleton from '../../components/forum/ForumTopicCardSkeleton.vue'
import ForumBoardNavigation from '../../components/forum/ForumBoardNavigation.vue'
import ForumQuickPostGuestPrompt from '../../components/forum/ForumQuickPostGuestPrompt.vue'
import ForumHighlightsSection from '../../components/forum/ForumHighlightsSection.vue'
import ForumSubjectDiscovery from '../../components/forum/ForumSubjectDiscovery.vue'
import { useForumBoards } from '../../composables/forum/useForumBoards'
import { useForumHighlights } from '../../composables/forum/useForumHighlights'
import { useForumModeration } from '../../composables/forum/useForumModeration'
import { useForumTopics } from '../../composables/forum/useForumTopics'
import { useForumSubjects } from '../../composables/forum/useForumSubjects'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useAuthDialog } from '../../composables/auth/useAuthDialog'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'
import { useSeo } from '../../composables/ui/useSeo'
import { usePageLoadState } from '../../composables/ui/usePageLoadState'
import { useReducedMotion } from '../../composables/ui/useReducedMotion'
import { useStickySidebar } from '../../composables/ui/useStickySidebar'
import { canPostToForumBoard } from '../../features/forum/model/topicWriting'
import type { ForumTopicDetail, ForumTopicFilter, ForumTopicSort } from '../../features/forum/api/forum'
import { routeQueryValue } from '../../utils/id'

const ForumQuickPost = defineAsyncComponent(() => import('../../components/forum/ForumQuickPost.vue'))

const FILTERS: ForumTopicFilter[] = ['all', 'featured', 'question', 'solved', 'poll', 'following']
const FILTER_ICONS: Record<ForumTopicFilter, string> = {
  all: 'i-lucide-compass',
  featured: 'i-lucide-sparkles',
  question: 'i-lucide-circle-help',
  solved: 'i-lucide-circle-check',
  poll: 'i-lucide-bar-chart-3',
  following: 'i-lucide-heart'
}
const SORTS: Array<{ key: ForumTopicSort, label: string, icon: string }> = [
  { key: 'latest-reply', label: 'forum.sort.latestReply', icon: 'i-lucide-messages-square' },
  { key: 'newest', label: 'forum.sort.newest', icon: 'i-lucide-clock' },
  { key: 'hot', label: 'forum.sort.hot', icon: 'i-lucide-flame' },
  { key: 'score', label: 'forum.sort.score', icon: 'i-mdi-triangle-outline' }
]
const { t } = useI18n()
const route = useRoute()
const { isAuthenticated, sessionKey, currentUser, isBackoffice } = useAuthSession()
const { openAuthDialog } = useAuthDialog()
const siteSettings = useSiteSettings()
const { profile } = useCurrentUserProfile()
const directory = useForumBoards({ immediate: true })
const { hasAnyAuthority, canModerate } = useForumModeration({ immediate: true })

const activeBoard = computed(() => routeQueryValue(route.query.board) ?? null)
const activeSubject = computed(() => routeQueryValue(route.query.subject) ?? null)
const subjects = useForumSubjects(activeSubject)
useSeo({
  title: () => subjects.selected.value ? `# ${subjects.selected.value.name}` : t('seo.forum.index.title'),
  description: () => t('seo.forum.index.description')
})
const currentBoard = computed(() => directory.findBySlug(activeBoard.value))
const activeFilter = computed<ForumTopicFilter>(() => {
  const value = routeQueryValue(route.query.filter) as ForumTopicFilter | undefined
  if (value === 'following' && !isAuthenticated.value) return 'all'
  return value && FILTERS.includes(value) ? value : 'all'
})
const sort = computed<ForumTopicSort>(() => {
  const value = routeQueryValue(route.query.sort)
  return SORTS.find(item => item.key === value)?.key ?? 'latest-reply'
})
const questionFilter = computed(() => activeFilter.value === 'question' || activeFilter.value === 'solved')
const visibleFilters = computed(() => FILTERS.filter(key => key !== 'solved' && (key !== 'following' || isAuthenticated.value)))
const boardItems = computed<UMdMenuItem[]>(() => [
  { key: '', label: t('forum.feed.allBoards'), icon: 'i-lucide-layout-grid' },
  ...directory.boards.value.map(board => ({ key: board.slug, label: board.name, icon: board.icon || 'i-lucide-message-square' }))
])
const sortItems = computed<UMdMenuItem[]>(() => SORTS.map(item => ({ ...item, label: t(item.label) })))
const sortLabel = computed(() => sortItems.value.find(item => item.key === sort.value)!.label)
const canBypassCommunityPolicy = computed(() =>
  Boolean(isBackoffice?.value) || Boolean(currentBoard.value && canModerate(currentBoard.value.slug))
)
const postingRestricted = computed(() => {
  if (!isAuthenticated.value || canBypassCommunityPolicy.value) return false
  const policy = siteSettings.community.value
  if (!policy.allowNewThreads) return true
  if (policy.minLevelToPost > 0 && profile.value && profile.value.level < policy.minLevelToPost) return true
  return false
})
const fullEditorDisabled = computed(() => {
  if (!isAuthenticated.value) return false
  if (postingRestricted.value) return true
  if (!directory.loaded.value) return false
  const role = currentUser.value?.role ?? ''
  if (currentBoard.value) return !canPostToForumBoard(currentBoard.value, role, canModerate(currentBoard.value.slug))
  return directory.boards.value.length > 0 && !directory.boards.value.some(board => canPostToForumBoard(board, role, canModerate(board.slug)))
})
const utilityItems = computed<UMdMenuItem[]>(() => [
  {
    key: 'full-editor',
    label: t('forum.feed.fullEditor'),
    icon: 'i-lucide-pen-line',
    disabled: fullEditorDisabled.value
  },
  { key: 'directory', label: t('forum.boards.directory'), icon: 'i-lucide-panels-top-left' },
  ...(hasAnyAuthority.value ? [{ key: 'moderation', label: t('forum.moderation.queue.entry'), icon: 'i-lucide-clipboard-check' }] : [])
])

const { pinned, items, hasMore, autoLoadExhausted, loaded, pending, loadingMore, loadMoreError, error, refresh, loadMore, continueAutoLoad } = useForumTopics(activeBoard, sort, activeFilter, activeSubject)
const highlights = useForumHighlights()
const highlightsActive = computed(() => !activeBoard.value && !activeSubject.value && activeFilter.value === 'all')
const pageState = usePageLoadState(() => [
  {
    key: `boards:${sessionKey.value}`,
    pending: directory.pending.value,
    loaded: directory.loaded.value,
    hasContent: false,
    error: directory.errorKey.value,
    refresh: () => directory.load(true)
  },
  {
    key: JSON.stringify([sessionKey.value, activeBoard.value, activeFilter.value, sort.value, activeSubject.value]),
    pending: pending.value,
    loaded: loaded.value,
    hasContent: pinned.value.length > 0 || items.value.length > 0,
    error: error.value,
    refresh
  },
  ...(highlightsActive.value
    ? [{
        key: 'forum-highlights',
        pending: highlights.pending.value,
        loaded: highlights.loaded.value,
        hasContent: highlights.items.value.length > 0,
        error: highlights.error.value,
        refresh: () => highlights.refresh()
      }]
    : []),
  ...(activeSubject.value
    ? [{
        key: `subject:${sessionKey.value}:${activeSubject.value}`,
        pending: subjects.pending.value,
        loaded: subjects.loaded.value,
        hasContent: false,
        error: subjects.error.value,
        refresh: () => subjects.refresh()
      }]
    : [])
])
const showSkeleton = computed(() => !loaded.value && !error.value)
const showPartialError = computed(() => pageState.retrying.value || (pageState.settled.value && pageState.hasError.value))
const showPageError = pageState.showPageError

async function requestMore(continueWindow = false) {
  try {
    if (continueWindow) await continueAutoLoad()
    else await loadMore()
  } catch {
    // 分页错误已保存在信息流中，由列表下方的紧凑提示处理。
  }
}

async function retryPage(failedOnly = false) {
  if (!activeSubject.value && subjects.error.value) void subjects.refresh()
  await pageState.retry(failedOnly)
}

function updateQuery(key: 'board' | 'filter' | 'sort' | 'subject', value: string, defaultValue = '') {
  const query = { ...route.query }
  if (value === defaultValue) delete query[key]
  else query[key] = value
  return navigateTo({ path: route.path, query })
}
function pickFilter(filter: ForumTopicFilter) {
  if (filter !== activeFilter.value) void updateQuery('filter', filter, 'all')
}
function pickBoard(item: UMdMenuItem) {
  void updateQuery('board', item.key)
}
function pickSort(item: UMdMenuItem) {
  void updateQuery('sort', item.key, 'latest-reply')
}
function pickUtility(item: UMdMenuItem) {
  if (item.key === 'full-editor') {
    if (!isAuthenticated.value) {
      openAuthDialog('login')
      return
    }
    if (fullEditorDisabled.value) return
    const query: Record<string, string> = { type: 'FORUM' }
    if (activeBoard.value) query.board = activeBoard.value
    void navigateTo({ path: '/creator/new', query })
  } else if (item.key === 'directory') {
    void navigateTo('/community/boards')
  } else if (item.key === 'moderation') {
    void navigateTo('/community/moderation')
  }
}

watch(() => [route.query.compose, route.query.board, route.query.poll] as const, ([value]) => {
  if (value !== '1') return
  const query: Record<string, string> = { type: 'FORUM' }
  const board = routeQueryValue(route.query.board)
  const poll = routeQueryValue(route.query.poll)
  if (board) query.board = board
  if (poll === '1' || poll === 'true') query.poll = '1'
  void navigateTo({ path: '/creator/new', query }, { replace: true })
}, { immediate: true })

async function onPublished(topic: ForumTopicDetail) {
  if (topic.status === 'PUBLISHED') await Promise.allSettled([refresh(), directory.load(true), subjects.refresh()])
}
async function onFollowBoard() {
  if (!isAuthenticated.value) {
    openAuthDialog('login')
    return
  }
  if (currentBoard.value) await directory.setFollowing(currentBoard.value.slug, !currentBoard.value.followed)
}

interface PillIndicatorRect {
  x: number
  y: number
  width: number
  height: number
}

const reducedMotion = useReducedMotion()
const forumSidebarRef = ref<HTMLElement | null>(null)
const { stickySidebarStyle: forumSidebarStyle } = useStickySidebar(forumSidebarRef)
const filtersRef = ref<HTMLElement | null>(null)
const filterIndicator = ref<PillIndicatorRect | null>(null)
const filterIndicatorAnimated = ref(false)
const feedTransitioned = ref(false)
const feedMotionKey = computed(() => `${activeBoard.value ?? 'all'}:${activeFilter.value}:${sort.value}:${activeSubject.value ?? ''}`)

function syncFilterIndicator(animate = false) {
  const container = filtersRef.value
  const active = container?.querySelector<HTMLElement>('button[aria-pressed="true"]')
  if (!container || !active || active.offsetWidth <= 0 || active.offsetHeight <= 0) {
    filterIndicator.value = null
    filterIndicatorAnimated.value = false
    return
  }
  const next = { x: active.offsetLeft, y: active.offsetTop, width: active.offsetWidth, height: active.offsetHeight }
  filterIndicatorAnimated.value = animate && filterIndicator.value !== null && !reducedMotion.value
  filterIndicator.value = next
  if (animate && container.scrollWidth > container.clientWidth + 1) {
    const targetLeft = Math.max(0, next.x - (container.clientWidth - next.width) / 2)
    container.scrollTo?.({ left: targetLeft, behavior: reducedMotion.value ? 'auto' : 'smooth' })
  }
}

function pillIndicatorStyle(rect: PillIndicatorRect | null): Record<string, string> | undefined {
  if (!rect) return undefined
  return {
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    transform: `translate3d(${rect.x}px, ${rect.y}px, 0)`
  }
}

let resizeObserver: ResizeObserver | undefined
function observeFilters() {
  if (!resizeObserver) return
  resizeObserver.disconnect()
  if (filtersRef.value) resizeObserver.observe(filtersRef.value)
}

onMounted(() => {
  syncFilterIndicator(false)
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => syncFilterIndicator(false))
    observeFilters()
  }
})
onBeforeUnmount(() => resizeObserver?.disconnect())

watch(filtersRef, () => {
  observeFilters()
  syncFilterIndicator(false)
})
watch([activeFilter, () => visibleFilters.value.length], () => {
  void nextTick(() => syncFilterIndicator(true))
})
watch(feedMotionKey, () => { feedTransitioned.value = true })
</script>

<template>
  <div data-testid="community-page" class="forum-page">
    <h1 class="sr-only">
      {{ subjects.selected.value?.name ?? currentBoard?.name ?? t('forum.title') }}
    </h1>
    <ForumHighlightsSection
      v-if="!showPageError && highlightsActive"
      :items="highlights.items.value"
      :loading="!highlights.loaded.value && !highlights.error.value"
    />
    <div class="forum-layout" :class="{ 'forum-layout--error': showPageError }">
      <section class="forum-feed" :aria-label="t('forum.title')">
        <ForumQuickPost
          v-if="isAuthenticated"
          :boards="directory.boards.value"
          :active-board="activeBoard"
          :boards-pending="directory.pending.value"
          :active-subject="subjects.selected.value?.name ?? ''"
          class="mb-4"
          @published="onPublished"
        />
        <ForumQuickPostGuestPrompt v-else-if="!showPageError" class="mb-4" />

        <div v-if="showPageError" class="grid min-h-[60dvh] place-items-center">
          <LoadErrorState
            data-testid="forum-page-error"
            :message="t('common.loadFailed')"
            :pending="pageState.pending.value"
            retry-test-id="forum-retry"
            @retry="retryPage(true)"
          />
        </div>

        <template v-else>
          <section v-if="activeSubject" data-testid="forum-subject-context" class="forum-subject-banner mb-4">
            <div class="flex items-center justify-between gap-3">
              <div class="flex min-w-0 items-center gap-3">
                <span class="forum-subject-banner__icon" aria-hidden="true"><UIcon name="i-lucide-hash" class="size-5" /></span>
                <div class="min-w-0">
                  <h2 class="break-words text-base font-semibold">
                    {{ subjects.selected.value ? `# ${subjects.selected.value.name}` : t('forum.subject.title') }}
                  </h2>
                  <p v-if="subjects.selected.value" class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                    {{ t('forum.subject.totalPosts', { count: subjects.selected.value.postCount }) }}
                  </p>
                  <p v-else-if="subjects.unavailable.value" class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                    {{ t('forum.subject.not_found') }}
                  </p>
                  <div v-else-if="!subjects.loaded.value || subjects.pending.value" class="ef-shimmer mt-1.5 h-3.5 w-28 rounded" aria-hidden="true" />
                </div>
              </div>
              <md-text-button type="button" data-testid="forum-subject-reset" class="shrink-0" @click="updateQuery('subject', '')">
                {{ t('forum.subject.clearFilter') }}
              </md-text-button>
            </div>
          </section>

          <details class="forum-subjects-mobile mb-4">
            <summary class="forum-subjects-mobile__summary">
              <UIcon name="i-lucide-hash" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
              <span>{{ t('forum.subject.discover') }}</span>
              <UIcon name="i-lucide-chevron-down" class="forum-subjects-mobile__chevron ml-auto size-4 shrink-0" aria-hidden="true" />
            </summary>
            <div class="pt-2">
              <ForumSubjectDiscovery :items="subjects.items.value" :loaded="subjects.loaded.value" :pending="subjects.pending.value" :error="subjects.error.value" :active-id="activeSubject" @retry="subjects.refresh()" />
            </div>
          </details>

          <header class="forum-toolbar" data-testid="forum-toolbar">
            <UMdMenu
              :items="boardItems"
              :disabled="!directory.loaded.value && directory.pending.value"
              :aria-label="t('forum.feed.selectBoard')"
              test-id="forum-board-menu"
              trigger-class="min-h-10 max-w-full gap-2 rounded-full bg-[var(--md-sys-color-surface-container-low)] px-3.5 text-sm font-semibold transition-colors hover:bg-[var(--md-sys-color-surface-container-high)]"
              class="forum-toolbar__board"
              @select="pickBoard"
            >
              <template #trigger>
                <UIcon :name="currentBoard?.icon || 'i-lucide-layout-grid'" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                <span class="truncate">{{ currentBoard?.name ?? (activeBoard ? t('forum.feed.selectBoard') : t('forum.feed.allBoards')) }}</span>
                <UIcon name="i-lucide-chevron-down" class="size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />
              </template>
            </UMdMenu>
            <div
              ref="filtersRef"
              data-testid="forum-filter-tabs"
              class="forum-toolbar__filters"
              :class="{ 'has-indicator': filterIndicator !== null }"
              role="group"
              :aria-label="t('forum.feed.filter')"
            >
              <span
                v-if="filterIndicator"
                data-testid="forum-filter-indicator"
                aria-hidden="true"
                class="forum-toolbar__filter-indicator"
                :class="{ 'forum-toolbar__filter-indicator--animated': filterIndicatorAnimated }"
                :style="pillIndicatorStyle(filterIndicator)"
              />
              <button
                v-for="filter in visibleFilters"
                :key="filter"
                type="button"
                :data-filter-key="filter"
                :aria-pressed="filter === 'question' ? questionFilter : activeFilter === filter"
                class="forum-toolbar__filter"
                @click="pickFilter(filter)"
              >
                <UIcon :name="FILTER_ICONS[filter]" class="forum-toolbar__filter-icon size-3.5 shrink-0" aria-hidden="true" />
                {{ t(`forum.filter.${filter}`) }}
                <md-ripple />
              </button>
            </div>
            <UMdMenu :items="sortItems" :aria-label="t('forum.feed.sort')" test-id="forum-sort-menu" trigger-class="min-h-10 gap-1.5 rounded-full bg-[var(--md-sys-color-surface-container-low)] px-3 text-xs font-medium transition-colors hover:bg-[var(--md-sys-color-surface-container-high)]" class="forum-toolbar__sort" @select="pickSort">
              <template #trigger>
                <UIcon name="i-lucide-arrow-down-wide-narrow" class="size-4 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                <span>{{ sortLabel }}</span>
                <UIcon name="i-lucide-chevron-down" class="size-3 text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />
              </template>
            </UMdMenu>
            <UMdMenu :items="utilityItems" :aria-label="t('forum.feed.moreActions')" test-id="forum-tools-menu" trigger-class="size-10 rounded-full transition-colors hover:bg-[var(--md-sys-color-surface-container-high)]" class="forum-toolbar__tools" @select="pickUtility">
              <template #trigger>
                <UIcon name="i-lucide-ellipsis" class="size-5" aria-hidden="true" />
              </template>
            </UMdMenu>
          </header>

          <div v-if="questionFilter" class="forum-feed__question-filter" role="group" :aria-label="t('forum.feed.questionStatus')">
            <button type="button" :aria-pressed="activeFilter === 'question'" @click="pickFilter('question')">
              <UIcon name="i-lucide-circle-help" class="size-3.5 shrink-0" aria-hidden="true" />{{ t('forum.feed.allQuestions') }}<md-ripple />
            </button>
            <button type="button" :aria-pressed="activeFilter === 'solved'" @click="pickFilter('solved')">
              <UIcon name="i-lucide-circle-check" class="size-3.5 shrink-0" aria-hidden="true" />{{ t('forum.filter.solved') }}<md-ripple />
            </button>
          </div>

          <div v-if="currentBoard" data-testid="forum-board-context" class="forum-feed__board-context">
            <span class="forum-feed__board-icon" aria-hidden="true">
              <UIcon :name="currentBoard.icon || 'i-lucide-messages-square'" class="size-5" />
            </span>
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                {{ currentBoard.name }}
              </p>
              <p v-if="currentBoard.description" class="mt-0.5 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
                {{ currentBoard.description }}
              </p>
              <p class="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                <span>{{ t('forum.stats.topics', { count: currentBoard.topicCount }) }}</span>
                <span>{{ t('forum.stats.follows', { count: currentBoard.followCount }) }}</span>
                <span>{{ t(`forum.boards.postAccess.${currentBoard.postAccess}`) }}</span>
              </p>
            </div>
            <component :is="currentBoard.followed ? 'md-outlined-button' : 'md-filled-tonal-button'" :disabled="directory.following.value" data-testid="board-follow-button" class="shrink-0" @click="onFollowBoard">
              {{ currentBoard.followed ? t('forum.board.following') : t('forum.board.follow') }}
            </component>
          </div>
          <div v-else-if="activeBoard && !directory.loaded.value && !directory.errorKey.value" data-testid="forum-board-context-skeleton" class="forum-feed__board-context" aria-hidden="true">
            <span class="ef-shimmer size-11 shrink-0 rounded-xl" />
            <div class="w-full space-y-2">
              <div class="ef-shimmer h-4 w-2/3 rounded" /><div class="ef-shimmer h-3 w-1/3 rounded" />
            </div>
          </div>

          <LoadErrorState
            v-if="showPartialError"
            data-testid="forum-partial-error"
            compact
            :message="t('common.loadFailed')"
            :pending="pageState.pending.value"
            retry-test-id="forum-retry"
            @retry="retryPage(true)"
          />

          <details v-if="pinned.length" :key="`${activeBoard}:${activeFilter}:${sort}`" class="forum-feed__pinned" data-testid="forum-pinned">
            <summary class="forum-feed__pinned-heading" data-testid="forum-toggle-pins">
              <span class="forum-feed__pinned-badge">
                <UIcon name="i-lucide-pin" class="size-3.5 shrink-0" aria-hidden="true" />
                <span>{{ t('forum.feed.pinned') }}</span>
                <span class="tabular-nums">{{ pinned.length }}</span>
              </span>
              <span class="forum-feed__pinned-preview">{{ pinned[0]?.title }}</span>
              <UIcon name="i-lucide-chevron-down" class="forum-feed__pinned-chevron size-4 shrink-0" aria-hidden="true" />
            </summary>
            <div class="forum-feed__pinned-list">
              <ForumTopicItem v-for="topic in pinned" :key="topic.id" :topic="topic" :show-board="false" compact />
            </div>
          </details>

          <div v-if="showSkeleton" data-testid="forum-skeleton" class="forum-feed__topics" aria-hidden="true">
            <ForumTopicCardSkeleton v-for="n in 8" :key="n" />
          </div>
          <template v-else>
            <div
              :key="feedMotionKey"
              class="forum-feed__topics"
              :class="{ 'forum-feed__topics--animated': feedTransitioned }"
              data-testid="forum-topic-list"
              :aria-busy="pending || loadingMore"
            >
              <ForumTopicCard v-for="topic in items" :key="topic.id" :topic="topic" :show-board="!activeBoard" />
              <ForumTopicCardSkeleton v-for="n in (loadingMore ? 3 : 0)" :key="`loading-${n}`" />
            </div>
            <EmptyState v-if="loaded && !error && !items.length" :key="`empty:${feedMotionKey}`" plain :message="t(activeSubject ? 'forum.subject.emptyFeed' : 'forum.empty')" />
            <LoadErrorState
              v-if="loadMoreError && !showPartialError"
              compact
              data-testid="forum-load-more-error"
              :message="t('common.loadFailed')"
              :pending="loadingMore"
              retry-test-id="forum-load-more-retry"
              @retry="requestMore()"
            />
            <InfiniteScrollSentinel
              v-else-if="items.length"
              data-testid="forum-feed-sentinel"
              load-more-test-id="forum-load-more"
              silent-loading
              :has-more="hasMore"
              :loading-more="loadingMore || pending"
              :auto-load="!autoLoadExhausted"
              @load-more="requestMore()"
              @continue="requestMore(true)"
            />
          </template>
        </template>
      </section>

      <aside
        v-if="!showPageError"
        ref="forumSidebarRef"
        data-testid="forum-home-sidebar"
        :aria-label="t('forum.feed.sidebarLabel')"
        class="forum-sidebar space-y-4"
        :style="forumSidebarStyle"
      >
        <ForumSubjectDiscovery :items="subjects.items.value" :loaded="subjects.loaded.value" :pending="subjects.pending.value" :error="subjects.error.value" :active-id="activeSubject" @retry="subjects.refresh()" />
        <ForumBoardNavigation
          v-if="directory.boards.value.length || (!directory.loaded.value && !directory.errorKey.value)"
          :boards="directory.boards.value"
          :active-board="activeBoard"
          :filter="activeFilter"
          :sort="sort"
          :subject="activeSubject"
          :loading="!directory.loaded.value && !directory.errorKey.value"
        />
      </aside>
    </div>
  </div>
</template>

<style scoped>
.forum-page { container: forum / inline-size; max-width: 84rem; margin-inline: auto; padding-block: 0.5rem 1.5rem; }
.forum-layout { display: grid; align-items: start; gap: 1.5rem; }
.forum-feed { container: forum-feed / inline-size; min-width: 0; color: var(--md-sys-color-on-surface); }
.forum-sidebar { display: none; min-width: 0; }
.forum-subject-banner {
  display: grid;
  gap: 0.5rem;
  border-radius: var(--md-sys-shape-large);
  background: var(--md-sys-color-surface-container-low);
  padding: 0.875rem 1rem;
}
.forum-subject-banner__icon { display: grid; width: 2.5rem; height: 2.5rem; flex-shrink: 0; place-items: center; border-radius: var(--md-sys-shape-medium); background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); }
.forum-subjects-mobile__summary { display: flex; min-height: 2.75rem; align-items: center; gap: 0.5rem; border-radius: var(--md-sys-shape-large); background: var(--md-sys-color-surface-container-low); padding: 0.5rem 0.875rem; font-size: 0.875rem; font-weight: 500; cursor: pointer; list-style: none; }
.forum-subjects-mobile__summary::-webkit-details-marker { display: none; }
.forum-subjects-mobile__chevron { transition: transform var(--ui-duration-standard) var(--md-motion-emphasized); }
.forum-subjects-mobile[open] .forum-subjects-mobile__chevron { transform: rotate(180deg); }
.forum-toolbar { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; grid-template-areas: "board sort tools" "filters filters filters"; align-items: center; gap: 0.375rem 0.5rem; margin-bottom: 1rem; }
.forum-toolbar__board { grid-area: board; min-width: 0; max-width: min(100%, 16rem); justify-self: start; }
.forum-toolbar__sort { grid-area: sort; }
.forum-toolbar__tools { grid-area: tools; }
.forum-toolbar__filters { position: relative; isolation: isolate; grid-area: filters; display: flex; min-width: 0; align-items: center; gap: 0.25rem; overflow-x: auto; padding-block: 0.125rem; }
.forum-toolbar__filter-indicator { position: absolute; top: 0; left: 0; z-index: 0; pointer-events: none; border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-secondary-container); will-change: transform, width, height; }
.forum-toolbar__filter-indicator--animated { transition: transform var(--ui-duration-enter) var(--md-motion-emphasized), width var(--ui-duration-enter) var(--md-motion-emphasized), height var(--ui-duration-standard) var(--md-motion-emphasized); }
.forum-toolbar__filter { position: relative; z-index: 1; display: inline-flex; min-height: 2.5rem; flex-shrink: 0; align-items: center; gap: 0.375rem; overflow: hidden; border-radius: var(--md-sys-shape-full); padding-inline: 0.875rem; color: var(--md-sys-color-on-surface-variant); font-size: 0.875rem; white-space: nowrap; cursor: pointer; transition: color var(--ui-duration-fast) var(--md-motion-emphasized), background-color var(--ui-duration-fast) var(--md-motion-emphasized); }
.forum-toolbar__filter[aria-pressed="false"]:hover { background: var(--md-sys-color-surface-container); color: var(--md-sys-color-on-surface); }
.forum-toolbar__filters:not(.has-indicator) .forum-toolbar__filter[aria-pressed="true"] { background: var(--md-sys-color-secondary-container); }
.forum-toolbar__filter[aria-pressed="true"] { color: var(--md-sys-color-on-secondary-container); font-weight: 600; }
.forum-toolbar__filter:focus-visible, .forum-feed__question-filter button:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.forum-feed__board-context {
  display: flex;
  align-items: center;
  gap: 0.875rem;
  margin-bottom: 1rem;
  border-radius: var(--md-sys-shape-large);
  background: var(--md-sys-color-surface-container-low);
  padding: 0.875rem 1rem;
}
.forum-feed__board-icon { display: grid; width: 2.75rem; height: 2.75rem; flex-shrink: 0; place-items: center; border-radius: var(--md-sys-shape-medium); background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); }
.forum-feed__question-filter { display: inline-flex; flex-wrap: wrap; gap: 0.25rem; margin-bottom: 1rem; border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-surface-container-low); padding: 0.25rem; }
.forum-feed__question-filter button { position: relative; display: inline-flex; min-height: 2.125rem; align-items: center; gap: 0.375rem; overflow: hidden; border-radius: var(--md-sys-shape-full); padding-inline: 0.875rem; color: var(--md-sys-color-on-surface-variant); font-size: 0.75rem; font-weight: 500; cursor: pointer; transition: background-color var(--ui-duration-fast) var(--md-motion-emphasized), color var(--ui-duration-fast) var(--md-motion-emphasized); }
.forum-feed__question-filter button[aria-pressed="true"] { background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); font-weight: 600; }
.forum-feed__pinned { margin-block: 0.5rem 1rem; overflow: hidden; border-radius: var(--md-sys-shape-large); background: var(--md-sys-color-surface-container-low); }
.forum-feed__pinned-heading { display: flex; height: 3rem; align-items: center; gap: 0.75rem; padding-inline: 0.875rem; color: var(--md-sys-color-on-surface); font-size: 0.75rem; cursor: pointer; list-style: none; transition: background-color var(--ui-duration-fast) var(--md-motion-emphasized); }
.forum-feed__pinned-heading:hover { background: var(--md-sys-color-surface-container); }
.forum-feed__pinned-heading::-webkit-details-marker { display: none; }
.forum-feed__pinned-heading:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: -2px; border-radius: inherit; }
.forum-feed__pinned-badge { display: inline-flex; flex-shrink: 0; align-items: center; gap: 0.375rem; border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-secondary-container); padding: 0.1875rem 0.625rem; color: var(--md-sys-color-on-secondary-container); font-weight: 600; }
.forum-feed__pinned-preview { min-width: 0; flex: 1; overflow: hidden; color: var(--md-sys-color-on-surface-variant); text-overflow: ellipsis; white-space: nowrap; }
.forum-feed__pinned-chevron { margin-left: auto; color: var(--md-sys-color-on-surface-variant); transition: transform var(--ui-duration-standard) var(--md-motion-emphasized); }
.forum-feed__pinned[open] .forum-feed__pinned-chevron { transform: rotate(180deg); }
.forum-feed__pinned[open] .forum-feed__pinned-preview { visibility: hidden; }
.forum-feed__pinned-list { padding: 0 0.375rem 0.375rem; animation: forum-feed-enter var(--ui-duration-standard) var(--md-motion-emphasized-decelerate); }
.forum-feed__topics { display: grid; gap: 0.75rem; }
.forum-feed__topics--animated { animation: forum-feed-enter var(--ui-duration-enter) var(--md-motion-emphasized-decelerate); }
@keyframes forum-feed-enter {
  from { opacity: 0; transform: translate3d(0, 0.375rem, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}
@container forum (min-width: 64rem) {
  .forum-subjects-mobile { display: none; }
  .forum-layout:not(.forum-layout--error) { grid-template-columns: minmax(0, 1fr) 20rem; }
  .forum-sidebar {
    display: block;
    position: sticky;
    top: var(--ef-sticky-sidebar-top, 0px);
  }
}
@container forum-feed (min-width: 44rem) {
  .forum-toolbar { grid-template-columns: auto minmax(0, 1fr) auto auto; grid-template-areas: "board filters sort tools"; }
}
@container forum-feed (max-width: 39.999rem) {
  .forum-toolbar__filter { padding-inline: 0.6875rem; }
  .forum-toolbar__filter-icon { display: none; }
  .forum-feed__board-context { padding: 0.75rem; }
  .forum-feed__board-icon { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .forum-subjects-mobile__chevron,
  .forum-toolbar__filter-indicator--animated,
  .forum-toolbar__filter,
  .forum-feed__question-filter button,
  .forum-feed__pinned-heading,
  .forum-feed__pinned-chevron { transition: none; }
  .forum-feed__pinned-list,
  .forum-feed__topics--animated { animation: none; }
}
</style>
