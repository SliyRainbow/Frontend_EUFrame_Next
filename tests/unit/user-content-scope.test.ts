import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import { useUserContent } from '../../app/composables/user/useUserContent'

const api = vi.hoisted(() => ({ favorites: vi.fn(), articles: vi.fn() }))
vi.mock('../../app/features/content/api/userContent', async () => ({
  ...await vi.importActual('../../app/features/content/api/userContent'),
  fetchUserFavorites: api.favorites,
  fetchUserArticles: api.articles
}))

function mountUserContent() {
  let state!: ReturnType<typeof useUserContent>
  mount(defineComponent({ setup() { state = useUserContent(); return () => null } }))
  return state
}

describe('useUserContent scope and filtering', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    api.favorites.mockReset()
    api.articles.mockReset()
  })

  it('keeps an old private favorites response out of a new viewer scope', async () => {
    let complete!: (value: unknown) => void
    api.favorites.mockImplementationOnce(() => new Promise(resolve => { complete = resolve }))
      .mockResolvedValueOnce({ content: [], totalPages: 0 })
    const state = mountUserContent()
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

  it('defaults worksType to ALL and omits type when loading all works', async () => {
    api.articles.mockResolvedValueOnce({ content: [{ id: '1' }], totalPages: 1 })
    const state = mountUserContent()

    expect(state.worksType.value).toBe('ALL')
    await state.loadWorks('7')

    expect(api.articles).toHaveBeenCalledWith('7', { page: 1, size: 20 }, expect.any(Object))
    expect(state.works.items.value).toEqual([{ id: '1' }])
    expect(state.works.loaded.value).toBe(true)
  })

  it('passes type to fetchUserArticles on selectWorksType, preserves it on loadMoreWorks, and omits it for ALL', async () => {
    api.articles
      .mockResolvedValueOnce({ content: [{ id: 'v1' }], totalPages: 2 })
      .mockResolvedValueOnce({ content: [{ id: 'v2' }], totalPages: 2 })
      .mockResolvedValueOnce({ content: [{ id: 'a1' }], totalPages: 1 })
    const state = mountUserContent()

    await state.selectWorksType('7', 'VIDEO')
    expect(state.worksType.value).toBe('VIDEO')
    expect(api.articles).toHaveBeenNthCalledWith(1, '7', { page: 1, size: 20, type: 'VIDEO' }, expect.any(Object))
    expect(state.works.items.value).toEqual([{ id: 'v1' }])
    expect(state.hasMoreWorks()).toBe(true)

    await state.loadMoreWorks('7')
    expect(api.articles).toHaveBeenNthCalledWith(2, '7', { page: 2, size: 20, type: 'VIDEO' }, expect.any(Object))
    expect(state.works.items.value).toEqual([{ id: 'v1' }, { id: 'v2' }])

    // Selecting the already active loaded type is a no-op
    await state.selectWorksType('7', 'VIDEO')
    expect(api.articles).toHaveBeenCalledTimes(2)

    // Switching back to ALL omits type and resets pagination to page 1
    await state.selectWorksType('7', 'ALL')
    expect(state.worksType.value).toBe('ALL')
    expect(api.articles).toHaveBeenNthCalledWith(3, '7', { page: 1, size: 20 }, expect.any(Object))
    expect(state.works.items.value).toEqual([{ id: 'a1' }])
    expect(state.works.page.value).toBe(1)
  })

  it('drops stale out-of-order works responses when switching media types rapidly', async () => {
    let resolveVideo!: (value: unknown) => void
    let resolveMusic!: (value: unknown) => void
    api.articles
      .mockImplementationOnce(() => new Promise(resolve => { resolveVideo = resolve }))
      .mockImplementationOnce(() => new Promise(resolve => { resolveMusic = resolve }))
    const state = mountUserContent()

    const videoReq = state.selectWorksType('7', 'VIDEO')
    const musicReq = state.selectWorksType('7', 'MUSIC')

    expect(state.worksType.value).toBe('MUSIC')
    expect(state.works.pending.value).toBe(true)

    resolveMusic({ content: [{ id: 'm1' }], totalPages: 1 })
    await musicReq
    expect(state.works.items.value).toEqual([{ id: 'm1' }])
    expect(state.works.loaded.value).toBe(true)
    expect(state.works.pending.value).toBe(false)

    // Stale VIDEO response finishes later and must be ignored
    resolveVideo({ content: [{ id: 'v-stale' }], totalPages: 3 })
    await videoReq
    await flushPromises()
    expect(state.worksType.value).toBe('MUSIC')
    expect(state.works.items.value).toEqual([{ id: 'm1' }])
    expect(state.works.totalPages.value).toBe(1)
    expect(state.works.pending.value).toBe(false)
  })

  it('ignores stale works rejection and resets worksType to ALL on reset()', async () => {
    let rejectVideo!: (err: unknown) => void
    api.articles
      .mockImplementationOnce(() => new Promise((_, reject) => { rejectVideo = reject }))
      .mockResolvedValueOnce({ content: [{ id: 'fresh' }], totalPages: 1 })
    const state = mountUserContent()

    const staleReq = state.selectWorksType('7', 'VIDEO')
    state.reset()
    expect(state.worksType.value).toBe('ALL')

    await state.loadWorks('8')
    expect(api.articles).toHaveBeenNthCalledWith(2, '8', { page: 1, size: 20 }, expect.any(Object))

    rejectVideo(new Error('network error'))
    await staleReq
    await flushPromises()
    expect(state.works.error.value).toBeNull()
    expect(state.works.items.value).toEqual([{ id: 'fresh' }])
    expect(state.works.loaded.value).toBe(true)
    expect(state.works.pending.value).toBe(false)
  })
})
