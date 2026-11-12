import { effectScope } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import { useAdminDashboard } from '../../app/composables/admin/useAdminDashboard'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'

const api = vi.hoisted(() => ({ stats: vi.fn(), users: vi.fn(), queue: vi.fn() }))
vi.mock('../../app/features/admin/api/dashboard', () => ({ fetchAdminDashboardStats: api.stats }))
vi.mock('../../app/features/user/api/user-admin', () => ({ fetchAdminUsers: api.users }))
vi.mock('../../app/features/content/api/content-review', () => ({ fetchReviewQueue: api.queue }))

beforeEach(() => {
  resetNuxtImportMocks()
  Object.values(api).forEach(mock => mock.mockReset())
  api.users.mockResolvedValue({ content: [{ id: 'private-user' }] })
  api.queue.mockResolvedValue({ content: [] })
})

it.each(['session', 'dispose'] as const)('does not publish a dashboard snapshot after %s changes', async change => {
  let resolve!: (value: { totalUsers: number }) => void
  api.stats.mockReturnValue(new Promise(res => { resolve = res }))
  const scope = effectScope()
  const state = scope.run(useAdminDashboard)!
  const pending = state.load()
  if (change === 'session') useAuthSession().invalidateSession()
  else scope.stop()
  expect(api.stats.mock.calls[0]![0].signal.aborted).toBe(true)
  resolve({ totalUsers: 42 })
  await pending
  expect(state.stats.value).toBeNull()
  expect(state.recentUsers.value).toEqual([])
  scope.stop()
})

it('clears a loaded private snapshot on logout and a new consumer starts empty', async () => {
  api.stats.mockResolvedValue({ totalUsers: 42 })
  const scope = effectScope()
  const state = scope.run(useAdminDashboard)!
  await state.load()
  expect(state.recentUsers.value).toHaveLength(1)
  const second = scope.run(useAdminDashboard)!
  expect(second.stats.value).toBeNull()
  useAuthSession().invalidateSession()
  expect(state.stats.value).toBeNull()
  expect(state.recentUsers.value).toEqual([])
  expect(state.lastUpdated.value).toBeNull()
  scope.stop()
})
