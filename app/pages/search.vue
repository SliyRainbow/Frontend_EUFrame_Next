<script setup lang="ts">
import LoadErrorState from '../components/ui/LoadErrorState.vue'
import { computed, onMounted, onScopeDispose, ref, watch } from 'vue'
import { navigateTo, useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import { useSiteSettings } from '../composables/system/useSiteSettings'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { useSeo } from '../composables/ui/useSeo'
import { useTablist } from '../composables/ui/useTablist'
import { SEARCH_TAB_TYPE_MAP, useSearchResults, useSearchTrending, type SearchTabKey } from '../composables/search/useSearch'
import { useSearchHistory } from '../composables/search/useSearchHistory'
import {
  normalizeSearchTags,
  parseSearchPublishedWithin,
  parseSearchSort,
  SEARCH_MAX_TAG_LENGTH,
  SEARCH_MAX_TAGS,
  SEARCH_PUBLISHED_WITHIN_OPTIONS,
  type SearchPublishedWithin,
  type SearchResultRequest,
  type SearchSort,
  type SearchUser
} from '../features/discovery/api/search'
import PageHeader from '../components/ui/PageHeader.vue'
import CardList from '../components/content/common/CardList.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import SearchContentResults from '../components/content/search/SearchContentResults.vue'
import UserCard from '../components/user/UserCard.vue'
import UserCardSkeleton from '../components/user/UserCardSkeleton.vue'
import ForumSearchResultRow from '../components/forum/ForumSearchResultRow.vue'

const TABS: { key: SearchTabKey, icon: string }[] = [
  { key: 'all', icon: 'i-lucide-layers' }, { key: 'video', icon: 'i-lucide-video' },
  { key: 'music', icon: 'i-lucide-music' }, { key: 'literature', icon: 'i-lucide-book-open' },
  { key: 'gallery', icon: 'i-lucide-image' }, { key: 'game', icon: 'i-lucide-gamepad-2' },
  { key: 'topic', icon: 'i-lucide-message-square' }, { key: 'user', icon: 'i-lucide-users' }
]
const SORT_OPTIONS: { key: SearchSort, icon: string }[] = [
  { key: 'RELEVANCE', icon: 'i-lucide-sparkles' },
  { key: 'NEWEST', icon: 'i-lucide-clock-3' },
  { key: 'POPULAR', icon: 'i-lucide-flame' }
]
const PAGE_SIZE = 20
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const siteSettings = useSiteSettings()
const { isAuthenticated, sessionKey } = useAuthSession()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const search = useSearchResults({ apiBase })
const searchHistory = useSearchHistory('content')
const trending = useSearchTrending({ apiBase })
const queryText = (key: string) => {
  const value = route.query[key]
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? ''
}
const queryList = (key: string): string[] => {
  const value = route.query[key]
  if (!value) return []
  return (Array.isArray(value) ? value : [value]).filter((item): item is string => typeof item === 'string')
}
const keyword = computed(() => queryText('q'))
const legacyTag = computed(() => {
  const raw = queryText('tag')
  return raw.length <= SEARCH_MAX_TAG_LENGTH ? raw : ''
})
const rawTagsParam = computed(() => normalizeSearchTags(queryList('tags')))
const includedTags = computed(() => normalizeSearchTags([legacyTag.value, ...rawTagsParam.value]))
const excludedTags = computed(() => normalizeSearchTags(queryList('excludeTags')))
const hasTagFilters = computed(() => includedTags.value.length > 0 || excludedTags.value.length > 0)
const hasLegacySingleTag = computed(() =>
  Boolean(legacyTag.value)
  && rawTagsParam.value.length === 0
  && includedTags.value.length === 1
  && includedTags.value[0] === legacyTag.value
)
const hasSearchCriteria = computed(() => Boolean(keyword.value) || includedTags.value.length > 0)
const explicitSort = computed<SearchSort | undefined>(() => parseSearchSort(queryText('sort')))
const defaultSort = computed<SearchSort>(() => keyword.value ? 'RELEVANCE' : 'NEWEST')
const activeSort = computed<SearchSort>(() => explicitSort.value ?? defaultSort.value)
const activePublishedWithin = computed<SearchPublishedWithin>(() => parseSearchPublishedWithin(queryText('publishedWithin')) ?? 'ALL')
const headerTagSummary = computed(() => includedTags.value.join(', '))
const TAB_MODULE_KEY: Partial<Record<SearchTabKey, string>> = {
  video: 'video',
  music: 'music',
  literature: 'literature',
  gallery: 'gallery',
  game: 'games',
  topic: 'community'
}
const tabs = computed(() => TABS.filter((tab) => {
  if (hasTagFilters.value && ['topic', 'user'].includes(tab.key)) return false
  const mod = TAB_MODULE_KEY[tab.key]
  if (mod && !siteSettings.isModuleEnabled(mod)) return false
  if (tab.key === 'topic' && !isAuthenticated.value && !siteSettings.community.value.allowGuestView) return false
  return true
}))
const activeTab = computed<SearchTabKey>(() => tabs.value.find(tab => tab.key === queryText('tab'))?.key ?? 'all')
const {
  tablistRef: searchTablistRef,
  tablistAttrs: searchTablistAttrs,
  tabAttrs: searchTabAttrs,
  panelAttrs: searchTabPanelAttrs,
  onKeydown: onSearchTabKeydown
} = useTablist<SearchTabKey>({
  keys: () => tabs.value.map(tab => tab.key),
  activeKey: activeTab,
  onSelect: key => gotoTab(key),
  idPrefix: 'search-results',
  isPanelMounted: key => key === activeTab.value
})
const showContentFilters = computed(() => activeTab.value !== 'topic' && activeTab.value !== 'user')
const currentPage = computed(() => {
  const page = Number(queryText('page') || '1')
  return Number.isSafeInteger(page) && page > 0 ? page : 1
})

useSeo({
  title: () => headerTagSummary.value ? t('contentMeta.tagged', { tag: headerTagSummary.value }) : keyword.value ? t('seo.search.titleWithQuery', { q: keyword.value }) : t('seo.search.title'),
  robots: 'noindex,follow'
})

const currentResults = computed(() => activeTab.value === 'user'
  ? search.userPage.value
  : activeTab.value === 'topic' ? search.topicPage.value : search.contentPage.value)
const hasResults = computed(() => (currentResults.value?.content.length ?? 0) > 0)
const totalPages = computed(() => currentResults.value?.totalPages ?? 0)
const totalElements = computed(() => currentResults.value?.totalElements ?? 0)
const contentType = computed(() => {
  const type = SEARCH_TAB_TYPE_MAP[activeTab.value]
  return type === 'TOPIC' || type === 'USER' ? null : type
})

interface SearchQueryOverrides {
  tab?: SearchTabKey
  page?: number
  sort?: SearchSort | null
  publishedWithin?: SearchPublishedWithin | null
  includedTags?: string[]
  excludedTags?: string[]
  preserveLegacyTag?: boolean
}

function buildSearchQuery(overrides: SearchQueryOverrides = {}) {
  const nextTab = overrides.tab ?? activeTab.value
  const isContentTab = nextTab !== 'topic' && nextTab !== 'user'
  const nextIncluded = isContentTab ? (overrides.includedTags ?? includedTags.value) : []
  const nextExcluded = isContentTab ? (overrides.excludedTags ?? excludedTags.value) : []
  const nextSort = isContentTab
    ? (overrides.sort === null ? undefined : (overrides.sort ?? explicitSort.value))
    : undefined
  const nextPublishedWithin = isContentTab
    ? (overrides.publishedWithin === null ? 'ALL' : (overrides.publishedWithin ?? activePublishedWithin.value))
    : 'ALL'

  const keepLegacy = Boolean(overrides.preserveLegacyTag)
    && isContentTab
    && hasLegacySingleTag.value
    && overrides.includedTags === undefined
  const query: Record<string, string | undefined> = {
    q: keyword.value || undefined,
    tab: nextTab === 'all' ? undefined : nextTab
  }
  if (keepLegacy) {
    query.tag = legacyTag.value
  } else if (nextIncluded.length > 0) {
    query.tags = nextIncluded.join(',')
  }
  if (nextExcluded.length > 0) {
    query.excludeTags = nextExcluded.join(',')
  }
  if (nextSort) {
    query.sort = nextSort
  }
  if (nextPublishedWithin !== 'ALL') {
    query.publishedWithin = nextPublishedWithin
  }
  if (overrides.page && overrides.page > 1) {
    query.page = String(overrides.page)
  }
  return query
}

function gotoTab(tab: SearchTabKey) {
  if (tab !== activeTab.value) void router.push({ path: '/search', query: buildSearchQuery({ tab, preserveLegacyTag: true }) })
}
function gotoPage(page: number) {
  if (page < 1 || page > totalPages.value || page === currentPage.value || search.pending.value) return
  void router.push({ path: '/search', query: buildSearchQuery({ page, preserveLegacyTag: true }) })
}
function setSort(nextSort: SearchSort) {
  if (nextSort === activeSort.value && (explicitSort.value === nextSort || nextSort === defaultSort.value)) return
  void router.push({
    path: '/search',
    query: buildSearchQuery({
      sort: nextSort === defaultSort.value ? null : nextSort,
      preserveLegacyTag: true
    })
  })
}
function setPublishedWithin(nextWindow: SearchPublishedWithin) {
  if (nextWindow === activePublishedWithin.value) return
  void router.push({
    path: '/search',
    query: buildSearchQuery({
      publishedWithin: nextWindow === 'ALL' ? null : nextWindow,
      preserveLegacyTag: true
    })
  })
}

const tagInput = ref('')
const tagError = ref('')

function addTags(mode: 'include' | 'exclude') {
  tagError.value = ''
  const rawPieces = tagInput.value.split(',').map(piece => piece.trim()).filter(Boolean)
  if (rawPieces.length === 0) return

  if (rawPieces.some(piece => piece.length > SEARCH_MAX_TAG_LENGTH)) {
    tagError.value = t('search.tags.tooLong', { max: SEARCH_MAX_TAG_LENGTH })
    return
  }

  const targetList = mode === 'include' ? [...includedTags.value] : [...excludedTags.value]
  const oppositeList = mode === 'include' ? [...excludedTags.value] : [...includedTags.value]
  const seen = new Set(targetList.map(item => item.toLowerCase()))
  const addedKeys = new Set<string>()

  for (const piece of rawPieces) {
    const key = piece.toLowerCase()
    if (seen.has(key)) continue
    if (targetList.length >= SEARCH_MAX_TAGS) {
      tagError.value = t('search.tags.limitReached', { max: SEARCH_MAX_TAGS })
      return
    }
    seen.add(key)
    addedKeys.add(key)
    targetList.push(piece)
  }

  tagInput.value = ''
  if (addedKeys.size === 0) return

  const filteredOpposite = oppositeList.filter(item => !addedKeys.has(item.toLowerCase()))
  const nextIncluded = mode === 'include' ? targetList : filteredOpposite
  const nextExcluded = mode === 'exclude' ? targetList : filteredOpposite
  void router.push({
    path: '/search',
    query: buildSearchQuery({ includedTags: nextIncluded, excludedTags: nextExcluded })
  })
}

function removeIncludedTag(target: string) {
  tagError.value = ''
  const key = target.toLowerCase()
  const nextIncluded = includedTags.value.filter(item => item.toLowerCase() !== key)
  void router.push({ path: '/search', query: buildSearchQuery({ includedTags: nextIncluded }) })
}

function removeExcludedTag(target: string) {
  tagError.value = ''
  const key = target.toLowerCase()
  const nextExcluded = excludedTags.value.filter(item => item.toLowerCase() !== key)
  void router.push({ path: '/search', query: buildSearchQuery({ excludedTags: nextExcluded }) })
}

function clearAllTags() {
  tagError.value = ''
  void router.push({ path: '/search', query: buildSearchQuery({ includedTags: [], excludedTags: [] }) })
}

function tabHitCount(key: SearchTabKey): number {
  const counts = search.overview.value
  if (!counts || hasTagFilters.value) return 0
  switch (key) {
    case 'video': return counts.videoCount
    case 'music': return counts.musicCount
    case 'literature': return counts.literatureCount
    case 'gallery': return counts.galleryCount
    case 'game': return counts.gameCount
    case 'topic': return counts.topicCount
    case 'user': return counts.userCount
    default: return 0
  }
}

const crossDomainTopicCount = computed(() =>
  activeTab.value === 'all' && !hasTagFilters.value && tabs.value.some(item => item.key === 'topic')
    ? (search.overview.value?.topicCount ?? 0)
    : 0
)
const crossDomainUserCount = computed(() =>
  activeTab.value === 'all' && !hasTagFilters.value && tabs.value.some(item => item.key === 'user')
    ? (search.overview.value?.userCount ?? 0)
    : 0
)

function reload() {
  if (!hasSearchCriteria.value) { search.reset(); return }
  const type = SEARCH_TAB_TYPE_MAP[activeTab.value]
  const isContentTab = type !== 'TOPIC' && type !== 'USER'
  const request: SearchResultRequest = {
    keyword: keyword.value,
    type,
    page: currentPage.value,
    size: PAGE_SIZE
  }
  if (isContentTab) {
    if (hasLegacySingleTag.value) {
      request.tag = legacyTag.value
    } else if (includedTags.value.length > 0) {
      request.tags = includedTags.value
    }
    if (excludedTags.value.length > 0) {
      request.excludeTags = excludedTags.value
    }
    if (explicitSort.value) {
      request.sort = explicitSort.value
    }
    if (activePublishedWithin.value !== 'ALL') {
      request.publishedWithin = activePublishedWithin.value
    }
  }
  return search.loadByType(request)
}

// Keep a stable result region; fast requests never flash a skeleton or an empty music container.
const showLoading = ref(false)
let loadingTimer: ReturnType<typeof setTimeout> | undefined
watch(() => search.pending.value, (pending) => {
  clearTimeout(loadingTimer)
  showLoading.value = false
  if (pending && typeof window !== 'undefined') loadingTimer = setTimeout(() => { showLoading.value = true }, 160)
}, { flush: 'sync' })
onScopeDispose(() => { clearTimeout(loadingTimer) })

watch(
  () => [
    keyword.value,
    includedTags.value.join(','),
    excludedTags.value.join(','),
    explicitSort.value ?? '',
    activePublishedWithin.value,
    activeTab.value,
    currentPage.value,
    sessionKey.value
  ],
  () => { void reload() },
  { flush: 'sync' }
)
function reloadOverview() {
  return search.loadOverview(hasTagFilters.value ? '' : keyword.value)
}

function runQuickSearch(term: string) {
  const trimmed = term.trim()
  if (!trimmed) return
  searchHistory.add(trimmed)
  void router.push({ path: '/search', query: { q: trimmed } })
}

watch(keyword, (value) => {
  if (value) searchHistory.add(value)
})

watch([hasSearchCriteria, sessionKey], ([hasCriteria], [, prevSession]) => {
  if (sessionKey.value !== prevSession) {
    trending.reset()
  }
  if (!hasCriteria && !trending.loaded.value && !trending.pending.value) {
    void trending.load()
  }
})

watch([keyword, hasTagFilters, sessionKey], () => { void reloadOverview() }, { flush: 'sync' })
if (siteSettings.loaded.value && !siteSettings.isModuleEnabled('search')) void navigateTo('/', { replace: true })
onMounted(() => {
  if (keyword.value) searchHistory.add(keyword.value)
  if (!hasSearchCriteria.value) void trending.load()
  void reload()
  void reloadOverview()
  void siteSettings.ensureLoaded().then(() => {
    if (!siteSettings.isModuleEnabled('search')) void navigateTo('/', { replace: true })
  })
})
</script>

<template>
  <div data-testid="search-page">
    <PageHeader icon="i-lucide-search" :title="headerTagSummary ? t('contentMeta.tagged', { tag: headerTagSummary }) : t('search.title')" :description="keyword ? t('search.description', { keyword }) : headerTagSummary ? '' : t('search.descriptionEmpty')" />
    <div
      ref="searchTablistRef"
      v-bind="searchTablistAttrs"
      data-testid="search-tabs"
      :aria-label="t('search.tabs.label')"
      class="mt-2 flex flex-wrap items-center gap-2"
      @keydown="onSearchTabKeydown"
    >
      <button
        v-for="tab in tabs"
        :key="tab.key"
        type="button"
        v-bind="searchTabAttrs(tab.key)"
        :data-testid="`search-tab-${tab.key}`"
        :data-active="String(tab.key === activeTab)"
        :class="['inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition',
                 tab.key === activeTab ? 'bg-blue-600 text-white dark:bg-blue-300 dark:text-[var(--md-sys-color-on-primary)] dark:hover:bg-blue-200 dark:hover:text-[var(--md-sys-color-on-primary-container)]'
                 : 'bg-white text-slate-500 ring-1 ring-slate-100 hover:text-blue-600 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800 dark:hover:text-blue-300']"
        @click="gotoTab(tab.key)"
      >
        <UIcon :name="tab.icon" class="size-3.5" />
        <span>{{ t(`search.tabs.${tab.key}`) }}</span>
        <span v-if="tabHitCount(tab.key) > 0" class="ml-0.5 text-[11px] tabular-nums opacity-75">
          {{ tabHitCount(tab.key) > 99 ? '99+' : tabHitCount(tab.key) }}
        </span>
      </button>
    </div>
    <div
      v-if="showContentFilters"
      data-testid="search-content-filters"
      class="mt-3 flex flex-col gap-3 rounded-2xl bg-[var(--md-sys-color-surface-container-low)] p-3.5"
    >
      <div class="flex flex-wrap items-center gap-x-5 gap-y-2.5">
        <div data-testid="search-sort-bar" class="flex flex-wrap items-center gap-1.5" role="group" :aria-label="t('search.sort.label')">
          <span class="mr-1 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">{{ t('search.sort.label') }}</span>
          <button
            v-for="option in SORT_OPTIONS"
            :key="option.key"
            type="button"
            :data-testid="`search-sort-${option.key}`"
            :data-active="String(activeSort === option.key)"
            :aria-pressed="activeSort === option.key"
            :class="[
              'inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold transition',
              activeSort === option.key
                ? 'bg-blue-600 text-white dark:bg-blue-300 dark:text-[var(--md-sys-color-on-primary)]'
                : 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface-variant)] ring-1 ring-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-primary)]'
            ]"
            @click="setSort(option.key)"
          >
            <UIcon :name="option.icon" class="size-3.5" />
            <span>{{ t(`search.sort.${option.key}`) }}</span>
          </button>
        </div>
        <div data-testid="search-published-within" class="flex flex-wrap items-center gap-1.5" role="group" :aria-label="t('search.publishedWithin.label')">
          <span class="mr-1 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">{{ t('search.publishedWithin.label') }}</span>
          <button
            v-for="windowOption in SEARCH_PUBLISHED_WITHIN_OPTIONS"
            :key="windowOption"
            type="button"
            :data-testid="`search-published-${windowOption}`"
            :data-active="String(activePublishedWithin === windowOption)"
            :aria-pressed="activePublishedWithin === windowOption"
            :class="[
              'inline-flex h-8 items-center rounded-full px-3 text-xs font-semibold transition',
              activePublishedWithin === windowOption
                ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                : 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface-variant)] ring-1 ring-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-primary)]'
            ]"
            @click="setPublishedWithin(windowOption)"
          >
            {{ t(`search.publishedWithin.${windowOption}`) }}
          </button>
        </div>
      </div>
      <div data-testid="search-tag-controls" class="flex flex-col gap-2">
        <form class="flex flex-wrap items-center gap-2" @submit.prevent="addTags('include')">
          <span class="inline-flex items-center gap-1 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
            <UIcon name="i-lucide-tag" class="size-3.5" />
            <span>{{ t('search.tags.label') }}</span>
          </span>
          <input
            v-model="tagInput"
            type="text"
            data-testid="search-tag-input"
            :placeholder="t('search.tags.placeholder')"
            :aria-label="t('search.tags.placeholder')"
            class="h-8 min-w-44 flex-1 rounded-full bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 text-xs text-[var(--md-sys-color-on-surface)] ring-1 ring-[var(--md-sys-color-outline-variant)] placeholder:text-[var(--ef-text-placeholder)] focus:outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)] sm:max-w-64"
            @input="tagError = ''"
          >
          <button
            type="submit"
            data-testid="search-tag-add-include"
            class="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--md-sys-color-primary-container)] px-3 text-xs font-semibold text-[var(--md-sys-color-on-primary-container)] transition hover:opacity-90"
          >
            <UIcon name="i-lucide-plus" class="size-3.5" />
            <span>{{ t('search.tags.addInclude') }}</span>
          </button>
          <button
            type="button"
            data-testid="search-tag-add-exclude"
            class="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] px-3 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] transition hover:text-[var(--md-sys-color-error)]"
            @click="addTags('exclude')"
          >
            <span aria-hidden="true">-</span>
            <span>{{ t('search.tags.addExclude') }}</span>
          </button>
        </form>
        <p v-if="tagError" data-testid="search-tag-error" role="alert" class="text-xs font-medium text-[var(--md-sys-color-error)]">
          {{ tagError }}
        </p>
        <div v-if="hasTagFilters" data-testid="search-tag-filter" class="flex flex-wrap items-center gap-1.5">
          <span
            v-for="item in includedTags"
            :key="`inc-${item.toLowerCase()}`"
            data-testid="search-tag-chip-include"
            class="inline-flex items-center gap-1 rounded-full bg-[var(--md-sys-color-primary-container)] py-1 pl-2.5 pr-1.5 text-xs font-medium text-[var(--md-sys-color-on-primary-container)]"
          >
            <UIcon name="i-lucide-tag" class="size-3" />
            <span>{{ item }}</span>
            <button
              type="button"
              data-testid="search-tag-remove-include"
              :aria-label="t('search.tags.remove', { tag: item })"
              class="grid size-5 place-items-center rounded-full transition hover:bg-black/10 dark:hover:bg-white/10"
              @click="removeIncludedTag(item)"
            >
              <UIcon name="i-lucide-x" class="size-3" />
            </button>
          </span>
          <span
            v-for="item in excludedTags"
            :key="`exc-${item.toLowerCase()}`"
            data-testid="search-tag-chip-exclude"
            class="inline-flex items-center gap-1 rounded-full bg-[var(--md-sys-color-error-container)] py-1 pl-2.5 pr-1.5 text-xs font-medium text-[var(--md-sys-color-on-error-container)]"
          >
            <span aria-hidden="true">-</span>
            <span>{{ item }}</span>
            <button
              type="button"
              data-testid="search-tag-remove-exclude"
              :aria-label="t('search.tags.remove', { tag: item })"
              class="grid size-5 place-items-center rounded-full transition hover:bg-black/10 dark:hover:bg-white/10"
              @click="removeExcludedTag(item)"
            >
              <UIcon name="i-lucide-x" class="size-3" />
            </button>
          </span>
          <button
            type="button"
            data-testid="search-tag-clear-all"
            class="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] transition hover:bg-[var(--md-sys-color-surface-container-high)]"
            @click="clearAllTags"
          >
            <UIcon name="i-lucide-x" class="size-3" />
            <span>{{ t('search.tags.clearAll') }}</span>
          </button>
        </div>
      </div>
    </div>
    <div
      v-if="crossDomainTopicCount > 0 || crossDomainUserCount > 0"
      data-testid="search-cross-domain-bar"
      class="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-[var(--md-sys-color-surface-container-low)] px-3.5 py-2 text-xs text-[var(--md-sys-color-on-surface-variant)]"
    >
      <span>{{ t('search.crossDomainHint') }}</span>
      <button
        v-if="crossDomainTopicCount > 0"
        type="button"
        class="inline-flex items-center gap-1 rounded-full bg-[var(--md-sys-color-secondary-container)] px-3 py-1 font-semibold text-[var(--md-sys-color-on-secondary-container)] transition hover:opacity-90"
        @click="gotoTab('topic')"
      >
        <UIcon name="i-lucide-message-square" class="size-3.5" />
        <span>{{ t('search.crossDomainTopics', { count: crossDomainTopicCount }) }}</span>
      </button>
      <button
        v-if="crossDomainUserCount > 0"
        type="button"
        class="inline-flex items-center gap-1 rounded-full bg-[var(--md-sys-color-secondary-container)] px-3 py-1 font-semibold text-[var(--md-sys-color-on-secondary-container)] transition hover:opacity-90"
        @click="gotoTab('user')"
      >
        <UIcon name="i-lucide-users" class="size-3.5" />
        <span>{{ t('search.crossDomainUsers', { count: crossDomainUserCount }) }}</span>
      </button>
    </div>
    <section class="mt-6 min-h-48" v-bind="searchTabPanelAttrs()" :aria-busy="search.pending.value">
      <div v-if="!hasSearchCriteria" data-testid="search-empty-discovery" class="space-y-4">
        <EmptyState
          plain
          :compact="searchHistory.items.value.length > 0 || trending.terms.value.length > 0"
          :message="t('search.emptyKeyword')"
        />
        <div
          v-if="searchHistory.items.value.length > 0 || trending.terms.value.length > 0"
          class="mx-auto max-w-3xl space-y-5 rounded-2xl bg-[var(--md-sys-color-surface-container-low)] p-4 sm:p-5"
        >
          <div v-if="searchHistory.items.value.length > 0" data-testid="search-empty-recent" class="space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
                <UIcon name="i-lucide-history" class="size-3.5" />
                <span>{{ t('search.recentTitle') }}</span>
              </span>
              <button
                type="button"
                data-testid="search-empty-history-clear"
                class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] transition hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]"
                @click="searchHistory.clear()"
              >
                <UIcon name="i-lucide-trash-2" class="size-3" />
                <span>{{ t('search.clearHistory') }}</span>
              </button>
            </div>
            <div class="flex flex-wrap gap-2">
              <span
                v-for="term in searchHistory.items.value"
                :key="term"
                class="inline-flex max-w-full items-center rounded-full bg-[var(--md-sys-color-surface-container-lowest)] text-xs text-[var(--md-sys-color-on-surface)] ring-1 ring-[var(--md-sys-color-outline-variant)] transition hover:bg-[var(--md-sys-color-secondary-container)] hover:text-[var(--md-sys-color-on-secondary-container)]"
              >
                <button
                  type="button"
                  data-testid="search-empty-recent-item"
                  class="max-w-52 truncate py-1.5 pl-3 pr-1.5 text-left font-medium"
                  @click="runQuickSearch(term)"
                >
                  {{ term }}
                </button>
                <button
                  type="button"
                  data-testid="search-empty-recent-remove"
                  :aria-label="t('search.removeHistoryItem', { term })"
                  class="mr-1 grid size-6 shrink-0 place-items-center rounded-full text-[var(--md-sys-color-on-surface-variant)] transition hover:bg-black/10 hover:text-[var(--md-sys-color-on-surface)] dark:hover:bg-white/10"
                  @click.stop="searchHistory.remove(term)"
                >
                  <UIcon name="i-lucide-x" class="size-3" />
                </button>
              </span>
            </div>
          </div>
          <div v-if="trending.terms.value.length > 0" data-testid="search-empty-trending" class="space-y-2.5">
            <div class="flex items-center gap-1.5 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
              <UIcon name="i-lucide-flame" class="size-3.5 text-orange-500" />
              <span>{{ t('search.trendingTitle') }}</span>
            </div>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="(item, index) in trending.terms.value"
                :key="item.tagId ?? item.term"
                type="button"
                data-testid="search-empty-trending-item"
                class="inline-flex items-center gap-1.5 rounded-full bg-[var(--md-sys-color-surface-container-lowest)] px-3 py-1.5 text-xs font-medium text-[var(--md-sys-color-on-surface)] ring-1 ring-[var(--md-sys-color-outline-variant)] transition hover:bg-[var(--md-sys-color-secondary-container)] hover:text-[var(--md-sys-color-on-secondary-container)]"
                @click="runQuickSearch(item.term)"
              >
                <span
                  :class="[
                    'text-[11px] font-bold tabular-nums',
                    index < 3 ? 'text-orange-500 dark:text-orange-400' : 'text-[var(--md-sys-color-on-surface-variant)]'
                  ]"
                >
                  {{ index + 1 }}
                </span>
                <span>{{ item.term }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
      <LoadErrorState v-else-if="search.error.value" data-testid="search-error" :pending="search.pending.value" :message="t('search.loadFailed')" retry-test-id="search-retry" @retry="reload" />
      <div v-else-if="!search.loaded.value" data-testid="search-loading" class="min-h-48">
        <CardList v-if="showLoading && activeTab === 'user'" :items="[1, 2, 3, 4, 5, 6]" variant="grid" grid-gap-class="gap-5" aria-hidden="true">
          <template #default>
            <UserCardSkeleton />
          </template>
        </CardList>
        <p v-else-if="showLoading" role="status" class="flex min-h-48 items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <UIcon name="i-lucide-loader-circle" class="size-4 animate-spin motion-reduce:animate-none" />{{ t('common.loading') }}
        </p>
      </div>
      <template v-else>
        <EmptyState v-if="!hasResults" plain :message="t('search.empty')" />
        <SearchContentResults v-else-if="contentType" :items="search.contentPage.value?.content ?? []" :type="contentType" />
        <div v-else-if="activeTab === 'topic'" data-testid="search-topic-list" class="grid gap-3">
          <ForumSearchResultRow v-for="topic in search.topicPage.value?.content" :key="topic.id" :data="topic" />
        </div>
        <CardList v-else :items="search.userPage.value?.content ?? []" variant="grid" grid-gap-class="gap-5">
          <template #default="{ item }">
            <UserCard :data="(item as SearchUser)" />
          </template>
        </CardList>
      </template>
    </section>
    <nav v-if="search.loaded.value && totalPages > 1" data-testid="search-pagination" :aria-label="t('common.pagination.label')" class="mt-6 flex items-center justify-center gap-3 text-sm">
      <button type="button" data-testid="search-pagination-prev" class="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 px-4 font-semibold text-slate-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-800 dark:text-slate-300" :disabled="currentPage <= 1 || search.pending.value" @click="gotoPage(currentPage - 1)">
        <UIcon name="i-lucide-chevron-left" class="size-4" />{{ t('search.pagePrev') }}
      </button>
      <span data-testid="search-pagination-info" class="text-xs font-semibold text-slate-500 dark:text-slate-400">{{ t('search.pageInfo', { page: currentPage, total: totalPages, count: totalElements }) }}</span>
      <button type="button" data-testid="search-pagination-next" class="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 px-4 font-semibold text-slate-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-800 dark:text-slate-300" :disabled="currentPage >= totalPages || search.pending.value" @click="gotoPage(currentPage + 1)">
        {{ t('search.pageNext') }}<UIcon name="i-lucide-chevron-right" class="size-4" />
      </button>
    </nav>
  </div>
</template>
