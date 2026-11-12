import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import { useUserContent } from '../../app/composables/user/useUserContent'

const api = vi.hoisted(() => ({ favorites: vi.fn() }))
vi.mock('../../app/features/content/api/user-content', async () => ({
  ...await vi.importActual('../../app/features/content/api/user-content'), fetchUserFavorites: api.favorites
}))

it('keeps an old private favorites response out of a new viewer scope', async () => {
  resetNuxtImportMocks()
  let complete!: (value: unknown) => void
  api.favorites.mockImplementationOnce(() => new Promise(resolve => { complete = resolve }))
    .mockResolvedValueOnce({ content: [], totalPages: 0 })
  let state!: ReturnType<typeof useUserContent>
  mount(defineComponent({ setup() { state = useUserContent(); return () => null } }))
  const old = state.loadFavorites('7')
  state.reset()
  await state.loadFavorites('7')
  complete({ content: [{ id: 'private' }], totalPages: 1 })
  await old
  await flushPromises()
  expect(state.favorites.items.value).toEqual([])
  expect(state.favorites.loaded.value).toBe(true)
  expect(state.favorites.pending.value).toBe(false)
})
