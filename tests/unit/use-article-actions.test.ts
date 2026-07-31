import { computed, ref } from 'vue'
import { useArticleActions } from '../../app/composables/content/useArticleActions'
import type { ArticleActionView } from '../../app/features/content/api/article-detail'

const openAuthDialog = vi.fn()
const feedback = { success: vi.fn(), error: vi.fn() }
vi.mock('../../app/composables/auth/useAuthDialog', () => ({ useAuthDialog: () => ({ openAuthDialog }) }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

describe('useArticleActions', () => {
  beforeEach(() => {
    openAuthDialog.mockClear()
    feedback.success.mockClear()
    feedback.error.mockClear()
  })

  it('optimistically toggles, tracks busy, and keeps the server result', async () => {
    let resolveToggle!: (value: boolean) => void
    const actions = ref<ArticleActionView[]>([{ key: 'like', label: '点赞', icon: 'like', count: '2', toggle: true }])
    const toggleLike = vi.fn(() => new Promise<boolean>(resolve => { resolveToggle = resolve }))
    const state = useArticleActions({
      articleId: '7', actions, isAuthenticated: true,
      services: { setLike: toggleLike, fetchStatus: vi.fn(), setCollect: vi.fn() }
    })
    const pending = state.handleAction({ key: 'like' })
    expect(state.activeKeys.value).toContain('like')
    expect(state.busyKeys.value).toContain('like')
    expect(actions.value[0]?.count).toBe('3')
    resolveToggle(true)
    await pending
    expect(state.busyKeys.value).toEqual([])
    expect(toggleLike).toHaveBeenCalledWith('7', expect.not.objectContaining({ authToken: expect.anything() }), true)
  })

  it('rolls back status and count after a failed toggle', async () => {
    const actions = ref<ArticleActionView[]>([{ key: 'favorite', label: '收藏', icon: 'star', count: '4', toggle: true }])
    const error = new Error('failed')
    const state = useArticleActions({
      articleId: '7', actions, isAuthenticated: true,
      initialStatus: { liked: false, collected: true },
      services: { setCollect: vi.fn(async () => { throw error }), fetchStatus: vi.fn(), setLike: vi.fn() }
    })
    await state.handleAction({ key: 'favorite' })
    expect(state.activeKeys.value).toContain('favorite')
    expect(actions.value[0]?.count).toBe('4')
    expect(feedback.error).toHaveBeenCalledWith(error)
  })

  it('refreshes guest state, gates toggles, scrolls comments, and runs custom handlers', async () => {
    const authenticated = ref(false)
    const custom = vi.fn()
    const scrollIntoView = vi.fn()
    const query = vi.spyOn(document, 'querySelector').mockReturnValue({ scrollIntoView } as unknown as Element)
    const state = useArticleActions({
      articleId: computed(() => '7'), actions: ref([]), isAuthenticated: authenticated,
      initialStatus: { liked: true, collected: true }, customHandlers: { download: custom },
      services: { fetchStatus: vi.fn(), setCollect: vi.fn(), setLike: vi.fn() }
    })
    await state.refresh()
    expect(state.activeKeys.value).toEqual([])
    await state.handleAction({ key: 'like' })
    expect(openAuthDialog).toHaveBeenCalledWith('login')
    await state.handleAction({ key: 'comment' })
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' })
    await state.handleAction({ key: 'download' })
    expect(custom).toHaveBeenCalled()
    query.mockRestore()
  })
})
