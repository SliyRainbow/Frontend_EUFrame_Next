import { effectScope, ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { resetNuxtAppMock } from '#imports'
import { ApiError } from '../../app/services/http'
import { useAdminForumHighlights } from '../../app/composables/admin/useAdminForumHighlights'
import type { ForumHighlightSlot } from '../../app/features/forum/model/highlight'

const api = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn(), search: vi.fn() }))
vi.mock('../../app/features/forum/api/highlights', () => ({ fetchForumHighlightSlots: api.load, saveForumHighlightSlots: api.save }))
vi.mock('../../app/features/forum/api/admin', () => ({ fetchAdminForumTopics: api.search }))
const session = { sessionKey: ref('A'), isBackoffice: ref(true) }
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))
const slots = (): ForumHighlightSlot[] => Array.from({ length: 5 }, (_, index) => ({
  position: index + 1, topicId: index < 2 ? String(index + 1) : null, title: 'Topic', coverImage: '', available: true,
  recommendation: '', enabled: index < 2, startsAt: null, endsAt: null, version: index
}))
let scope: ReturnType<typeof effectScope>
beforeEach(() => { resetNuxtAppMock(); scope = effectScope(); session.sessionKey.value = 'A'; session.isBackoffice.value = true; vi.resetAllMocks(); api.load.mockResolvedValue(slots()) })
afterEach(() => scope.stop())
const setup = () => scope.run(() => useAdminForumHighlights())!

it('moves content while retaining each position version and preserves edits on conflicts', async () => {
  const form = setup()
  await form.load()
  form.movePick(0, 1)
  expect(form.items.value.map(item => item.topicId)).toEqual(['2', '1'])
  expect(form.slots.value.slice(0, 2).map(slot => [slot.topicId, slot.position, slot.version])).toEqual([['2', 1, 0], ['1', 2, 1]])
  api.save.mockRejectedValue(new ApiError(409, 'conflict'))
  await form.save()
  expect(form.conflict.value).toBe(true)
  expect(form.dirty.value).toBe(true)
  await form.save()
  expect(api.save).toHaveBeenCalledTimes(1)
  await form.load()
  expect(form.conflict.value).toBe(false)
  expect(form.dirty.value).toBe(false)
})

it('ignores an old save after account changes and prevents duplicate saves', async () => {
  const form = setup()
  await form.load()
  let complete!: (slots: ForumHighlightSlot[]) => void
  api.save.mockReturnValue(new Promise<ForumHighlightSlot[]>((resolve) => { complete = resolve }))
  const saving = form.save()
  await form.save()
  expect(api.save).toHaveBeenCalledTimes(1)
  session.isBackoffice.value = false
  session.sessionKey.value = 'B'
  complete(slots())
  await expect(saving).resolves.toBe(false)
  await flushPromises()
  expect(form.slots.value).toEqual([])
  expect(form.items.value).toEqual([])
  expect(form.loaded.value).toBe(false)
})
