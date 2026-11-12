import { defineComponent, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import { useAccountPrivacy } from '../../app/composables/account/useAccountPrivacy'

const api = vi.hoisted(() => ({ read: vi.fn(), update: vi.fn(), readCollection: vi.fn(), updateCollection: vi.fn() }))
vi.mock('../../app/features/account/api/user-privacy', () => ({ fetchUserPrivacy: api.read, updateUserPrivacy: api.update }))
vi.mock('../../app/features/collection/api/default-collection', () => ({ fetchDefaultCollectionSettings: api.readCollection, updateDefaultCollectionSettings: api.updateCollection }))
const session = { sessionKey: ref('7'), isAuthenticated: ref(true) }
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))
const initial = { followingListPublic: true, followerListPublic: true, birthdayPublic: false, profileVisibility: 'FRIENDS' }

beforeEach(() => {
  resetNuxtImportMocks()
  session.sessionKey.value = '7'
  session.isAuthenticated.value = true
  api.read.mockReset().mockResolvedValue({ ...initial })
  api.update.mockReset()
  api.readCollection.mockReset().mockResolvedValue({ visibility: 'PRIVATE' })
  api.updateCollection.mockReset()
})

function setup() {
  let privacy!: ReturnType<typeof useAccountPrivacy>
  mount(defineComponent({ setup() { privacy = useAccountPrivacy(); return () => null } }))
  return privacy
}

it('preserves friends-only settings and existing collection privacy', async () => {
  const privacy = setup()
  await flushPromises()
  expect(privacy.values.value).toEqual({ collectionPublic: false, followingListPublic: true, followerListPublic: true, birthdayPublic: false })
  expect(privacy.profile.value?.profileVisibility).toBe('FRIENDS')
  expect(api.update).not.toHaveBeenCalled()
  expect(api.updateCollection).not.toHaveBeenCalled()
})

it('submits only the changed switch and restores its value on failure', async () => {
  const privacy = setup()
  await flushPromises()
  api.update.mockRejectedValueOnce(new Error('offline'))
  const saving = privacy.save('followingListPublic', false)
  expect(privacy.values.value.followingListPublic).toBe(false)
  expect(privacy.disabled('birthdayPublic')).toBe(true)
  await saving
  expect(privacy.values.value.followingListPublic).toBe(true)
  expect(privacy.error.value).toContain('已恢复原设置')
  expect(api.update).toHaveBeenCalledWith({ followingListPublic: false }, expect.objectContaining({ signal: expect.any(AbortSignal) }))
  api.updateCollection.mockResolvedValueOnce({ visibility: 'PUBLIC' })
  await privacy.save('collectionPublic', true)
  expect(api.updateCollection).toHaveBeenCalledWith('PUBLIC', expect.any(Object))
  expect(privacy.values.value.collectionPublic).toBe(true)
})

it('disables only unavailable settings after partial read failure and can retry', async () => {
  api.readCollection.mockRejectedValueOnce(new Error('offline'))
  const privacy = setup()
  await flushPromises()
  expect(privacy.disabled('collectionPublic')).toBe(true)
  expect(privacy.disabled('followingListPublic')).toBe(false)
  await privacy.save('collectionPublic', true)
  expect(api.updateCollection).not.toHaveBeenCalled()
  await privacy.load()
  expect(privacy.disabled('collectionPublic')).toBe(false)
})

it('never applies a previous account save to the current account', async () => {
  let finish!: (value: unknown) => void
  api.update.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  const privacy = setup()
  await flushPromises()
  const oldSave = privacy.save('birthdayPublic', true)
  session.sessionKey.value = '8'
  await flushPromises()
  finish({ ...initial, birthdayPublic: true })
  await oldSave
  expect(privacy.values.value.birthdayPublic).toBe(false)
  expect(privacy.saved.value).toBe(false)
})
