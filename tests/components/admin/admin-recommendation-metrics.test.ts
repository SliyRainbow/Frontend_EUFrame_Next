/**
 * 后台「推荐效果」页。
 *
 * 钉住：默认看近 14 天，换时段就重取；总曝光、总点击、总点击率由各理由合计而来，没有曝光时显示「—」；
 * 按理由一张表、每日明细一张表（最近的一天在上）；取数失败由页面自己提示，不再让全局钩子弹第二次。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import AdminRecommendationMetrics from '../../../app/components/admin/recommendation/AdminRecommendationMetrics.vue'
import { fetchRecommendationMetrics } from '../../../app/features/recommendation/api/recommendation-metrics-admin'
import { ApiError } from '../../../app/services/http'
import type { HomeFeedMetrics } from '../../../app/features/recommendation/model/recommendation'

vi.mock('../../../app/features/recommendation/api/recommendation-metrics-admin', () => ({
  fetchRecommendationMetrics: vi.fn()
}))
const feedback = vi.hoisted(() => ({ error: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const fetchMetrics = vi.mocked(fetchRecommendationMetrics)

const ToolbarStub = defineComponent({
  name: 'AdminListToolbar',
  props: ['tabs', 'activeKey', 'countLabel'],
  emits: ['update:activeKey', 'refresh'],
  setup(props, { emit, slots }) {
    return () => h('div', { 'data-testid': 'toolbar', 'data-active': props.activeKey, 'data-count': props.countLabel }, [
      ...(props.tabs as Array<{ key: string, label: string }>).map(tab => h('button', {
        'data-tab': tab.key,
        onClick: () => emit('update:activeKey', tab.key)
      }, tab.label)),
      ...(slots.extra?.() ?? [])
    ])
  }
})

const TableStub = defineComponent({
  name: 'DataTable',
  props: ['columns', 'rows', 'rowKey', 'emptyText'],
  setup(props, { slots }) {
    return () => h('table', (props.rows as Array<Record<string, unknown>>).map(row => h('tr',
      (props.columns as Array<{ key: string }>).map(column => h('td', { 'data-column': column.key },
        slots[`cell-${column.key}`]?.({ row }) ?? String(row[column.key]))))))
  }
})

const global = {
  stubs: {
    PageHeader: { props: ['title'], template: '<h1>{{ title }}</h1>' },
    AdminListToolbar: ToolbarStub,
    DataTable: TableStub,
    StatCard: { props: ['label', 'value'], template: '<div class="stat">{{ value }}</div>' },
    UIcon: true
  }
}

const METRICS: HomeFeedMetrics = {
  from: '2026-09-13',
  to: '2026-09-26',
  totals: [
    { reason: 'SIMILAR', impressions: 300, clicks: 30, clickRate: 0.1 },
    { reason: 'FRESH', impressions: 100, clicks: 0, clickRate: 0 },
    { reason: 'FOLLOWING', impressions: 0, clicks: 0, clickRate: null }
  ],
  days: [
    { date: '2026-09-25', reason: 'SIMILAR', impressions: 100, clicks: 10, clickRate: 0.1 },
    { date: '2026-09-26', reason: 'FRESH', impressions: 100, clicks: 0, clickRate: 0 },
    { date: '2026-09-26', reason: 'SIMILAR', impressions: 200, clicks: 20, clickRate: 0.1 }
  ]
}

describe('AdminRecommendationMetrics', () => {
  beforeEach(() => {
    fetchMetrics.mockReset().mockResolvedValue(METRICS)
    feedback.error.mockReset()
  })

  it('reads the last 14 days and sums them up', async () => {
    const wrapper = mount(AdminRecommendationMetrics, { global })
    await flushPromises()

    expect(fetchMetrics).toHaveBeenCalledWith(14, expect.anything())
    expect(wrapper.get('[data-testid="toolbar"]').attributes('data-count')).toBe('2026-09-13 ~ 2026-09-26')
    expect(wrapper.findAll('.stat').map(stat => stat.text())).toEqual(['400', '30', '7.5%'])

    const byReason = wrapper.get('[data-testid="admin-recommendation-metrics-by-reason"]')
    expect(byReason.findAll('[data-column="reason"]').map(cell => cell.text())).toEqual(['看过的人也在看', '新发布', '关注的创作者'])
    expect(byReason.findAll('[data-column="clickRate"]').map(cell => cell.text())).toEqual(['10.0%', '0.0%', '—'])

    // 最近的一天在上，同一天里按理由的固定顺序
    const daily = wrapper.get('[data-testid="admin-recommendation-metrics-daily"]')
    expect(daily.findAll('[data-column="date"]').map(cell => cell.text())).toEqual(['2026-09-26', '2026-09-26', '2026-09-25'])
    expect(daily.findAll('[data-column="reason"]').map(cell => cell.text())).toEqual(['看过的人也在看', '新发布', '看过的人也在看'])
  })

  it('reloads for another period', async () => {
    const wrapper = mount(AdminRecommendationMetrics, { global })
    await flushPromises()

    await wrapper.get('[data-tab="30"]').trigger('click')
    await flushPromises()

    expect(fetchMetrics).toHaveBeenLastCalledWith(30, expect.anything())
    expect(wrapper.get('[data-testid="toolbar"]').attributes('data-active')).toBe('30')
  })

  it('requests metrics for the selected section', async () => {
    const wrapper = mount(AdminRecommendationMetrics, { global })
    await flushPromises()
    const select = wrapper.get('[data-testid="admin-recommendation-scope"]')
    Object.assign(select.element, { value: 'GAME' })
    await select.trigger('change')
    await flushPromises()
    expect(fetchMetrics).toHaveBeenLastCalledWith(14, expect.objectContaining({ scope: 'GAME' }))
  })

  it('says so itself when the report cannot be loaded', async () => {
    const failure = new ApiError(500, 'down', null, 'api.admin.fetchRecommendationMetrics')
    fetchMetrics.mockRejectedValueOnce(failure)

    mount(AdminRecommendationMetrics, { global })
    await flushPromises()

    expect(failure.silent).toBe(true)
    expect(feedback.error).toHaveBeenCalledWith(failure)
  })
})
