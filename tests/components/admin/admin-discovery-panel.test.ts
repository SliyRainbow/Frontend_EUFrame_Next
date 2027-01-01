import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref, type Ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import AdminDiscoveryPanel from '../../../app/components/admin/operations/AdminDiscoveryPanel.vue'
import type { ContentSearchEngineStatus, ContentTagRef } from '../../../app/features/content/model/tag'

const tabSpies = vi.hoisted(() => ({
  metricsMounted: vi.fn<() => void>(),
  interestsMounted: vi.fn<() => void>(),
  searchEngineMounted: vi.fn<() => void>()
}))

const apiMocks = vi.hoisted(() => ({
  fetchInterestOptions: vi.fn<() => Promise<ContentTagRef[]>>(),
  saveInterestOptions: vi.fn<() => Promise<ContentTagRef[]>>(),
  fetchContentSearchEngineStatus: vi.fn<() => Promise<ContentSearchEngineStatus>>(),
  synchronizeContentSearchIndex: vi.fn<() => Promise<ContentSearchEngineStatus>>()
}))

const authSessionMock = vi.hoisted(() => ({
  sessionKey: null as Ref<string> | null
}))

vi.mock('../../../app/components/admin/recommendation/AdminRecommendationMetrics.vue', () => ({
  __esModule: true,
  default: defineComponent({
    name: 'AdminRecommendationMetrics',
    props: {
      showHeader: { type: Boolean, default: true }
    },
    setup() {
      tabSpies.metricsMounted()
      return () => h('div', { 'data-testid': 'async-recommendation-metrics' }, 'AdminRecommendationMetrics')
    }
  })
}))

vi.mock('../../../app/components/admin/content/AdminInterestOptionsEditor.vue', () => ({
  __esModule: true,
  default: defineComponent({
    name: 'AdminInterestOptionsEditor',
    props: {
      options: { type: Array, default: () => [] },
      saving: { type: Boolean, default: false }
    },
    setup(props) {
      tabSpies.interestsMounted()
      return () => h('div', {
        'data-testid': 'async-interest-options-editor',
        'data-count': String(props.options.length)
      }, 'AdminInterestOptionsEditor')
    }
  })
}))

vi.mock('../../../app/components/admin/content/AdminSearchEngineStatusCard.vue', () => ({
  __esModule: true,
  default: defineComponent({
    name: 'AdminSearchEngineStatusCard',
    props: {
      status: { type: Object, default: null },
      syncing: { type: Boolean, default: false }
    },
    setup(props) {
      tabSpies.searchEngineMounted()
      return () => h('div', {
        'data-testid': 'async-search-engine-status-card',
        'data-engine': (props.status as ContentSearchEngineStatus | null)?.activeEngine ?? 'none'
      }, 'AdminSearchEngineStatusCard')
    }
  })
}))

vi.mock('../../../app/features/recommendation/api/interestOptionAdmin', () => ({
  fetchInterestOptions: apiMocks.fetchInterestOptions,
  saveInterestOptions: apiMocks.saveInterestOptions
}))

vi.mock('../../../app/features/content/api/tagAdmin', () => ({
  fetchContentSearchEngineStatus: apiMocks.fetchContentSearchEngineStatus,
  synchronizeContentSearchIndex: apiMocks.synchronizeContentSearchIndex
}))

vi.mock('../../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => ({
    sessionKey: authSessionMock.sessionKey!
  })
}))

const sampleInterestOptions: ContentTagRef[] = [
  { id: '1', name: 'Pixel Art' }
]

const sampleSearchStatus: ContentSearchEngineStatus = {
  activeEngine: 'MEILISEARCH',
  meilisearchConfigured: true,
  meilisearchHealthy: true,
  indexReady: true,
  indexedDocuments: 340,
  activeSynonymGroups: 12,
  lastSyncedAt: '2026-01-01T00:00:00Z'
}

function mountPanel() {
  return mount(AdminDiscoveryPanel, {
    global: {
      stubs: {
        UIcon: { props: ['name'], template: '<span :data-icon="name" />' }
      }
    }
  })
}

