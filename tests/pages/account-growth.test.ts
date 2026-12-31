import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks, useI18n } from '#imports'
import GrowthPage from '../../app/pages/account/growth.vue'
import { EXP_LOG_PAGE_SIZE } from '../../app/composables/user/useExperienceLogs'
import type {
  ExperienceLogsRequest,
  GrowthExpLogVO,
  GrowthServiceOptions,
  GrowthStatsVO,
  LevelRuleVO,
  PublicGrowthServiceOptions
} from '../../app/features/user/api/growth'
import type { SpringPage } from '../../app/services/http'
import { formatBusinessDateTime } from '../../app/utils/dateTime'

const growthApi = vi.hoisted(() => ({
  fetchGrowthStats: vi.fn<(options: GrowthServiceOptions) => Promise<GrowthStatsVO>>(),
  fetchLevelRules: vi.fn<(options?: PublicGrowthServiceOptions) => Promise<LevelRuleVO[]>>(),
  fetchExperienceLogs: vi.fn<(request: ExperienceLogsRequest, options?: GrowthServiceOptions) => Promise<SpringPage<GrowthExpLogVO>>>()
}))
vi.mock('../../app/features/user/api/growth', () => growthApi)

const authState = { isAuthenticated: ref(true), sessionKey: ref('session-1') }
vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => authState
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' }
  }
}

function makeStats(overrides: Partial<GrowthStatsVO> = {}): GrowthStatsVO {
  return {
    currentLevel: 2,
    currentExp: 150,
    nextLevelExp: 300,
    expToNextLevel: 150,
    dailyTasks: [],
    onceTasks: [],
    recentLogs: [],
    levelRules: [],
    ...overrides
  }
}

function makeRules(): LevelRuleVO[] {
  return [
    { level: 1, minExp: 0, name: '新手' },
    { level: 2, minExp: 100, name: '进阶' }
  ]
}

function makeLogsPage(logs: GrowthExpLogVO[]): SpringPage<GrowthExpLogVO> {
  return {
    content: logs,
    totalElements: logs.length,
    totalPages: logs.length ? 1 : 0,
    number: 0,
    size: EXP_LOG_PAGE_SIZE,
    first: true,
    last: true,
    empty: logs.length === 0
  }
}

describe('AccountGrowthPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    authState.isAuthenticated.value = true
    authState.sessionKey.value = 'session-1'
    growthApi.fetchGrowthStats.mockReset()
    growthApi.fetchLevelRules.mockReset()
    growthApi.fetchExperienceLogs.mockReset()
    growthApi.fetchExperienceLogs.mockResolvedValue(makeLogsPage([]))
  })

  it('shows LoadErrorState instead of EmptyState in the tasks tab on failure and retries without unhandled rejections', async () => {
    const unhandled: unknown[] = []
    const onUnhandled = (reason: unknown) => { unhandled.push(reason) }
    process.on('unhandledRejection', onUnhandled)

    try {
      growthApi.fetchGrowthStats
        .mockRejectedValueOnce(new Error('initial failure'))
        .mockRejectedValueOnce(new Error('retry failure'))
        .mockResolvedValueOnce(makeStats({
          dailyTasks: [{
            taskCode: 'SIGN_IN',
            name: '每日签到',
            description: null,
            rewardExp: 10,
            rewardPoints: 5,
            doneCount: 1,
            totalCount: 1,
            isFinished: true
          }]
        }))
      growthApi.fetchLevelRules.mockResolvedValue(makeRules())

      const wrapper = mount(GrowthPage, { global })
      await flushPromises()

      const tasksError = wrapper.get('[data-testid="growth-tasks-error"]')
      expect(tasksError.text()).toContain('成长任务加载失败，请重试')
      expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(false)
      expect(unhandled).toEqual([])

      // Retry fails again without unhandled rejection
      await tasksError.get('md-text-button').trigger('click')
      await flushPromises()
      expect(growthApi.fetchGrowthStats).toHaveBeenCalledTimes(2)
      expect(wrapper.find('[data-testid="growth-tasks-error"]').exists()).toBe(true)
      expect(unhandled).toEqual([])

      // Second retry succeeds and renders tasks
      await wrapper.get('[data-testid="growth-tasks-error"] md-text-button').trigger('click')
      await flushPromises()
      expect(growthApi.fetchGrowthStats).toHaveBeenCalledTimes(3)
      expect(wrapper.find('[data-testid="growth-tasks-error"]').exists()).toBe(false)
      expect(wrapper.text()).toContain('每日签到')
      expect(unhandled).toEqual([])

      wrapper.unmount()
    } finally {
      process.off('unhandledRejection', onUnhandled)
    }
  })

  it('renders EmptyState in the tasks tab when growth data loads with zero tasks', async () => {
    growthApi.fetchGrowthStats.mockResolvedValueOnce(makeStats({ dailyTasks: [], onceTasks: [] }))
    growthApi.fetchLevelRules.mockResolvedValueOnce(makeRules())

    const wrapper = mount(GrowthPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="growth-tasks-error"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="empty-state"]').text()).toContain('暂无任务')
    wrapper.unmount()
  })

  it('formats experience log timestamps for the active locale', async () => {
    const rawIso = '2026-12-08T01:05:00Z'
    growthApi.fetchGrowthStats.mockResolvedValueOnce(makeStats())
    growthApi.fetchLevelRules.mockResolvedValueOnce(makeRules())
    growthApi.fetchExperienceLogs.mockResolvedValue(makeLogsPage([
      { description: '每日登录奖励', changeExp: 10, createTime: rawIso }
    ]))

    const { setLocale } = useI18n()
    setLocale('zh-CN')

    const wrapper = mount(GrowthPage, { global })
    await flushPromises()

    // Switch to Experience Logs tab
    const tabButtons = wrapper.findAll('header button')
    await tabButtons[1]!.trigger('click')
    await flushPromises()

    const logsList = wrapper.get('[data-testid="growth-logs-list"]')
    expect(logsList.text()).toContain(formatBusinessDateTime(rawIso, 'zh-CN'))
    expect(logsList.text()).not.toContain(rawIso)

    // Switch locale to en-US and verify formatted output updates
    setLocale('en-US')
    await flushPromises()
    expect(logsList.text()).toContain(formatBusinessDateTime(rawIso, 'en-US'))

    wrapper.unmount()
  })
})
