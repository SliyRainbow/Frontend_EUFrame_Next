import { computed, effectScope, nextTick, ref } from 'vue'
import { useArticleActions } from '../../app/composables/content/useArticleActions'
import type { ArticleActionView } from '../../app/features/content/api/articleDetail'

const openAuthDialog = vi.fn()
const feedback = { success: vi.fn(), error: vi.fn() }
vi.mock('../../app/composables/auth/useAuthDialog', () => ({ useAuthDialog: () => ({ openAuthDialog }) }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

describe('useArticleActions', () => {
  it('ignores an old article reaction and pending status read after navigation', async () => {
    const articleId = ref('7')
    const actions = ref<ArticleActionView[]>([{ key: 'like', label: 'like', icon: '', count: '2' }])
    let finish!: (value: boolean) => void
    const scope = effectScope()
    const state = scope.run(() => useArticleActions({ articleId, actions, isAuthenticated: true,
      services: { setLike: () => new Promise((resolve) => { finish = resolve }),
        fetchStatus: async () => ({ liked: false, collected: false }) } }))!
    const old = state.handleAction({ key: 'like' })
    articleId.value = '8'
    actions.value = [{ key: 'like', label: 'like', icon: '', count: '9' }]
    await nextTick()
    finish(false)
    await old
    expect(actions.value[0]?.count).toBe('9')
    expect(state.activeKeys.value).toEqual([])
    expect(feedback.success).not.toHaveBeenCalled()
    scope.stop()
  })

  it('does not let a delayed status snapshot undo a more recent reaction', async () => {
    let finish!: (value: { liked: boolean, collected: boolean }) => void
    const scope = effectScope()
    const state = scope.run(() => useArticleActions({ articleId: '7', actions: ref([]), isAuthenticated: true,
      services: { fetchStatus: () => new Promise((resolve) => { finish = resolve }), setLike: async () => true } }))!
    const loading = state.refresh()
    await state.handleAction({ key: 'like' })
    finish({ liked: false, collected: false })
    await loading
    expect(state.activeKeys.value).toEqual(['like'])
    scope.stop()
  })

  beforeEach(() => {
    openAuthDialog.mockClear()
    feedback.success.mockClear()
    feedback.error.mockClear()
  })

  it('optimistically toggles, tracks busy, and keeps the server result', async () => {
    let resolveToggle!: (value: boolean) => void
    const actions = ref<ArticleActionView[]>([{ key: 'like', label: '点赞', icon: 'like', count: '2', toggle: true }])
    const toggleLike = vi.fn(() => new Promise<boolean>((resolve) => { resolveToggle = resolve }))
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

  it('opens the collection picker on favorite and syncs deduplicated favorite count', async () => {
    const actions = ref<ArticleActionView[]>([{ key: 'favorite', label: '收藏', icon: 'bookmark', count: '4', toggle: true }])
    const { useCollectionPicker } = await import('../../app/composables/content/useCollectionPicker')
    const picker = useCollectionPicker()
    picker.closeCollectionPicker()

    const state = useArticleActions({
      articleId: '77',
      actions,
      isAuthenticated: true,
      title: 'Starlight Song',
      initialStatus: { liked: false, collected: false }
    })

    await state.handleAction({ key: 'favorite' })
    expect(picker.pickerState.value).toMatchObject({ open: true, articleId: '77', title: 'Starlight Song' })

    // Adding to first folder transitions false -> true and increments count by 1
    picker.notifyMembershipChange({ collected: true, collectionIds: ['10'] })
    expect(state.activeKeys.value).toContain('favorite')
    expect(actions.value[0]?.count).toBe('5')

    // Adding to a second folder keeps collected = true and does NOT double-increment count
    picker.notifyMembershipChange({ collected: true, collectionIds: ['10', '20'] })
    expect(actions.value[0]?.count).toBe('5')

    // Removing from all folders transitions true -> false and decrements count by 1
    picker.notifyMembershipChange({ collected: false, collectionIds: [] })
    expect(state.activeKeys.value).not.toContain('favorite')
    expect(actions.value[0]?.count).toBe('4')

    picker.closeCollectionPicker()
  })

  it('preserves an in-flight or synced refresh when initialize is called for the same identity', async () => {
    let resolveStatus!: (value: { liked: boolean, collected: boolean }) => void
    let capturedSignal: AbortSignal | undefined
    const onStatusChange = vi.fn()
    const scope = effectScope()
    const state = scope.run(() => useArticleActions({
      articleId: '7',
      actions: ref([]),
      isAuthenticated: true,
      initialStatus: () => ({ liked: false, collected: false }),
      onStatusChange,
      services: {
        fetchStatus: (_id, options) => {
          capturedSignal = options?.signal
          return new Promise((resolve) => { resolveStatus = resolve })
        },
        setLike: vi.fn(async () => true),
        setCollect: vi.fn(async () => true)
      }
    }))!

    const loading = state.refresh()
    state.initialize()
    expect(capturedSignal?.aborted).toBe(false)

    resolveStatus({ liked: true, collected: false })
    await loading
    expect(state.activeKeys.value).toEqual(['like'])

    // Subsequent initialize() for the same identity must not overwrite synced status
    onStatusChange.mockClear()
    state.initialize()
    expect(state.activeKeys.value).toEqual(['like'])
    expect(onStatusChange).toHaveBeenCalledWith({ liked: true, collected: false })
    scope.stop()
  })
})
