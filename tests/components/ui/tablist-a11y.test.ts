import { mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import AdminIconPicker from '../../../app/components/admin/AdminIconPicker.vue'
import AdminListToolbar from '../../../app/components/admin/AdminListToolbar.vue'
import AdminSectionSwitch from '../../../app/components/admin/AdminSectionSwitch.vue'
import ReviewInspectorTabs from '../../../app/components/admin/review/ReviewInspectorTabs.vue'
import ReviewVideoEpisodes from '../../../app/components/admin/review/preview/ReviewVideoEpisodes.vue'
import InspectorGameDeliverables from '../../../app/components/admin/review/inspector/InspectorGameDeliverables.vue'
import GameDetailHero from '../../../app/components/content/detail/GameDetailHero.vue'

vi.mock('../../../app/composables/admin/useAdminMediaDownload', () => ({
  useAdminMediaDownload: () => ({
    isDownloading: () => false,
    downloadMediaAsset: vi.fn()
  })
}))

const globalStubs = {
  stubs: {
    UIcon: { props: ['name'], template: '<span />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    MediaPlayingWave: { template: '<span />' },
    ShowcaseVideoPlayer: { template: '<div />' },
    ImageLightbox: { template: '<div />' },
    GameInfoFacts: { template: '<div />' },
    LoadErrorState: { template: '<div />' }
  }
}

describe('Tablist & chip-set accessibility across components', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('AdminIconPicker uses a labeled md-chip-set instead of role="tablist"', async () => {
    const wrapper = mount(AdminIconPicker, {
      props: { modelValue: '', label: 'Category icon' },
      global: globalStubs
    })

    await wrapper.get('[data-testid="admin-icon-picker-trigger"]').trigger('click')
    await nextTick()

    expect(wrapper.find('[role="tablist"]').exists()).toBe(false)
    const chipSet = wrapper.get('md-chip-set.admin-icon-picker__categories')
    expect(chipSet.attributes('aria-label')).toBeTruthy()
    expect(chipSet.findAll('md-filter-chip').length).toBeGreaterThan(1)
  })

  it('AdminSectionSwitch provides default localized aria-label, roving tabindex, arrow keys, and focus restoration', async () => {
    const model = ref('works')
    const wrapper = mount({
      components: { AdminSectionSwitch },
      setup() {
        return {
          model,
          options: [
            { key: 'works', label: 'Works' },
            { key: 'forum', label: 'Forum' },
            { key: 'commerce', label: 'Commerce' }
          ]
        }
      },
      template: `<AdminSectionSwitch v-model="model" :options="options" id-prefix="sec" />`
    }, { global: globalStubs, attachTo: document.body })

    const tablist = wrapper.get('[role="tablist"]')
    expect(tablist.attributes('aria-label')).toBeTruthy()
    const initialTabs = wrapper.findAll('[role="tab"]')
    expect(initialTabs[0]!.attributes('tabindex')).toBe('0')
    expect(initialTabs[1]!.attributes('tabindex')).toBe('-1')
    expect(initialTabs[0]!.attributes('aria-controls')).toBe('sec-panel-works')
    expect(initialTabs[1]!.attributes('aria-controls')).toBeUndefined()

    await tablist.trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    expect(model.value).toBe('forum')
    const nextTabs = wrapper.findAll('[role="tab"]')
    expect(nextTabs[1]!.attributes('aria-selected')).toBe('true')
    expect(nextTabs[1]!.attributes('tabindex')).toBe('0')
    expect(nextTabs[1]!.attributes('aria-controls')).toBe('sec-panel-forum')
    expect(document.activeElement).toBe(nextTabs[1]!.element)

    wrapper.unmount()
  })

  it('AdminListToolbar reuses useTablist with default aria-label and optional panelId linkage', async () => {
    const activeKey = ref('all')
    const wrapper = mount({
      components: { AdminListToolbar },
      setup() {
        return {
          activeKey,
          tabs: [
            { key: 'all', label: 'All' },
            { key: 'pending', label: 'Pending' }
          ]
        }
      },
      template: `<AdminListToolbar :tabs="tabs" :active-key="activeKey" panel-id="queue-panel" @update:active-key="activeKey = $event" />`
    }, { global: globalStubs })

    const tablist = wrapper.get('[role="tablist"]')
    expect(tablist.attributes('aria-label')).toBeTruthy()
    expect(wrapper.findAll('[role="tab"]')[0]!.attributes('aria-controls')).toBe('queue-panel')
    expect(wrapper.findAll('[role="tab"]')[1]!.attributes('aria-controls')).toBeUndefined()

    await tablist.trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    expect(activeKey.value).toBe('pending')
    expect(wrapper.findAll('[role="tab"]')[1]!.attributes('aria-controls')).toBe('queue-panel')
  })

  it('ReviewInspectorTabs wires deterministic id, aria-controls, and keyboard navigation', async () => {
    const active = ref<'overview' | 'media' | 'history'>('overview')
    const wrapper = mount({
      components: { ReviewInspectorTabs },
      setup() {
        return {
          active,
          items: [
            { key: 'overview', label: 'Overview', testId: 'tab-overview' },
            { key: 'media', label: 'Media', testId: 'tab-media' },
            { key: 'history', label: 'History', testId: 'tab-history' }
          ]
        }
      },
      template: `<ReviewInspectorTabs v-model="active" label="Inspector tabs" id-prefix="insp" :items="items" />`
    }, { global: globalStubs })

    const tabs = wrapper.findAll('[role="tab"]')
    expect(tabs[0]!.attributes('id')).toBe('insp-tab-overview')
    expect(tabs[0]!.attributes('aria-controls')).toBe('insp-panel-overview')
    expect(tabs[0]!.attributes('tabindex')).toBe('0')
    expect(tabs[1]!.attributes('tabindex')).toBe('-1')

    await wrapper.get('[role="tablist"]').trigger('keydown', { key: 'End' })
    await nextTick()
    expect(active.value).toBe('history')
    expect(wrapper.findAll('[role="tab"]')[2]!.attributes('aria-selected')).toBe('true')
  })

  it('GameDetailHero binds arrow keys directly on the filmstrip tablist and links stage tabpanel', async () => {
    const wrapper = mount(GameDetailHero, {
      props: {
        title: 'Demo Game',
        media: [
          { id: '1', assetId: '1', kind: 'image', url: 'https://example.com/1.jpg', mimeType: 'image/jpeg', label: 'Shot 1', width: null, height: null, durationMs: null, isCover: true },
          { id: '2', assetId: '2', kind: 'image', url: 'https://example.com/2.jpg', mimeType: 'image/jpeg', label: 'Shot 2', width: null, height: null, durationMs: null, isCover: false }
        ]
      },
      global: globalStubs
    })

    const filmstrip = wrapper.get('[data-testid="game-showcase-filmstrip"]')
    const stage = wrapper.get('[data-testid="game-detail-cover-frame"]')
    const thumb0 = wrapper.get('[data-testid="game-showcase-thumb-0"]')
    const thumb1 = wrapper.get('[data-testid="game-showcase-thumb-1"]')

    expect(filmstrip.attributes('aria-label')).toBeTruthy()
    expect(thumb0.attributes('tabindex')).toBe('0')
    expect(thumb1.attributes('tabindex')).toBe('-1')
    expect(stage.attributes('role')).toBe('tabpanel')
    expect(stage.attributes('id')).toBe(thumb0.attributes('aria-controls'))
    expect(stage.attributes('aria-labelledby')).toBe(thumb0.attributes('id'))

    await thumb0.trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    expect(thumb1.attributes('aria-selected')).toBe('true')
    expect(thumb1.attributes('tabindex')).toBe('0')
    expect(stage.attributes('aria-labelledby')).toBe(thumb1.attributes('id'))
  })

  it('ReviewVideoEpisodes supports horizontal and expanded grid ArrowDown/ArrowUp navigation', async () => {
    const active = ref(0)
    const episodes = Array.from({ length: 5 }, (_, idx) => ({
      id: `ep-${idx + 1}`,
      title: `Episode ${idx + 1}`,
      sourceUrl: `https://example.com/ep-${idx + 1}.mp4`,
      duration: '10:00',
      subtitles: []
    }))

    const wrapper = mount({
      components: { ReviewVideoEpisodes },
      setup() {
        return { active, episodes }
      },
      template: `<ReviewVideoEpisodes v-model="active" :episodes="episodes" id-prefix="vid" />`
    }, { global: globalStubs })

    const tablist = wrapper.get('[role="tablist"]')
    expect(wrapper.findAll('[role="tab"]')[0]!.attributes('aria-controls')).toBe('vid-panel-0')

    await tablist.trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    expect(active.value).toBe(1)

    await wrapper.get('[data-testid="review-episodes-expand"]').trigger('click')
    await nextTick()

    await tablist.trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    expect(active.value).toBe(2)

    await tablist.trigger('keydown', { key: 'Home' })
    await nextTick()
    expect(active.value).toBe(0)
  })

  it('InspectorGameDeliverables supports keyboard navigation and links active release tabpanel', async () => {
    const wrapper = mount(InspectorGameDeliverables, {
      props: {
        articleId: '42',
        content: {
          kind: 'GAME',
          developer: 'Studio',
          engine: 'Godot',
          releaseDate: '2026-01-01',
          releases: [
            { id: 'r1', position: 0, versionName: 'v1.0', releaseDate: '2026-01-01', notes: 'Initial', packages: [], links: [] },
            { id: 'r2', position: 1, versionName: 'v2.0', releaseDate: '2026-02-01', notes: 'Update', packages: [], links: [] }
          ]
        }
      },
      global: globalStubs
    })

    const tablist = wrapper.get('[data-testid="review-game-version-tabs"]')
    const tab0 = wrapper.get('[data-testid="review-game-release-tab-0"]')
    const tab1 = wrapper.get('[data-testid="review-game-release-tab-1"]')
    const panel = wrapper.get('[role="tabpanel"]')

    expect(tab0.attributes('tabindex')).toBe('0')
    expect(tab1.attributes('tabindex')).toBe('-1')
    expect(panel.attributes('id')).toBe(tab0.attributes('aria-controls'))
    expect(panel.attributes('aria-labelledby')).toBe(tab0.attributes('id'))

    await tablist.trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    const updatedTab1 = wrapper.get('[data-testid="review-game-release-tab-1"]')
    const updatedPanel = wrapper.get('[role="tabpanel"]')
    expect(updatedTab1.attributes('aria-selected')).toBe('true')
    expect(updatedPanel.attributes('id')).toBe(updatedTab1.attributes('aria-controls'))
    expect(updatedPanel.attributes('aria-labelledby')).toBe(updatedTab1.attributes('id'))
  })
})
