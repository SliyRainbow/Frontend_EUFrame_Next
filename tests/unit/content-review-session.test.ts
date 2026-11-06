import { effectScope } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useReviewWorkbench } from '../../app/composables/admin/useReviewWorkbench'
import { useAdminContentList } from '../../app/composables/admin/useAdminContentList'

const api = vi.hoisted(() => ({ fetchReviewDetail: vi.fn(), reviewContent: vi.fn(), reviseContentByModerator: vi.fn(),
  deleteContentByModerator: vi.fn(), takeDownContent: vi.fn(), fetchAdminContentList: vi.fn(), fetchReviewQueue: vi.fn() }))
vi.mock('../../app/features/content/api/content-review', () => api)

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(res => { resolve = res })
  return { promise, resolve }
}

beforeEach(() => {
  resetNuxtImportMocks()
  Object.values(api).forEach(mock => mock.mockReset())
})

it.each(['session', 'target', 'close', 'dispose'] as const)('ignores an approval completing after %s changes', async (change) => {
  const scope = effectScope()
  const state = scope.run(useReviewWorkbench)!
  api.fetchReviewDetail.mockImplementation(async id => ({ id, version: 1 }))
  const delayed = deferred<void>()
  api.reviewContent.mockReturnValue(delayed.promise)
  try {
    await state.open('1')
    const pending = state.approve()
    if (change === 'session') useAuthSession().invalidateSession()
    if (change === 'target') await state.open('2')
    if (change === 'close') state.close()
    if (change === 'dispose') scope.stop()
    expect(api.reviewContent.mock.calls[0]![3].signal.aborted).toBe(true)
    delayed.resolve()
    expect(await pending).toBeNull()
    if (change === 'target') expect(state.detail.value?.id).toBe('2')
    else if (change !== 'dispose') expect(state.detail.value).toBeNull()
  } finally { scope.stop() }
})

it('does not restore a closed workbench when its detail request arrives late', async () => {
  const scope = effectScope()
  const state = scope.run(useReviewWorkbench)!
  const delayed = deferred<{ id: string }>()
  api.fetchReviewDetail.mockReturnValue(delayed.promise)
  const pending = state.open('1')
  state.close()
  delayed.resolve({ id: '1' })
  await pending
  expect(state.detail.value).toBeNull()
  expect(state.loading.value).toBe(false)
  scope.stop()
})

it('does not advance the previous account review queue after a late refresh', async () => {
  const scope = effectScope()
  const state = scope.run(useAdminContentList)!
  const delayed = deferred<{ content: { id: string }[] }>()
  api.fetchReviewQueue.mockReturnValue(delayed.promise)
  const pending = state.reloadQueueAndFindNext('1')
  useAuthSession().invalidateSession()
  delayed.resolve({ content: [{ id: '2' }] })
  expect(await pending).toBeNull()
  expect(state.queueItems.value).toEqual([])
  expect(state.pending.value).toBe(false)
  scope.stop()
})
