import { defineComponent, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import { useGrowth } from '../../app/composables/user/useGrowth'
import type {
  GrowthServiceOptions,
  GrowthStatsVO,
  LevelRuleVO,
  PublicGrowthServiceOptions
} from '../../app/features/user/api/growth'

const api = vi.hoisted(() => ({
  fetchGrowthStats: vi.fn<(options: GrowthServiceOptions) => Promise<GrowthStatsVO>>(),
  fetchLevelRules: vi.fn<(options?: PublicGrowthServiceOptions) => Promise<LevelRuleVO[]>>()
}))
vi.mock('../../app/features/user/api/growth', () => api)

const session = { sessionKey: ref('A:1'), isAuthenticated: ref(true) }
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

function statsOf(level: number): GrowthStatsVO {
  return {
    currentLevel: level,
    currentExp: level * 100,
    nextLevelExp: (level + 1) * 100,
    expToNextLevel: 100,
    dailyTasks: [],
    onceTasks: [],
    recentLogs: [],
    levelRules: []
  }
}

function rulesOf(level: number): LevelRuleVO[] {
  return [{ level, minExp: (level - 1) * 100, name: `Lv${level}` }]
}

function setup() {
  let state!: ReturnType<typeof useGrowth>
  const wrapper = mount(defineComponent({
    setup() {
      state = useGrowth()
      return () => null
    }
  }))
  return { state, wrapper }
}

describe('useGrowth', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    session.isAuthenticated.value = true
    session.sessionKey.value = 'A:1'
    api.fetchGrowthStats.mockReset()
    api.fetchLevelRules.mockReset()
  })

  it('aborts superseded requests, ignores stale responses, and updates pending only for the active request', async () => {
    const firstStats = deferred<GrowthStatsVO>()
    const firstRules = deferred<LevelRuleVO[]>()
    const secondStats = deferred<GrowthStatsVO>()
    const secondRules = deferred<LevelRuleVO[]>()

    api.fetchGrowthStats
      .mockReturnValueOnce(firstStats.promise)
      .mockReturnValueOnce(secondStats.promise)
    api.fetchLevelRules
      .mockReturnValueOnce(firstRules.promise)
      .mockReturnValueOnce(secondRules.promise)

    const { state } = setup()
    const firstLoad = state.load()
    const firstStatsSignal = api.fetchGrowthStats.mock.calls[0]![0].signal
    const firstRulesSignal = api.fetchLevelRules.mock.calls[0]![0]?.signal

    expect(firstStatsSignal).toBeInstanceOf(AbortSignal)
    expect(firstRulesSignal).toBe(firstStatsSignal)
    expect(state.pending.value).toBe(true)

    const secondLoad = state.load()
    expect(firstStatsSignal?.aborted).toBe(true)
    expect(state.pending.value).toBe(true)

    // Stale first request resolves after second request started
    firstStats.resolve(statsOf(1))
    firstRules.resolve(rulesOf(1))
    await firstLoad
    await flushPromises()

    expect(state.stats.value).toBeNull()
    expect(state.levelRules.value).toBeNull()
    expect(state.pending.value).toBe(true)

    // Active second request resolves
    secondStats.resolve(statsOf(3))
    secondRules.resolve(rulesOf(3))
    await secondLoad
    await flushPromises()

    expect(state.stats.value?.currentLevel).toBe(3)
    expect(state.levelRules.value?.[0]?.level).toBe(3)
    expect(state.pending.value).toBe(false)
    expect(state.error.value).toBeNull()
  })

  it('ignores stale rejections when superseded by a newer request', async () => {
    const firstStats = deferred<GrowthStatsVO>()
    const firstRules = deferred<LevelRuleVO[]>()
    const secondStats = deferred<GrowthStatsVO>()
    const secondRules = deferred<LevelRuleVO[]>()

    api.fetchGrowthStats
      .mockReturnValueOnce(firstStats.promise)
      .mockReturnValueOnce(secondStats.promise)
    api.fetchLevelRules
      .mockReturnValueOnce(firstRules.promise)
      .mockReturnValueOnce(secondRules.promise)

    const { state } = setup()
    const firstLoad = state.load()
    const secondLoad = state.load()

    firstStats.reject(new Error('aborted stale request'))
    await expect(firstLoad).resolves.toBeUndefined()
    expect(state.error.value).toBeNull()
    expect(state.pending.value).toBe(true)

    secondStats.resolve(statsOf(5))
    secondRules.resolve(rulesOf(5))
    await secondLoad

    expect(state.stats.value?.currentLevel).toBe(5)
    expect(state.error.value).toBeNull()
    expect(state.pending.value).toBe(false)
  })

  it('resets cached state and aborts in-flight requests on session change or unmount', async () => {
    api.fetchGrowthStats.mockResolvedValueOnce(statsOf(2))
    api.fetchLevelRules.mockResolvedValueOnce(rulesOf(2))

    const { state, wrapper } = setup()
    await state.load()
    expect(state.stats.value?.currentLevel).toBe(2)

    const oldStats = deferred<GrowthStatsVO>()
    const oldRules = deferred<LevelRuleVO[]>()
    api.fetchGrowthStats.mockReturnValueOnce(oldStats.promise)
    api.fetchLevelRules.mockReturnValueOnce(oldRules.promise)

    const pendingOld = state.load()
    const oldSignal = api.fetchGrowthStats.mock.lastCall![0].signal

    session.sessionKey.value = 'B:2'
    expect(oldSignal?.aborted).toBe(true)
    expect(state.stats.value).toBeNull()
    expect(state.levelRules.value).toBeNull()
    expect(state.pending.value).toBe(false)
    expect(state.error.value).toBeNull()

    oldStats.resolve(statsOf(9))
    oldRules.resolve(rulesOf(9))
    await pendingOld
    await flushPromises()
    expect(state.stats.value).toBeNull()
    expect(state.levelRules.value).toBeNull()

    const unmountStats = deferred<GrowthStatsVO>()
    const unmountRules = deferred<LevelRuleVO[]>()
    api.fetchGrowthStats.mockReturnValueOnce(unmountStats.promise)
    api.fetchLevelRules.mockReturnValueOnce(unmountRules.promise)

    const pendingUnmount = state.load()
    const unmountSignal = api.fetchGrowthStats.mock.lastCall![0].signal
    wrapper.unmount()
    expect(unmountSignal?.aborted).toBe(true)

    unmountStats.resolve(statsOf(10))
    unmountRules.resolve(rulesOf(10))
    await pendingUnmount
    expect(state.stats.value).toBeNull()
  })

  it('sets error and clears pending when the active request fails', async () => {
    const failure = new Error('network failed')
    api.fetchGrowthStats.mockRejectedValueOnce(failure)
    api.fetchLevelRules.mockResolvedValueOnce(rulesOf(1))

    const { state } = setup()
    await expect(state.load()).rejects.toThrow('network failed')
    expect(state.error.value).toBe(failure)
    expect(state.pending.value).toBe(false)
  })
})
