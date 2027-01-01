<script setup lang="ts">
/**
 * 推荐与搜索工作台面板（`/admin/operations/discovery`）：
 * 采用 `AdminSectionSwitch` 胶囊分段切换三块独立子域：
 * 1. 个性化推荐各召回渠道曝光/点击转化指标（`AdminRecommendationMetrics`）；
 * 2. 新用户首次访问冷启动兴趣引导词条排序与管理（`AdminInterestOptionsEditor`）；
 * 3. 全文检索与同义词引擎（Meilisearch / PostgreSQL）实时健康状态与索引同步（`AdminSearchEngineStatusCard`）。
 */
import { computed, defineAsyncComponent, reactive, ref, useId, watch } from 'vue'
import { useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
import AdminSectionSwitch, { type AdminSwitchOption } from '../AdminSectionSwitch.vue'
import { createTablistIds } from '../../../composables/ui/useTablist'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useAdminErrorHandler } from '../../../composables/admin/useAdminErrorHandler'
import { fetchContentSearchEngineStatus, synchronizeContentSearchIndex } from '../../../features/content/api/tagAdmin'
import type { ContentSearchEngineStatus, ContentTagRef } from '../../../features/content/model/tag'
import { fetchInterestOptions, saveInterestOptions } from '../../../features/recommendation/api/interestOptionAdmin'
import { ApiError } from '../../../services/http'

const AdminInterestOptionsEditor = defineAsyncComponent(() => import('../content/AdminInterestOptionsEditor.vue'))
const AdminSearchEngineStatusCard = defineAsyncComponent(() => import('../content/AdminSearchEngineStatusCard.vue'))
const AdminRecommendationMetrics = defineAsyncComponent(() => import('../recommendation/AdminRecommendationMetrics.vue'))

type DiscoveryTab = 'metrics' | 'interests' | 'searchEngine'