describe('AdminDiscoveryPanel lazy-loaded and latch-mounted tabs', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    authSessionMock.sessionKey = ref('admin:1')

    tabSpies.metricsMounted.mockClear()
    tabSpies.interestsMounted.mockClear()
    tabSpies.searchEngineMounted.mockClear()

    apiMocks.fetchInterestOptions.mockReset()
    apiMocks.fetchInterestOptions.mockResolvedValue(sampleInterestOptions)
    apiMocks.saveInterestOptions.mockReset()
    apiMocks.saveInterestOptions.mockResolvedValue(sampleInterestOptions)

    apiMocks.fetchContentSearchEngineStatus.mockReset()
    apiMocks.fetchContentSearchEngineStatus.mockResolvedValue(sampleSearchStatus)
    apiMocks.synchronizeContentSearchIndex.mockReset()
    apiMocks.synchronizeContentSearchIndex.mockResolvedValue(sampleSearchStatus)
  })

  it('uses defineAsyncComponent for all three tab components without static imports', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'app/components/admin/operations/AdminDiscoveryPanel.vue'),
      'utf8'
    )

    for (const { name, importPath } of [
      { name: 'AdminInterestOptionsEditor.vue', importPath: '../content/AdminInterestOptionsEditor.vue' },
      { name: 'AdminSearchEngineStatusCard.vue', importPath: '../content/AdminSearchEngineStatusCard.vue' },
      { name: 'AdminRecommendationMetrics.vue', importPath: '../recommendation/AdminRecommendationMetrics.vue' }
    ]) {
      expect(source, name).not.toMatch(new RegExp(`^\\s*import\\s+[^\\n]*${name.replace('.', '\\.')}`, 'm'))
      expect(source, name).toContain(`defineAsyncComponent(() => import('${importPath}'))`)
    }
  })

  it('mounts only the default metrics tab on initial render and fires zero inactive tab fetches', async () => {
    const wrapper = mountPanel()
    await flushPromises()
    await nextTick()

    expect(wrapper.find('[data-testid="async-recommendation-metrics"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="async-interest-options-editor"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="async-search-engine-status-card"]').exists()).toBe(false)

    expect(tabSpies.metricsMounted).toHaveBeenCalledTimes(1)
    expect(tabSpies.interestsMounted).not.toHaveBeenCalled()
    expect(tabSpies.searchEngineMounted).not.toHaveBeenCalled()

    expect(apiMocks.fetchInterestOptions).not.toHaveBeenCalled()
    expect(apiMocks.fetchContentSearchEngineStatus).not.toHaveBeenCalled()

    wrapper.unmount()
  })

  it('loads and mounts deferred tabs on demand when switching tabs, and latch-mounts without re-fetching', async () => {
    const wrapper = mountPanel()
    await flushPromises()
    await nextTick()

    // Switch to interests tab
    await wrapper.get('[data-testid="admin-discovery-section-switch-interests"]').trigger('click')
    await flushPromises()
    await nextTick()

    expect(tabSpies.interestsMounted).toHaveBeenCalledTimes(1)
    expect(apiMocks.fetchInterestOptions).toHaveBeenCalledTimes(1)
    expect(apiMocks.fetchContentSearchEngineStatus).not.toHaveBeenCalled()
    expect(tabSpies.searchEngineMounted).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="async-interest-options-editor"]').attributes('data-count')).toBe('1')

    // Switch to searchEngine tab
    await wrapper.get('[data-testid="admin-discovery-section-switch-searchEngine"]').trigger('click')
    await flushPromises()
    await nextTick()

    expect(tabSpies.searchEngineMounted).toHaveBeenCalledTimes(1)
    expect(apiMocks.fetchContentSearchEngineStatus).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-testid="async-search-engine-status-card"]').attributes('data-engine')).toBe('MEILISEARCH')

    // Switch back to metrics and then interests: latch-mounted, no re-mount and no duplicate fetches
    await wrapper.get('[data-testid="admin-discovery-section-switch-metrics"]').trigger('click')
    await flushPromises()
    await nextTick()

    await wrapper.get('[data-testid="admin-discovery-section-switch-interests"]').trigger('click')
    await flushPromises()
    await nextTick()

    expect(wrapper.find('[data-testid="async-recommendation-metrics"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="async-interest-options-editor"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="async-search-engine-status-card"]').exists()).toBe(true)

    expect(tabSpies.metricsMounted).toHaveBeenCalledTimes(1)
    expect(tabSpies.interestsMounted).toHaveBeenCalledTimes(1)
    expect(tabSpies.searchEngineMounted).toHaveBeenCalledTimes(1)

    expect(apiMocks.fetchInterestOptions).toHaveBeenCalledTimes(1)
    expect(apiMocks.fetchContentSearchEngineStatus).toHaveBeenCalledTimes(1)

    wrapper.unmount()
  })

  it('mounts and fetches only the deep-linked initial tab from route query', async () => {
    setMockRoute({ path: '/admin/operations/discovery', query: { tab: 'searchEngine' } })

    const wrapper = mountPanel()
    await flushPromises()
    await nextTick()

    expect(tabSpies.searchEngineMounted).toHaveBeenCalledTimes(1)
    expect(tabSpies.metricsMounted).not.toHaveBeenCalled()
    expect(tabSpies.interestsMounted).not.toHaveBeenCalled()

    expect(apiMocks.fetchContentSearchEngineStatus).toHaveBeenCalledTimes(1)
    expect(apiMocks.fetchInterestOptions).not.toHaveBeenCalled()

    wrapper.unmount()
  })

  it('resets loaded flags on sessionKey change and reloads only the currently active tab', async () => {
    setMockRoute({ path: '/admin/operations/discovery', query: { tab: 'interests' } })

    const wrapper = mountPanel()
    await flushPromises()
    await nextTick()

    expect(apiMocks.fetchInterestOptions).toHaveBeenCalledTimes(1)
    expect(apiMocks.fetchContentSearchEngineStatus).not.toHaveBeenCalled()

    // Activate searchEngine once so both tabs are loaded
    await wrapper.get('[data-testid="admin-discovery-section-switch-searchEngine"]').trigger('click')
    await flushPromises()
    await nextTick()

    expect(apiMocks.fetchContentSearchEngineStatus).toHaveBeenCalledTimes(1)

    // Switch back to interests, then change sessionKey
    await wrapper.get('[data-testid="admin-discovery-section-switch-interests"]').trigger('click')
    await flushPromises()
    await nextTick()

    authSessionMock.sessionKey!.value = 'admin:2'
    await flushPromises()
    await nextTick()

    // Only the currently active tab (interests) reloads immediately
    expect(apiMocks.fetchInterestOptions).toHaveBeenCalledTimes(2)
    expect(apiMocks.fetchContentSearchEngineStatus).toHaveBeenCalledTimes(1)

    // Switching to searchEngine after sessionKey change re-fetches search status for the new session
    await wrapper.get('[data-testid="admin-discovery-section-switch-searchEngine"]').trigger('click')
    await flushPromises()
    await nextTick()

    expect(apiMocks.fetchContentSearchEngineStatus).toHaveBeenCalledTimes(2)

    wrapper.unmount()
  })
})
