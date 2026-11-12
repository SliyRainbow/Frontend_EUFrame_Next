import { effectScope, ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useAdminUserDetailPage } from '../../app/composables/admin/useAdminUserDetailPage'

const api = vi.hoisted(() => ({ fetchAdminUserDetail: vi.fn(), fetchAdminUsers: vi.fn(), updateAdminUser: vi.fn(),
  updateAdminUserWallet: vi.fn(), adjustAdminUserGrowth: vi.fn() }))
const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }))
vi.mock('../../app/features/user/api/user-admin', () => api)
vi.mock('../../app/features/user/api/growth-admin', () => api)
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

beforeEach(() => {
  resetNuxtImportMocks()
  Object.values(api).forEach(mock => mock.mockReset())
  Object.values(feedback).forEach(mock => mock.mockReset())
  api.fetchAdminUserDetail.mockImplementation(async id => ({ id, username: `user-${id}`, role: 'USER', status: 1 }))
})

it.each(['profile', 'wallet', 'growth'] as const)('does not continue an old %s save after the edited account changes', async (kind) => {
  const target = ref('1')
  const scope = effectScope()
  const state = scope.run(() => useAdminUserDetailPage(target))!
  let finish!: () => void
  const writer = kind === 'profile' ? api.updateAdminUser : kind === 'wallet' ? api.updateAdminUserWallet : api.adjustAdminUserGrowth
  writer.mockReturnValue(new Promise<void>(resolve => { finish = resolve }))
  try {
    await state.reload()
    state.profileForm.password = 'private'
    Object.assign(state.walletForm, { balance: '100', reason: 'audit' })
    Object.assign(state.growthForm, { amount: '5', reason: 'audit' })
    const pending = kind === 'profile' ? state.submitProfile() : kind === 'wallet' ? state.submitWallet() : state.submitGrowth()
    target.value = '2'
    expect(state.detail.user.value).toBeNull()
    expect(state.profileForm.password).toBe('')
    await state.reload()
    finish()
    await pending
    expect(state.detail.user.value?.id).toBe('2')
    expect(state.profileForm.username).toBe('user-2')
    expect(api.fetchAdminUserDetail).toHaveBeenCalledTimes(2)
    expect(feedback.success).not.toHaveBeenCalled()
  } finally { scope.stop() }
})

it.each(['wallet', 'growth'] as const)('reuses the %s operation key when a response is lost', async (kind) => {
  const scope = effectScope()
  const state = scope.run(() => useAdminUserDetailPage(ref('1')))!
  const writer = kind === 'wallet' ? api.updateAdminUserWallet : api.adjustAdminUserGrowth
  writer.mockRejectedValueOnce(new Error('lost response')).mockResolvedValueOnce(undefined)
  try {
    await state.reload()
    Object.assign(state.walletForm, { balance: '100', reason: 'audit' })
    Object.assign(state.growthForm, { amount: '5', reason: 'audit' })
    const submit = kind === 'wallet' ? state.submitWallet : state.submitGrowth
    await submit()
    await submit()
    expect(writer.mock.calls[0]![1].idempotencyKey).toBe(writer.mock.calls[1]![1].idempotencyKey)
    expect(feedback.success).toHaveBeenCalledTimes(1)
  } finally { scope.stop() }
})

it('clears drafts and prevents a delayed user read after session revocation', async () => {
  const scope = effectScope()
  const state = scope.run(() => useAdminUserDetailPage(ref('1')))!
  let finish!: (value: unknown) => void
  api.fetchAdminUserDetail.mockReturnValue(new Promise(resolve => { finish = resolve }))
  state.walletForm.reason = 'private'
  const pending = state.reload()
  useAuthSession().invalidateSession()
  finish({ id: '1', username: 'private' })
  await pending
  expect(state.detail.user.value).toBeNull()
  expect(state.walletForm.reason).toBe('')
  scope.stop()
})
