import { mount } from '@vue/test-utils'
import CreatorDistributionChart from '../../../app/components/creator/CreatorDistributionChart.vue'
import CreatorOverviewCharts from '../../../app/components/creator/CreatorOverviewCharts.vue'
import type { CreatorDashboard } from '../../../app/features/content/api/content-creator-dashboard'

const global = { stubs: { MaterialChart: { props: ['items', 'label'], template: '<div data-testid="chart" :aria-label="label" />' } } }

const dashboard: CreatorDashboard = {
  statusCounts: { DRAFT: 3, IN_REVIEW: 1, REJECTED: 1, PUBLISHED: 15, ARCHIVED: 2 },
  publishedByType: { VIDEO: 5, MUSIC: 4, LITERATURE: 3, GALLERY: 2, GAME: 1 },
  totals: { totalViews: 100, totalLikes: 10, totalComments: 5, totalFavorites: 2, totalWorks: 22 },
  pendingItems: [], recentItems: [], topItems: [], generatedAt: '2026-11-08T00:00:00Z'
}

describe('creator composition charts', () => {
  it('includes all five types and all publication states without losing zero categories', () => {
    const wrapper = mount(CreatorOverviewCharts, { props: { dashboard }, global })
    const types = wrapper.get('[data-testid="creator-type-chart"]')
    expect(types.findAll('li')).toHaveLength(5)
    expect(types.text()).toContain('文学')
    expect(types.text()).toContain('游戏')
    expect(wrapper.get('[data-testid="creator-status-chart"]').findAll('li')).toHaveLength(5)
  })
  it('has a valid empty chart and exposes exact values to keyboard users', async () => {
    const wrapper = mount(CreatorDistributionChart, { props: {
      title: 'Types', totalLabel: 'Total', items: [{ key: 'video', label: 'Video', value: 0, color: 'primary' }]
    }, global })
    expect(wrapper.get('[data-testid="chart"]').attributes('aria-label')).toBe('Types')
    expect(wrapper.html()).not.toContain('NaN')
    await wrapper.setProps({ items: [{ key: 'video', label: 'Video', value: 3, color: 'primary' }, { key: 'music', label: 'Music', value: 1, color: 'tertiary' }] })
    await wrapper.findAll('button')[1]!.trigger('focus')
    expect(wrapper.findAll('button')[1]!.attributes('aria-pressed')).toBe('true')
    expect(wrapper.findAll('li')[1]!.text()).toContain('25%')
    expect(wrapper.findAll('li')[1]!.text()).toContain('Music1')
  })
})
