import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import { useUserContent } from '../../app/composables/user/useUserContent'
import { AUTHOR_WORKS_MAX_KEYWORD_LENGTH } from '../../app/features/content/api/userContent'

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
    api.favorites.mockImplementationOnce(() => new Promise((resolve) => { complete = resolve }))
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
      .mockImplementationOnce(() => new Promise((resolve) => { resolveVideo = resolve }))
      .mockImplementationOnce(() => new Promise((resolve) => { resolveMusic = resolve }))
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

  it('sends sort and keyword on selectWorksSort/searchWorks, preserves them on loadMoreWorks, and resets on reset()', async () => {
    api.articles
      .mockResolvedValueOnce({ content: [{ id: 'w1' }], totalPages: 2 })
      .mockResolvedValueOnce({ content: [{ id: 'w2' }], totalPages: 2 })
      .mockResolvedValueOnce({ content: [{ id: 'w3' }], totalPages: 2 })
      .mockResolvedValueOnce({ content: [{ id: 'w4' }], totalPages: 1 })
    const state = mountUserContent()

    expect(state.worksSort.value).toBe('LATEST')
    expect(state.worksKeyword.value).toBe('')

    await state.selectWorksSort('7', 'VIEWS')
    expect(state.worksSort.value).toBe('VIEWS')
    expect(api.articles).toHaveBeenNthCalledWith(1, '7', { page: 1, size: 20, sort: 'VIEWS' }, expect.any(Object))

    await state.searchWorks('7', '  星空  ')
    expect(state.worksKeyword.value).toBe('星空')
    expect(api.articles).toHaveBeenNthCalledWith(2, '7', { page: 1, size: 20, sort: 'VIEWS', keyword: '星空' }, expect.any(Object))

    await state.loadMoreWorks('7')
    expect(api.articles).toHaveBeenNthCalledWith(3, '7', { page: 2, size: 20, sort: 'VIEWS', keyword: '星空' }, expect.any(Object))
    expect(state.works.items.value).toEqual([{ id: 'w2' }, { id: 'w3' }])

    // Same keyword (after trimming) is a no-op
    await state.searchWorks('7', '星空')
    expect(api.articles).toHaveBeenCalledTimes(3)

    // Reset filters reloads page 1 with defaults
    await state.resetWorksFilters('7')
    expect(state.worksType.value).toBe('ALL')
    expect(state.worksSort.value).toBe('LATEST')
    expect(state.worksKeyword.value).toBe('')
    expect(api.articles).toHaveBeenNthCalledWith(4, '7', { page: 1, size: 20 }, expect.any(Object))

    // Profile reset clears sort and keyword
    state.worksSort.value = 'LIKES'
    state.worksKeyword.value = 'demo'
    state.reset()
    expect(state.worksSort.value).toBe('LATEST')
    expect(state.worksKeyword.value).toBe('')
  })

  it('drops stale responses when sort or keyword changes rapidly', async () => {
    let resolveViews!: (value: unknown) => void
    let resolveSearch!: (value: unknown) => void
    api.articles
      .mockImplementationOnce(() => new Promise((resolve) => { resolveViews = resolve }))
      .mockImplementationOnce(() => new Promise((resolve) => { resolveSearch = resolve }))
    const state = mountUserContent()

    const viewsReq = state.selectWorksSort('7', 'VIEWS')
    const searchReq = state.searchWorks('7', 'piano')

    resolveSearch({ content: [{ id: 'piano-1' }], totalPages: 1 })
    await searchReq
    expect(state.works.items.value).toEqual([{ id: 'piano-1' }])
    expect(state.works.pending.value).toBe(false)

    resolveViews({ content: [{ id: 'stale-views' }], totalPages: 4 })
    await viewsReq
    await flushPromises()
    expect(state.works.items.value).toEqual([{ id: 'piano-1' }])
    expect(state.works.totalPages.value).toBe(1)
  })

  it('normalizes sort and clamps keyword to 100 chars in fetchUserArticles', async () => {
    const actual = await vi.importActual<typeof import('../../app/features/content/api/userContent')>(
      '../../app/features/content/api/userContent'
    )
    const fetcher = vi.fn().mockResolvedValue({
      data: {
        content: [],
        totalElements: 0,
        totalPages: 0,
        number: 0,
        size: 20
      }
    })

    await actual.fetchUserArticles('7', { page: 1, size: 20, sort: 'LATEST', keyword: '   ' }, { fetcher })
    expect(fetcher).toHaveBeenNthCalledWith(
      1,
      '/api/v1/content/authors/7/articles',
      expect.objectContaining({ query: { page: 1, size: 20, type: undefined } })
    )

    const longKeyword = `  ${'a'.repeat(AUTHOR_WORKS_MAX_KEYWORD_LENGTH + 25)}  `
    await actual.fetchUserArticles('7', { page: 2, size: 10, type: 'MUSIC', sort: 'LIKES', keyword: longKeyword }, { fetcher })
    expect(fetcher).toHaveBeenNthCalledWith(
      2,
      '/api/v1/content/authors/7/articles',
      expect.objectContaining({
        query: {
          page: 2,
          size: 10,
          type: 'MUSIC',
          sort: 'LIKES',
          keyword: 'a'.repeat(AUTHOR_WORKS_MAX_KEYWORD_LENGTH)
        }
      })
    )
  })
})
