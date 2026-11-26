<script setup lang="ts">
import LoadErrorState from '../components/ui/LoadErrorState.vue'
import { computed, onMounted, onScopeDispose, ref, watch } from 'vue'
import { navigateTo, useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import { useSiteSettings } from '../composables/system/useSiteSettings'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { useSeo } from '../composables/ui/useSeo'
import { SEARCH_TAB_TYPE_MAP, useSearchResults, type SearchTabKey } from '../composables/content/useSearch'
import type { SearchUser } from '../features/search/api/search'
import PageHeader from '../components/content/common/PageHeader.vue'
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
const PAGE_SIZE = 20
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const siteSettings = useSiteSettings()
const { isAuthenticated, sessionKey } = useAuthSession()
const search = useSearchResults({ apiBase: useRuntimeConfig().public.apiBase as string | undefined })
const queryText = (key: string) => {
  const value = route.query[key]
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? ''
}
const keyword = computed(() => queryText('q'))
const tag = computed(() => queryText('tag'))
const TAB_MODULE_KEY: Partial<Record<SearchTabKey, string>> = {
  video: 'video',
  music: 'music',
  literature: 'literature',
  gallery: 'gallery',
  game: 'games',
  topic: 'community'
}
const tabs = computed(() => TABS.filter((tab) => {
  if (tag.value && ['topic', 'user'].includes(tab.key)) return false
  const mod = TAB_MODULE_KEY[tab.key]
  if (mod && !siteSettings.isModuleEnabled(mod)) return false
  if (tab.key === 'topic' && !isAuthenticated.value && !siteSettings.community.value.allowGuestView) return false
  return true
}))
const activeTab = computed<SearchTabKey>(() => tabs.value.find(tab => tab.key === queryText('tab'))?.key ?? 'all')
const currentPage = computed(() => {
  const page = Number(queryText('page') || '1')
  return Number.isSafeInteger(page) && page > 0 ? page : 1
})

useSeo({
  title: () => tag.value ? t('contentMeta.tagged', { tag: tag.value }) : keyword.value ? t('seo.search.titleWithQuery', { q: keyword.value }) : t('seo.search.title'),
  robots: 'noindex,follow'
})

const currentResults = computed(() => activeTab.value === 'user'
  ? search.userPage.value : activeTab.value === 'topic' ? search.topicPage.value : search.contentPage.value)
const hasResults = computed(() => (currentResults.value?.content.length ?? 0) > 0)
const totalPages = computed(() => currentResults.value?.totalPages ?? 0)
const totalElements = computed(() => currentResults.value?.totalElements ?? 0)
const contentType = computed(() => {
  const type = SEARCH_TAB_TYPE_MAP[activeTab.value]
  return type === 'TOPIC' || type === 'USER' ? null : type
})

function gotoTab(tab: SearchTabKey) {
  if (tab !== activeTab.value) void router.push({ path: '/search', query: { q: keyword.value || undefined, tag: tag.value || undefined, tab: tab === 'all' ? undefined : tab } })
}
function gotoPage(page: number) {
  if (page < 1 || page > totalPages.value || page === currentPage.value || search.pending.value) return
  void router.push({ path: '/search', query: { q: keyword.value || undefined, tag: tag.value || undefined, tab: activeTab.value === 'all' ? undefined : activeTab.value, page: String(page) } })
}
function reload() {
  if (!keyword.value && !tag.value) { search.reset(); return }
  return search.loadByType({ keyword: keyword.value, ...(tag.value ? { tag: tag.value } : {}), type: SEARCH_TAB_TYPE_MAP[activeTab.value], page: currentPage.value, size: PAGE_SIZE })
}

// Keep a stable result region; fast requests never flash a skeleton or an empty music container.
const showLoading = ref(false)
let loadingTimer: ReturnType<typeof setTimeout> | undefined
watch(() => search.pending.value, pending => {
  clearTimeout(loadingTimer)
  showLoading.value = false
  if (pending && typeof window !== 'undefined') loadingTimer = setTimeout(() => { showLoading.value = true }, 160)
}, { flush: 'sync' })
onScopeDispose(() => { clearTimeout(loadingTimer) })

watch(() => [keyword.value, tag.value, activeTab.value, currentPage.value, sessionKey.value], () => { void reload() }, { flush: 'sync' })
if (siteSettings.loaded.value && !siteSettings.isModuleEnabled('search')) void navigateTo('/', { replace: true })
onMounted(() => {
  void reload()
  void siteSettings.ensureLoaded().then(() => {
    if (!siteSettings.isModuleEnabled('search')) void navigateTo('/', { replace: true })
  })
})
</script>

<template>
  <div data-testid="search-page">
    <PageHeader icon="i-lucide-search" :title="tag ? t('contentMeta.tagged', { tag }) : t('search.title')" :description="keyword ? t('search.description', { keyword }) : tag ? '' : t('search.descriptionEmpty')" />
    <div v-if="tag" data-testid="search-tag-filter" class="my-4 flex items-center gap-2 text-sm text-[var(--md-sys-color-primary)]">
      <UIcon name="i-lucide-tag" class="size-4" />{{ t('contentMeta.tagged', { tag }) }}
      <NuxtLink :to="{ path: '/search', query: { q: keyword || undefined } }" :aria-label="t('contentMeta.clearTag')" class="grid size-8 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container)]"><UIcon name="i-lucide-x" class="size-4" /></NuxtLink>
    </div>
    <nav data-testid="search-tabs" class="mt-2 flex flex-wrap items-center gap-2">
      <button
        v-for="tab in tabs" :key="tab.key" type="button" :data-testid="`search-tab-${tab.key}`" :data-active="String(tab.key === activeTab)"
        :class="['inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition',
          tab.key === activeTab ? 'bg-blue-600 text-white dark:bg-blue-300 dark:text-[var(--md-sys-color-on-primary)] dark:hover:bg-blue-200 dark:hover:text-[var(--md-sys-color-on-primary-container)]'
            : 'bg-white text-slate-500 ring-1 ring-slate-100 hover:text-blue-600 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800 dark:hover:text-blue-300']"
        @click="gotoTab(tab.key)"
      >
        <UIcon :name="tab.icon" class="size-3.5" />{{ t(`search.tabs.${tab.key}`) }}
      </button>
    </nav>
    <section class="mt-6 min-h-48" :aria-busy="search.pending.value">
      <EmptyState v-if="!keyword && !tag" :message="t('search.emptyKeyword')" />
      <LoadErrorState v-else-if="search.error.value" data-testid="search-error" :message="t('search.loadFailed')" retry-test-id="search-retry" @retry="reload" />
      <div v-else-if="!search.loaded.value" data-testid="search-loading" class="min-h-48">
        <CardList v-if="showLoading && activeTab === 'user'" :items="[1, 2, 3, 4, 5, 6]" variant="grid" grid-gap-class="gap-5" aria-hidden="true">
          <template #default><UserCardSkeleton /></template>
        </CardList>
        <p v-else-if="showLoading" role="status" class="flex min-h-48 items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <UIcon name="i-lucide-loader-circle" class="size-4 animate-spin motion-reduce:animate-none" />{{ t('common.loading') }}
        </p>
      </div>
      <template v-else>
        <EmptyState v-if="!hasResults" :message="t('search.empty')" />
        <SearchContentResults v-else-if="contentType" :items="search.contentPage.value?.content ?? []" :type="contentType" />
        <div v-else-if="activeTab === 'topic'" data-testid="search-topic-list" class="grid gap-3">
          <ForumSearchResultRow v-for="topic in search.topicPage.value?.content" :key="topic.id" :data="topic" />
        </div>
        <CardList v-else :items="search.userPage.value?.content ?? []" variant="grid" grid-gap-class="gap-5">
          <template #default="{ item }"><UserCard :data="(item as SearchUser)" /></template>
        </CardList>
      </template>
    </section>
    <nav v-if="search.loaded.value && totalPages > 1" data-testid="search-pagination" class="mt-6 flex items-center justify-center gap-3 text-sm">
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
