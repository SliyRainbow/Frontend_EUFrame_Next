import { effectScope } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import { useAdminGrowth } from '../../app/composables/admin/useAdminGrowth'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'

const api = vi.hoisted(() => ({ fetchAdminLevels: vi.fn(), fetchAdminTasks: vi.fn(), fetchAdminSignInConfigs: vi.fn(),
  saveAdminLevel: vi.fn(), saveAdminTask: vi.fn(), saveAdminSignInConfigs: vi.fn(), deleteAdminLevel: vi.fn(), deleteAdminTask: vi.fn() }))
vi.mock('../../app/features/user/api/growthAdmin', () => api)

beforeEach(() => {
  resetNuxtImportMocks()
  Object.values(api).forEach(mock => mock.mockReset())
  api.fetchAdminLevels.mockResolvedValue([{ id: 1, level: 1, minExp: 0 }])
  api.fetchAdminTasks.mockResolvedValue([])
  api.fetchAdminSignInConfigs.mockResolvedValue([{ dayNumber: 1, rewardPoints: 10 }])
})

it('never replaces sign-in rules with an empty draft after a failed initial read', async () => {
  const scope = effectScope()
  const growth = scope.run(useAdminGrowth)!
  api.fetchAdminSignInConfigs.mockRejectedValue(new Error('unavailable'))
  await expect(growth.loadAll()).rejects.toThrow('unavailable')
  expect(growth.levels.value).toEqual([])
  expect(await growth.persistSignIn([])).toBe(false)
  expect(api.saveAdminSignInConfigs).not.toHaveBeenCalled()
  scope.stop()
})

it('stops the post-save refresh after logout', async () => {
  const scope = effectScope()
  const growth = scope.run(useAdminGrowth)!
  await growth.loadAll()
  let resolve!: () => void
  api.saveAdminLevel.mockReturnValue(new Promise<void>((res) => { resolve = res }))
  const save = growth.persistLevel({ id: 1, level: 1, minExp: 100 })
  useAuthSession().invalidateSession()
  resolve()
  expect(await save).toBe(false)
  expect(api.saveAdminLevel.mock.calls[0]![1].signal.aborted).toBe(true)
  expect(api.fetchAdminLevels).toHaveBeenCalledTimes(1)
  expect(growth.levels.value).toEqual([])
  expect(growth.loaded.value).toBe(false)
  scope.stop()
})

it('refreshes only the saved group so other rule drafts can remain intact', async () => {
  const scope = effectScope()
  const growth = scope.run(useAdminGrowth)!
  await growth.loadAll()
  api.fetchAdminLevels.mockResolvedValue([{ id: 1, level: 1, minExp: 100 }])
  expect(await growth.persistLevel({ id: 1, level: 1, minExp: 100 })).toBe(true)
  expect(growth.levels.value[0]?.minExp).toBe(100)
  expect(api.fetchAdminTasks).toHaveBeenCalledTimes(1)
  expect(api.fetchAdminSignInConfigs).toHaveBeenCalledTimes(1)
  scope.stop()
})
