import { effectScope, ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { resetNuxtAppMock } from '#imports'
import { useForumSubjectSearch } from '../../app/composables/forum/useForumSubjectSearch'
import type { ForumSubject } from '../../app/features/forum/model/forum-subject'

const api = vi.hoisted(() => ({ fetch: vi.fn() }))
vi.mock('../../app/features/forum/api/forum-subjects', () => ({ fetchForumSubjects: api.fetch }))
const sessionKey = ref('A')
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => ({ sessionKey }) }))
let scope: ReturnType<typeof effectScope>
beforeEach(() => { resetNuxtAppMock(); vi.useFakeTimers(); scope = effectScope(); sessionKey.value = 'A'; api.fetch.mockReset().mockResolvedValue([]) })
afterEach(() => { scope.stop(); vi.useRealTimers() })

it('debounces input and ignores late results after changing the search, account or dialog', async () => {
  const query = ref('old')
  const open = ref(true)
  const search = scope.run(() => useForumSubjectSearch(query, open))!
  let complete!: (rows: ForumSubject[]) => void
  api.fetch.mockReturnValueOnce(new Promise<ForumSubject[]>(resolve => { complete = resolve }))
  await vi.advanceTimersByTimeAsync(250)
  const signal = api.fetch.mock.lastCall![1].signal as AbortSignal
  query.value = 'new'
  expect(signal.aborted).toBe(true)
  complete([{ id: '1', name: 'old', postCount: 1 }])
  await flushPromises()
  expect(search.items.value).toEqual([])
  sessionKey.value = 'B'
  open.value = false
  await vi.advanceTimersByTimeAsync(300)
  expect(api.fetch).toHaveBeenCalledTimes(1)
  expect(search.pending.value).toBe(false)
})

it('loads popular choices on opening and cancels the timer on unmount', async () => {
  const query = ref('')
  const open = ref(false)
  scope.run(() => useForumSubjectSearch(query, open))
  await vi.advanceTimersByTimeAsync(500)
  expect(api.fetch).not.toHaveBeenCalled()
  open.value = true
  await vi.advanceTimersByTimeAsync(1)
  expect(api.fetch).toHaveBeenCalledTimes(1)
  query.value = 'unfinished'
  scope.stop()
  await vi.advanceTimersByTimeAsync(500)
  expect(api.fetch).toHaveBeenCalledTimes(1)
})
