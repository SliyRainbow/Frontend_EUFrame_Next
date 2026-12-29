import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import { createEmptyMusicDetail, type MusicDetailDTO } from '../../app/features/content/model/musicDetail'
const state = { detail: ref<MusicDetailDTO | null>(null), loaded: ref(true), commentsPending: ref(false), recommendationsPending: ref(false), error: ref<unknown>(null), load: vi.fn(async () => {}), loadDeferred: vi.fn(async () => {}) }
const auth = { authToken: ref<string | null>(null), sessionKey: ref('guest:1'), isAuthenticated: ref(false), currentUser: ref<{ id: string } | null>(null) }
const openAuthDialog = vi.fn()
const feedback = { success: vi.fn(), error: vi.fn() }
const interactions = { fetchStatus: vi.fn(async () => ({ liked: false, collected: false })), toggleLike: vi.fn(async () => true), toggleCollect: vi.fn(async () => true), postComment: vi.fn() }
const setAuthorFollowing = vi.fn(async () => ({ followed: true }))
const pageFetch = vi.fn(async () => ({ data: {
  id: '1', authorId: '2', type: 'MUSIC', status: 'PUBLISHED', visibility: 'PUBLIC',
  title: 'SSR', summary: '', bodyHtml: '', rating: 'GENERAL', publishedAt: null,
  updatedAt: '2026-07-19T00:00:00Z', version: 1, tags: [], cover: null, author: null,
  stats: { views: 0, likes: 0, comments: 0, favorites: 0 },
  content: { kind: 'MUSIC', albumTitle: null, albumArtist: null, releaseDate: null, tracks: [] }
} }))
const profileFetch = vi.fn(async () => ({
  id: 2,
  nickname: 'Creator Profile',
  avatar: 'https://cdn.example/avatar.jpg',
  banner: 'https://cdn.example/banner.jpg',
  bio: 'Public signature',
  ipLocation: null,
  role: 'USER',
  createdAt: '2026-01-01T00:00:00Z',
  level: 4,
  experience: 100,
  followed: false,
  contentCount: 12,
  followingCount: 3,
  followerCount: 8
}))
const siteSettings = { settings: ref({ content: { allowComments: true } }), refresh: vi.fn(async () => {}) }
const useMusicDetailMock = vi.fn(() => ({ ...state, detail: state.detail }))
vi.mock('../../app/composables/content/useMusicDetail', () => ({ useMusicDetail: useMusicDetailMock }))
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => auth }))
vi.mock('../../app/composables/auth/useAuthDialog', () => ({ useAuthDialog: () => ({ openAuthDialog }) }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))
vi.mock('../../app/composables/system/useSiteSettings', () => ({ useSiteSettings: () => siteSettings }))
vi.mock('../../app/features/user/api/profile', () => ({ fetchUserProfile: profileFetch }))
vi.mock('../../app/features/user/api/follow', () => ({ setFollowing: setAuthorFollowing }))
vi.mock('../../app/features/content/api/articleActions', () => ({
  deleteArticleComment: vi.fn(async () => {}),
  fetchArticleCommentReplies: vi.fn(),
  fetchArticleCommentThread: vi.fn(),
  fetchArticleActionStatus: interactions.fetchStatus,
  setArticleLike: interactions.toggleLike,
  setArticleCollected: interactions.toggleCollect,
  postArticleComment: interactions.postComment,
  fetchArticleComments: vi.fn(async () => ({ items: [], nextCursor: null, hasMore: false })),
  setCommentLike: vi.fn(async () => true)
}))
const source = { id: 'a', title: 'Track', sourceUrl: 'https://cdn/a.mp3', duration: '03:00', fileName: 'a.mp3', mimeType: 'audio/mpeg', downloadUrl: 'https://cdn/a.mp3' }
function detail(): MusicDetailDTO { const value = createEmptyMusicDetail('1'); return { ...value, title: 'Release', artist: 'Artist', album: 'Album', audioSources: [source, { ...source, id: 'b', title: 'Track B' }], actions: [{ key: 'download', label: '下载', icon: 'i-lucide-download' }], author: { ...value.author, id: 'author', nickname: 'Creator' }, recommendations: [{ id: '2', type: 'MUSIC', title: 'Next', coverUrl: '', author: 'Artist', duration: '', views: '12' }] } }
const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' }, NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }, RichTextContent: { template: '<div />' }, CommentPanel: { props: ['allowCreation', 'submitting', 'loading'], emits: ['comment-submit'], template: '<div data-testid="comment-panel" :data-allow-creation="String(allowCreation)" :data-submitting="String(submitting)" :data-loading="String(loading)"><button data-testid="comment-submit-stub" @click="$emit(\'comment-submit\', { content: \'New comment\' })" /></div>' }, ArticleActionRail: { props: ['activeKeys'], emits: ['action'], template: '<div data-testid="article-action-rail" :data-active-keys="activeKeys?.join(\',\')"><button data-testid="like-action" @click="$emit(\'action\', { key: \'like\' })" /><button data-testid="favorite-action" @click="$emit(\'action\', { key: \'favorite\' })" /></div>' }, AuthorCompactBar: { props: ['loading', 'followBusy', 'isSelf'], emits: ['follow-toggle', 'direct-message', 'view-author'], template: '<div data-testid="author-compact-bar" :data-loading="String(loading)"><button data-testid="author-compact-follow-stub" @click="$emit(\'follow-toggle\')" /><button data-testid="author-compact-message-stub" @click="$emit(\'direct-message\')" /><button data-testid="author-compact-view-stub" @click="$emit(\'view-author\')" /></div>' }, AuthorProfileCard: { props: ['author', 'loading', 'followBusy', 'isSelf'], emits: ['follow-toggle', 'direct-message', 'view-author', 'view-user-center'], template: '<div data-testid="author-profile-card" :data-loading="String(loading)"><button data-testid="author-profile-follow-stub" @click="$emit(\'follow-toggle\')" /><button data-testid="author-profile-message-stub" @click="$emit(\'direct-message\')" /><button data-testid="author-profile-view-stub" @click="$emit(\'view-author\')" /></div>' }, ContentRecommendationList: { props: ['layout', 'loading'], template: '<div data-testid="content-recommendation-list" :data-loading="String(loading)"><div v-if="layout === \'horizontal\'" data-testid="horizontal-shelf" /></div>' } } }
describe('MusicDetailPage', () => {
  beforeEach(() => { resetNuxtImportMocks(); (globalThis as { $fetch?: unknown }).$fetch = pageFetch; pageFetch.mockClear(); profileFetch.mockClear(); setAuthorFollowing.mockClear(); setMockRoute({ params: { id: '1' } }); state.detail.value = detail(); state.loaded.value = true; state.commentsPending.value = false; state.recommendationsPending.value = false; state.error.value = null; state.load.mockClear(); state.loadDeferred.mockClear(); useMusicDetailMock.mockClear(); auth.authToken.value = null; auth.isAuthenticated.value = false; auth.currentUser.value = null; openAuthDialog.mockClear(); feedback.success.mockClear(); feedback.error.mockClear(); interactions.fetchStatus.mockClear(); interactions.toggleLike.mockClear(); interactions.toggleCollect.mockClear(); interactions.postComment.mockReset(); siteSettings.settings.value = { content: { allowComments: true } }; siteSettings.refresh.mockClear() })
  it('uses the canonical recommendation fetcher instead of overriding it with an empty result', async () => {
    const { default: MusicDetailPage } = await import('../../app/pages/music/[id].vue')
    mount(MusicDetailPage, { global }); await flushPromises()
    expect(useMusicDetailMock).toHaveBeenCalled()
    const lastCall = useMusicDetailMock.mock.calls.at(-1) as unknown as [unknown, Record<string, unknown>] | undefined
    expect(lastCall?.[1]).not.toHaveProperty('recommendationsFetcher')
  })
  it('renders one player with a responsive author surface and a single desktop recommendation surface', async () => {
    const { default: MusicDetailPage } = await import('../../app/pages/music/[id].vue')
    const wrapper = mount(MusicDetailPage, { global }); await flushPromises()
    expect(wrapper.findAll('[data-testid="music-player"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="author-compact-bar"]').classes()).toContain('lg:hidden')
    expect(wrapper.findAll('[data-testid="music-track-queue"]')).toHaveLength(0)
    expect(wrapper.find('[data-testid="music-queue-toggle"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="author-profile-card"]').element.closest('aside')?.className).toContain('hidden')
    expect(wrapper.get('[data-testid="author-profile-card"]').element.closest('aside')?.className).toContain('lg:block')
    expect(wrapper.findAll('[data-testid="content-recommendation-list"]')).toHaveLength(1)
    expect(profileFetch).toHaveBeenCalledWith('author', expect.any(Object))
    expect(state.detail.value?.author).toMatchObject({
      nickname: 'Creator Profile',
      coverUrl: 'https://cdn.example/banner.jpg',
      bio: 'Public signature',
      level: 4,
      stats: [
        { key: 'contents', value: '12' },
        { key: 'following', value: '3' },
        { key: 'followers', value: '8' }
      ]
    })
    // 移动端 lg:hidden 推荐位已下线，只保留桌面侧边栏一处（由 ContentDetailLayout 的 sidebar-class 控制可见性）。
    const recommendationLists = wrapper.findAll('[data-testid="content-recommendation-list"]')
    expect(recommendationLists).toHaveLength(1)
    expect(recommendationLists[0]?.classes()).not.toContain('lg:hidden')
    const player = wrapper.get('[data-testid="music-player"]')
    const description = player.element.nextElementSibling?.nextElementSibling
    // 这部作品没有歌词：歌词区统一展示「纯音乐，请欣赏」保持版式平衡
    expect(player.get('[data-testid="music-lyrics-empty"]').text()).toContain('纯音乐，请欣赏')
    expect(description?.tagName).toBe('SECTION')
  })
  it('connects the desktop author card to login gates and author navigation', async () => {
    const router = useRouter()
    const { default: MusicDetailPage } = await import('../../app/pages/music/[id].vue')
    const wrapper = mount(MusicDetailPage, { global }); await flushPromises()

    await wrapper.get('[data-testid="author-profile-follow-stub"]').trigger('click')
    await wrapper.get('[data-testid="author-profile-message-stub"]').trigger('click')
    expect(openAuthDialog).toHaveBeenCalledTimes(2)
    expect(openAuthDialog).toHaveBeenNthCalledWith(1, 'login')
    expect(openAuthDialog).toHaveBeenNthCalledWith(2, 'login')
    expect(setAuthorFollowing).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="author-profile-view-stub"]').trigger('click')
    expect(router.push).toHaveBeenCalledWith('/user/author')
  })
  it('follows an author from the desktop music card and updates its shared state', async () => {
    auth.isAuthenticated.value = true
    auth.authToken.value = 'jwt'
    auth.currentUser.value = { id: 'viewer' }
    const { default: MusicDetailPage } = await import('../../app/pages/music/[id].vue')
    const wrapper = mount(MusicDetailPage, { global }); await flushPromises()

    await wrapper.get('[data-testid="author-profile-follow-stub"]').trigger('click')
    await flushPromises()

    // 按卡片上显示的「未关注」说要关注，而不是让服务端翻转
    expect(setAuthorFollowing).toHaveBeenCalledWith('author', true, { apiBase: 'http://localhost:8080' })
    expect(state.detail.value?.author.followed).toBe(true)
    expect(feedback.success).toHaveBeenCalled()
  })
  it('unfollows an author already followed instead of following again', async () => {
    auth.isAuthenticated.value = true
    auth.authToken.value = 'jwt'
    auth.currentUser.value = { id: 'viewer' }
    profileFetch.mockResolvedValueOnce({ ...(await profileFetch()), followed: true })
    profileFetch.mockClear()
    setAuthorFollowing.mockResolvedValueOnce({ followed: false })
    const { default: MusicDetailPage } = await import('../../app/pages/music/[id].vue')
    const wrapper = mount(MusicDetailPage, { global }); await flushPromises()

    await wrapper.get('[data-testid="author-profile-follow-stub"]').trigger('click')
    await flushPromises()

    expect(setAuthorFollowing).toHaveBeenCalledWith('author', false, { apiBase: 'http://localhost:8080' })
    expect(state.detail.value?.author.followed).toBe(false)
  })
  it('keeps desktop recommendations when the author card is absent', async () => {
    state.detail.value = { ...detail(), author: createEmptyMusicDetail('1').author }
    const { default: MusicDetailPage } = await import('../../app/pages/music/[id].vue')
    const wrapper = mount(MusicDetailPage, { global }); await flushPromises()
    expect(wrapper.find('[data-testid="author-profile-card"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="content-recommendation-list"]')).toHaveLength(1)
  })
  it('matches the flat video detail header structure and conditional metadata', async () => {
    const value = detail()
    value.publishedAt = '2026-07-14'
    value.views = '12'
    value.actions = [{ key: 'like', label: '点赞', icon: 'like', count: '3', countable: true, toggle: true }]
    state.detail.value = value
    const { default: MusicDetailPage } = await import('../../app/pages/music/[id].vue')
    const wrapper = mount(MusicDetailPage, { global }); await flushPromises()
    const title = wrapper.get('[data-testid="music-detail-title"]')
    expect(wrapper.get('[data-testid="music-detail-title-row"]').classes()).toEqual(expect.arrayContaining(['text-[1.75rem]', 'font-extrabold', 'leading-tight', 'dark:text-slate-100']))
    expect(title.classes()).toContain('truncate')
    expect(wrapper.find('[data-testid="music-detail-credits"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('MUSIC')
    expect(wrapper.find('[name="i-lucide-eye"]').exists()).toBe(true)
    expect(wrapper.find('[name="i-lucide-thumbs-up"]').exists()).toBe(true)
  })
  it('omits the top music player stage when no playable audio tracks exist and falls through to description', async () => {
    state.detail.value = { ...createEmptyMusicDetail('1'), title: 'No playable audio' }
    const { default: MusicDetailPage } = await import('../../app/pages/music/[id].vue')
    const wrapper = mount(MusicDetailPage, { global }); await flushPromises()
    expect(wrapper.find('[data-testid="music-player"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="music-player-empty"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="music-detail-description"]').exists()).toBe(true)
    expect(wrapper.find('video').exists()).toBe(false)
    expect(wrapper.find('[data-testid="music-video-player"]').exists()).toBe(false)
    expect(wrapper.html()).not.toContain('amber')
  })
  it('uses the same flat title skeleton shape as video detail', async () => {
    state.detail.value = createEmptyMusicDetail('1')
    state.loaded.value = false
    const { default: MusicDetailPage } = await import('../../app/pages/music/[id].vue')
    const wrapper = mount(MusicDetailPage, { global }); await flushPromises()
    const skeleton = wrapper.get('[data-testid="music-detail-title-skeleton"]')
    expect(skeleton.classes()).toContain('space-y-3')
    expect(skeleton.classes()).not.toContain('rounded-2xl')
    expect(skeleton.findAll('.animate-pulse')).toHaveLength(4)
    expect(wrapper.find('[data-testid="music-player-skeleton"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="author-compact-bar"]').attributes('data-loading')).toBe('true')
    expect(wrapper.get('[data-testid="comment-panel"]').attributes('data-loading')).toBe('true')
  })

  it('keeps the base detail visible while comments and recommendations load independently', async () => {
    state.commentsPending.value = true
    state.recommendationsPending.value = true
    state.detail.value = { ...detail(), comments: [], recommendations: [] }
    const { default: MusicDetailPage } = await import('../../app/pages/music/[id].vue')
    const wrapper = mount(MusicDetailPage, { global }); await flushPromises()
    expect(wrapper.find('[data-testid="music-detail-title"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="music-player"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="comment-panel"]').attributes('data-loading')).toBe('true')
    expect(wrapper.findAll('[data-testid="content-recommendation-list"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="content-recommendation-list"]').attributes('data-loading')).toBe('true')
  })
  it('opens login for guest interactions and uses the content id for authenticated optimistic updates', async () => {
    const value = detail()
    value.actions = [{ key: 'like', label: '点赞', icon: 'like', count: '3', countable: true }, { key: 'favorite', label: '收藏', icon: 'star', count: '2', countable: true }]
    state.detail.value = value
    const { default: MusicDetailPage } = await import('../../app/pages/music/[id].vue')
    const wrapper = mount(MusicDetailPage, { global }); await flushPromises()
    await wrapper.get('[data-testid="like-action"]').trigger('click')
    expect(openAuthDialog).toHaveBeenCalledWith('login')
    expect(interactions.toggleLike).not.toHaveBeenCalled()

    auth.isAuthenticated.value = true
    auth.authToken.value = 'jwt'
    interactions.fetchStatus.mockResolvedValueOnce({ liked: false, collected: false })
    await flushPromises()
    await wrapper.get('[data-testid="like-action"]').trigger('click')
    expect(interactions.toggleLike).toHaveBeenCalledWith('1', expect.objectContaining({ apiBase: 'http://localhost:8080', signal: expect.any(AbortSignal) }), true)
    expect(wrapper.get('[data-testid="article-action-rail"]').attributes('data-active-keys')).toContain('like')
    expect(state.detail.value?.actions[0]?.count).toBe('4')
    expect(feedback.success).toHaveBeenCalled()
  })
  it('gates music comment creation and appends a successful generic content comment', async () => {
    const value = detail()
    value.comments = []
    value.actions = [{ key: 'comment', label: '评论', icon: 'comment', count: '0', countable: true }]
    state.detail.value = value
    interactions.postComment.mockResolvedValueOnce({ id: 'c-1', userId: 'me', author: 'Me', avatarUrl: '', content: 'New comment', postedAt: 'now', likes: 0, isLiked: false, children: [] })
    const { default: MusicDetailPage } = await import('../../app/pages/music/[id].vue')
    const wrapper = mount(MusicDetailPage, { global }); await flushPromises()

    await wrapper.get('[data-testid="comment-submit-stub"]').trigger('click')
    expect(openAuthDialog).toHaveBeenCalledWith('login')
    expect(interactions.postComment).not.toHaveBeenCalled()

    auth.isAuthenticated.value = true
    auth.authToken.value = 'jwt'
    await wrapper.get('[data-testid="comment-submit-stub"]').trigger('click')
    await flushPromises()
    expect(interactions.postComment).toHaveBeenCalledWith(
      '1',
      // 编辑框是纯文本，提交时统一转成后端存的富文本（与论坛回复同一转换）
      expect.objectContaining({ content: '<p>New comment</p>' }),
      expect.objectContaining({ apiBase: 'http://localhost:8080', signal: expect.any(AbortSignal) })
    )
    expect(state.detail.value?.comments[0]?.id).toBe('c-1')
    expect(state.detail.value?.actions[0]?.count).toBe('1')
    expect(feedback.success).toHaveBeenCalled()
  })

  it('passes the public comment policy to the music comment panel', async () => {
    siteSettings.settings.value = { content: { allowComments: false } }
    const { default: MusicDetailPage } = await import('../../app/pages/music/[id].vue')
    const wrapper = mount(MusicDetailPage, { global }); await flushPromises()
    expect(wrapper.get('[data-testid="comment-panel"]').attributes('data-allow-creation')).toBe('false')
  })

  it('opens the collection folder picker on favorite and syncs active state and deduplicated count', async () => {
    const value = detail()
    value.actions = [{ key: 'favorite', label: '收藏', icon: 'star', count: '2', countable: true }]
    state.detail.value = value
    auth.isAuthenticated.value = true
    auth.authToken.value = 'jwt'
    const { useCollectionPicker } = await import('../../app/composables/content/useCollectionPicker')
    const picker = useCollectionPicker()
    picker.closeCollectionPicker()

    const { default: MusicDetailPage } = await import('../../app/pages/music/[id].vue')
    const wrapper = mount(MusicDetailPage, { global }); await flushPromises()
    await wrapper.get('[data-testid="favorite-action"]').trigger('click')
    await flushPromises()
    expect(picker.pickerState.value).toMatchObject({ open: true, articleId: '1' })

    picker.notifyMembershipChange({ collected: true, collectionIds: ['10'] })
    await flushPromises()
    expect(wrapper.get('[data-testid="article-action-rail"]').attributes('data-active-keys') ?? '').toContain('favorite')
    expect(state.detail.value?.actions[0]?.count).toBe('3')

    picker.notifyMembershipChange({ collected: false, collectionIds: [] })
    await flushPromises()
    expect(wrapper.get('[data-testid="article-action-rail"]').attributes('data-active-keys') ?? '').not.toContain('favorite')
    expect(state.detail.value?.actions[0]?.count).toBe('2')
    picker.closeCollectionPicker()
  })
  it('shows no lyrics for a track that has none instead of the first track lyrics', async () => {
    const lyrics = { format: 'plain' as const, content: '第一首的歌词' }
    state.detail.value = { ...detail(), lyrics, lyricsByTrackId: { a: lyrics } }
    const { default: MusicDetailPage } = await import('../../app/pages/music/[id].vue')
    const wrapper = mount(MusicDetailPage, { global }); await flushPromises()
    expect(wrapper.get('[data-testid="music-lyrics-panel"]').text()).toContain('第一首的歌词')

    const queueToggle = wrapper.get('[data-testid="music-queue-toggle"]')
    ;(queueToggle.element as HTMLElement & { selected: boolean }).selected = true
    await queueToggle.trigger('change')
    await wrapper.get('[data-testid="music-track-queue"]').findAll('md-list-item')[1]!.trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="music-lyrics-panel"]').text()).not.toContain('第一首的歌词')
    expect(wrapper.get('[data-testid="music-lyrics-empty"]').text()).toContain('纯音乐，请欣赏')
  })
})