const { t } = useI18n()
const sectionTabsPrefix = `admin-discovery-section-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
const metricsPanelIds = createTablistIds(sectionTabsPrefix, 'metrics')
const interestsPanelIds = createTablistIds(sectionTabsPrefix, 'interests')
const searchEnginePanelIds = createTablistIds(sectionTabsPrefix, 'searchEngine')
const route = useRoute()
const router = useRouter()
const feedback = useFeedback()
const handleError = useAdminErrorHandler()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const { sessionKey } = useAuthSession()
const reads = useRequestScope(sessionKey)
const optionReads = useRequestScope(sessionKey)
const writes = useRequestScope(sessionKey)

function resolveTab(raw: unknown): DiscoveryTab {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (value === 'interests' || value === 'searchEngine') return value
  return 'metrics'
}

const activeTab = ref<DiscoveryTab>(resolveTab(route.query.tab))
const activatedTabs = reactive<Record<DiscoveryTab, boolean>>({
  metrics: activeTab.value === 'metrics',
  interests: activeTab.value === 'interests',
  searchEngine: activeTab.value === 'searchEngine'
})

watch(() => route.query.tab, (raw) => {
  const next = resolveTab(raw)
  if (next !== activeTab.value) activeTab.value = next
})

function switchTab(next: string) {
  const resolved = resolveTab(next)
  if (resolved === activeTab.value) return
  activeTab.value = resolved
  void router.replace({
    query: {
      ...route.query,
      tab: resolved === 'metrics' ? undefined : resolved
    }
  })
}

const sectionOptions = computed<AdminSwitchOption[]>(() => [
  { key: 'metrics', label: t('admin.recommendationMetrics.tabs.metrics'), icon: 'i-lucide-chart-column' },
  { key: 'interests', label: t('admin.recommendationMetrics.tabs.interests'), icon: 'i-lucide-compass' },
  { key: 'searchEngine', label: t('admin.recommendationMetrics.tabs.searchEngine'), icon: 'i-lucide-database-zap' }
])

const searchStatus = ref<ContentSearchEngineStatus | null>(null)
const searchStatusLoaded = ref(false)
const searchStatusPending = ref(false)
const syncing = ref(false)
const interestOptions = ref<ContentTagRef[]>([])
const optionsLoaded = ref(false)
const optionsPending = ref(false)
const optionsError = ref<string | null>(null)
const savingOptions = ref(false)

watch(sessionKey, () => {
  searchStatus.value = null
  searchStatusLoaded.value = false
  searchStatusPending.value = false
  syncing.value = false
  interestOptions.value = []
  optionsLoaded.value = false
  optionsPending.value = false
  optionsError.value = null
  savingOptions.value = false
  ensureTabLoaded(activeTab.value)
}, { flush: 'sync' })

async function loadSearchStatus() {
  const request = reads.begin(true)
  searchStatusPending.value = true
  try {
    const status = await fetchContentSearchEngineStatus({ apiBase, signal: request.signal })
    if (!request.current()) return
    searchStatus.value = status
    searchStatusLoaded.value = true
  } catch (error) {
    if (error instanceof ApiError) error.silent = true
  } finally {
    if (request.current()) searchStatusPending.value = false
    request.finish()
  }
}

async function loadInterestOptions() {
  const request = optionReads.begin(true)
  optionsPending.value = true
  optionsError.value = null
  try {
    const list = await fetchInterestOptions({ apiBase, signal: request.signal })
    if (!request.current()) return
    interestOptions.value = list
    optionsLoaded.value = true
  } catch (error) {
    if (request.current()) {
      if (error instanceof ApiError) error.silent = true
      optionsError.value = error instanceof Error ? error.message : t('admin.common.operationFailed')
    }
  } finally {
    if (request.current()) optionsPending.value = false
    request.finish()
  }
}

async function updateInterestOptions(next: ContentTagRef[]) {
  if (savingOptions.value || syncing.value) return
  const previous = interestOptions.value
  interestOptions.value = next
  const request = writes.begin()
  savingOptions.value = true
  try {
    const saved = await saveInterestOptions(next.map(item => item.id), { apiBase, signal: request.signal })
    if (request.current()) interestOptions.value = saved
  } catch (error) {
    if (request.current()) {
      interestOptions.value = previous
      handleError(error)
    }
  } finally {
    if (request.current()) savingOptions.value = false
    request.finish()
  }
}

async function syncSearch(fullRebuild: boolean) {
  if (syncing.value || savingOptions.value) return
  const request = writes.begin()
  syncing.value = true
  try {
    const status = await synchronizeContentSearchIndex(fullRebuild, { apiBase, signal: request.signal })
    if (!request.current()) return
    searchStatus.value = status
    feedback.success(t('admin.contentTags.searchEngine.syncedToast'))
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) syncing.value = false
    request.finish()
  }
}

function ensureTabLoaded(tab: DiscoveryTab) {
  if (import.meta.server) return
  if (tab === 'interests' && !optionsLoaded.value && !optionsPending.value) {
    void loadInterestOptions()
  } else if (tab === 'searchEngine' && !searchStatusLoaded.value && !searchStatusPending.value) {
    void loadSearchStatus()
  }
}

watch(activeTab, (tab) => {
  activatedTabs[tab] = true
  ensureTabLoaded(tab)
}, { immediate: true })
</script>

<template>
  <section data-testid="admin-recommendation-page" class="space-y-4 pb-8">
    <PageHeader
      icon="i-lucide-chart-column"
      :title="t('admin.recommendationMetrics.workspaceTitle')"
      :description="t('admin.recommendationMetrics.workspaceDescription')"
    />

    <AdminSectionSwitch
      :options="sectionOptions"
      :model-value="activeTab"
      :aria-label="t('admin.recommendationMetrics.workspaceTitle')"
      :id-prefix="sectionTabsPrefix"
      panel-mode="single"
      test-id="admin-discovery-section-switch"
      @update:model-value="switchTab"
    />

    <div
      v-if="activatedTabs.metrics"
      v-show="activeTab === 'metrics'"
      :id="metricsPanelIds.panelId"
      role="tabpanel"
      :aria-labelledby="metricsPanelIds.tabId"
    >
      <AdminRecommendationMetrics :show-header="false" />
    </div>

    <div
      v-if="activatedTabs.interests"
      v-show="activeTab === 'interests'"
      :id="interestsPanelIds.panelId"
      role="tabpanel"
      :aria-labelledby="interestsPanelIds.tabId"
      class="admin-surface-card p-1"
    >
      <div v-if="optionsPending && !optionsLoaded" class="space-y-3 p-5">
        <div class="ef-shimmer h-6 w-48 rounded-lg" />
        <div class="ef-shimmer h-16 rounded-xl" />
      </div>
      <LoadErrorState
        v-else-if="optionsError && !optionsLoaded"
        compact
        :message="optionsError"
        :pending="optionsPending"
        retry-test-id="admin-interest-options-retry"
        @retry="loadInterestOptions"
      />
      <AdminInterestOptionsEditor
        v-else
        :options="interestOptions"
        :saving="savingOptions || syncing"
        @change="updateInterestOptions"
      />
    </div>

    <div
      v-if="activatedTabs.searchEngine"
      v-show="activeTab === 'searchEngine'"
      :id="searchEnginePanelIds.panelId"
      role="tabpanel"
      :aria-labelledby="searchEnginePanelIds.tabId"
      class="space-y-2.5"
    >
      <AdminSearchEngineStatusCard
        :status="searchStatus"
        :syncing="syncing"
        @sync="syncSearch"
      />
    </div>
  </section>
</template>

<style scoped>
/* 继承全局 admin-surface-card 样式 */
</style>
