/**
 * 首页「关注」频道面板。
 *
 * 卡片和状态层各有测试，这里只钉面板自己的职责：
 * - 未登录给登录入口；没被激活（用户没点开这个 tab）时一个请求都不发；
 * - 版式按面板自身宽度：单栏 / 两栏（右栏）/ 三栏（左栏「我」+「我的关注」、右栏推荐关注），
 *   放不下的栏不挂载，推荐关注也只在用得上的地方取；
 * - 「我的关注」兼作者筛选：选中后顶部说明正在看谁，能进主页、能回到全部；
 * - 空态各给各的下一步，只有「一个人都没关注」时推荐关注进正文、侧栏不出现；
 * - 卡片发出的意图接到正确的动作：互动、分享复制链接、取关（幂等 DELETE）后移除该作者的动态。
 */
import { mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref, type Ref } from 'vue'
import HomeFollowingPanel from '../../../app/components/content/home/HomeFollowingPanel.vue'
import { useAuthDialog } from '../../../app/composables/auth/useAuthDialog'
import type {
  FollowingAuthor,
  FollowingEntry,
  FollowingFilter,
  SuggestedCreator
} from '../../../app/features/discovery/model/followingTimeline'


const authenticated = ref(true)
vi.mock('../../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => ({ isAuthenticated: authenticated })
}))

/** 面板宽度（px）；jsdom 里根字号取不到，按 16px = 1rem 算 */
const panelWidth = ref(0)
vi.mock('../../../app/composables/ui/useElementWidth', () => ({
  useElementWidth: () => panelWidth
}))
const ONE_COLUMN = 700
const TWO_COLUMNS = 1100
const THREE_COLUMNS = 1440

const feedback = { success: vi.fn() }
vi.mock('../../../app/composables/ui/useFeedback', () => ({
  useFeedback: () => feedback
}))

const setFollowing = vi.fn()
vi.mock('../../../app/features/user/api/follow', () => ({
  setFollowing: (...args: unknown[]) => setFollowing(...args)
}))

interface TimelineStub {
  filter: Ref<FollowingFilter>
  author: Ref<FollowingAuthor | null>
  items: Ref<FollowingEntry[]>
  hasMore: Ref<boolean>
  followingAnyone: Ref<boolean>
  loaded: Ref<boolean>
  pending: Ref<boolean>
  loadingMore: Ref<boolean>
  error: Ref<unknown>
  reacting: Ref<string[]>
  suggestedCreators: Ref<SuggestedCreator[]>
  suggestedCreatorsLoaded: Ref<boolean>
  suggestedCreatorsPending: Ref<boolean>
  ensureLoaded: ReturnType<typeof vi.fn>
  refresh: ReturnType<typeof vi.fn>
  loadMore: ReturnType<typeof vi.fn>
  setFilter: ReturnType<typeof vi.fn>
  setAuthor: ReturnType<typeof vi.fn>
  toggleReaction: ReturnType<typeof vi.fn>
  removeAuthor: ReturnType<typeof vi.fn>
  ensureSuggestedCreators: ReturnType<typeof vi.fn>
  dismissCreator: ReturnType<typeof vi.fn>
  reset: ReturnType<typeof vi.fn>
}

let timeline: TimelineStub
vi.mock('../../../app/composables/feed/useFollowingTimeline', () => ({
  useFollowingTimeline: () => timeline
}))

function stub(): TimelineStub {
  const items = ref<FollowingEntry[]>([])
  const author = ref<FollowingAuthor | null>(null)
  return {
    filter: ref<FollowingFilter>('ALL'),
    author,
    items,
    hasMore: ref(false),
    followingAnyone: ref(true),
    loaded: ref(false),
    pending: ref(false),
    loadingMore: ref(false),
    error: ref<unknown>(null),
    reacting: ref<string[]>([]),
    suggestedCreators: ref<SuggestedCreator[]>([]),
    suggestedCreatorsLoaded: ref(false),
    suggestedCreatorsPending: ref(false),
    ensureLoaded: vi.fn(async () => undefined),
    refresh: vi.fn(async () => undefined),
    loadMore: vi.fn(async () => undefined),
    setFilter: vi.fn(async () => undefined),
    setAuthor: vi.fn(async (next: FollowingAuthor | null) => { author.value = next }),
    toggleReaction: vi.fn(async () => undefined),
    removeAuthor: vi.fn(async (authorId: string) => {
      items.value = items.value.filter(entry =>
        (entry.kind === 'CONTENT' ? entry.content.authorId : entry.topic.author.id) !== authorId)
    }),
    ensureSuggestedCreators: vi.fn(async () => undefined),
    dismissCreator: vi.fn(),
    reset: vi.fn()
  }
}

function contentEntry(id: string, authorId = '7'): FollowingEntry {
  return {
    kind: 'CONTENT',
    publishedAt: '2026-09-20T08:00:00Z',
    content: {
      id, authorId, title: `作品 ${id}`, coverUrl: null, summary: null, type: 'VIDEO',
      viewCount: 0, likeCount: 0, commentCount: 0, favoriteCount: 0,
      createdAt: '2026-09-20T08:00:00Z', authorNickname: '小明', authorAvatar: null, tags: []
    },
    liked: false
  }
}

function topicEntry(id: string, authorId = '8'): FollowingEntry {
  return {
    kind: 'FORUM_TOPIC',
    publishedAt: '2026-09-20T07:00:00Z',
    topic: {
      id, boardSlug: 'water', boardName: '灌水区', type: 'DISCUSSION', solved: false,
      title: `帖子 ${id}`, excerpt: '', images: [], previewWithheld: false, coverImage: '', viewAccess: 'PUBLIC',
      author: { id: authorId, displayName: '小红', avatarUrl: '' }, labels: [],
      viewCount: 0, replyCount: 0, favoriteCount: 0, publishedAt: '2026-09-20T07:00:00Z'
    },
    favorited: false
  }
}

const XIAOHONG: FollowingAuthor = { id: '8', name: '小红', avatar: null }

/** 卡片自己的渲染有它的测试；这里只要它把条目收下、把意图发出来。 */
const DynamicCardStub = defineComponent({
  name: 'DynamicCard',
  props: ['entry', 'reacting'],
  emits: ['react', 'share', 'unfollow'],
  template: '<article data-testid="dynamic-card" :data-reacting="String(reacting)" />'
})

/** 名单自己取数、自己渲染（有它的测试）；这里只看面板把选中项与 revision 交给它、接住它的选择。 */
const AuthorListStub = defineComponent({
  name: 'FollowingAuthorList',
  props: ['selectedId', 'revision'],
  emits: ['select'],
  template: '<div data-testid="author-list-stub" :data-selected="selectedId ?? \'\'" :data-revision="revision" />'
})

const global = {
  stubs: {
    DynamicCard: DynamicCardStub,
    FollowingAuthorList: AuthorListStub,
    ViewerProfileCard: { name: 'ViewerProfileCard', template: '<div data-testid="viewer-card-stub" />' },
    InfiniteScrollSentinel: true,
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

function panel(active = true) {
  return mount(HomeFollowingPanel, { props: { active }, global })
}

async function settle() {
  await nextTick()
  await nextTick()
}

describe('HomeFollowingPanel', () => {
  beforeEach(() => {
    authenticated.value = true
    panelWidth.value = ONE_COLUMN
    feedback.success.mockReset()
    setFollowing.mockReset()
    timeline = stub()
  })

  it('offers a way in instead of an empty list when nobody is signed in', async () => {
    authenticated.value = false
    panelWidth.value = THREE_COLUMNS
    const wrapper = panel()
    await nextTick()

    await wrapper.get('[data-testid="following-signin-link"]').trigger('click')
    expect(useAuthDialog().authDialog.value.open).toBe(true)
    expect(useAuthDialog().authDialog.value.mode).toBe('login')
    expect(timeline.ensureLoaded).not.toHaveBeenCalled()
    expect(timeline.ensureSuggestedCreators).not.toHaveBeenCalled()
  })

  it('stays quiet until the tab is actually opened', async () => {
    panelWidth.value = THREE_COLUMNS
    const wrapper = panel(false)
    await nextTick()
    expect(timeline.ensureLoaded).not.toHaveBeenCalled()
    expect(timeline.ensureSuggestedCreators).not.toHaveBeenCalled()

    await wrapper.setProps({ active: true })
    expect(timeline.ensureLoaded).toHaveBeenCalledTimes(1)
    expect(timeline.ensureSuggestedCreators).toHaveBeenCalledTimes(1)
  })

  const one = { start: false, end: false, viewer: 0, lists: 0 }
  const two = { start: false, end: true, viewer: 0, lists: 1 }
  const three = { start: true, end: true, viewer: 1, lists: 1 }
  it.each([
    [ONE_COLUMN, 'one', one],
    // 门槛两侧：流还能留 36rem 才上两栏、留 38rem 才上三栏
    [887, 'one', one],
    [888, 'two', two],
    [TWO_COLUMNS, 'two', two],
    [1199, 'two', two],
    [1200, 'three', three],
    [THREE_COLUMNS, 'three', three]
  ])('lays out a %ipx wide panel as %s column(s)', async (width, layout, expected) => {
    panelWidth.value = width
    timeline.loaded.value = true
    timeline.items.value = [contentEntry('1')]
    const wrapper = panel()
    await nextTick()

    expect(wrapper.get('[data-testid="home-following-panel"]').attributes('data-layout')).toBe(layout)
    expect(wrapper.find('[data-testid="following-rail-start"]').exists()).toBe(expected.start)
    expect(wrapper.find('[data-testid="following-sidebar"]').exists()).toBe(expected.end)
    expect(wrapper.findAll('[data-testid="viewer-card-stub"]')).toHaveLength(expected.viewer)
    // 「我的关注」只出现一份：三栏在左栏，两栏在右栏
    expect(wrapper.findAll('[data-testid="author-list-stub"]')).toHaveLength(expected.lists)
    if (layout === 'three') {
      expect(wrapper.find('[data-testid="following-rail-start"] [data-testid="author-list-stub"]').exists()).toBe(true)
    }
  })

  it('asks for suggestions only once a rail can show them', async () => {
    timeline.loaded.value = true
    timeline.items.value = [contentEntry('1')]
    const wrapper = panel()
    await nextTick()
    expect(timeline.ensureSuggestedCreators).not.toHaveBeenCalled()

    // 窗口拉宽（或收起左侧导航）：侧栏出现，这时才取推荐
    panelWidth.value = TWO_COLUMNS
    await nextTick()
    expect(wrapper.find('[data-testid="following-sidebar"]').exists()).toBe(true)
    expect(timeline.ensureSuggestedCreators).toHaveBeenCalledTimes(1)
  })

  it('puts suggestions in the page body when the viewer follows nobody, and shows no rails at all', async () => {
    panelWidth.value = THREE_COLUMNS
    timeline.loaded.value = true
    timeline.followingAnyone.value = false
    const wrapper = panel()
    await nextTick()

    expect(wrapper.get('[data-testid="home-following-empty"]').text()).toContain('你还没有关注任何人')
    expect(wrapper.findAll('[data-testid="suggested-creators"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="following-rail-start"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="following-sidebar"]').exists()).toBe(false)
  })

  it('says nothing is new, or nothing of this kind, when the viewer does follow people', async () => {
    timeline.loaded.value = true
    const wrapper = panel()
    await nextTick()
    expect(wrapper.get('[data-testid="home-following-empty"]').text()).toContain('关注的人最近没有更新')

    timeline.filter.value = 'FORUM_TOPIC'
    await nextTick()
    expect(wrapper.get('[data-testid="home-following-empty"]').text()).toContain('这一类动态暂时没有')
    // 单栏、而且关注了人：推荐关注哪儿都不出现，也就不为它发请求
    expect(wrapper.find('[data-testid="suggested-creators"]').exists()).toBe(false)
    expect(timeline.ensureSuggestedCreators).not.toHaveBeenCalled()
  })

  it('narrows the stream to the person picked in «following» and says so above it', async () => {
    panelWidth.value = THREE_COLUMNS
    timeline.loaded.value = true
    timeline.items.value = [topicEntry('77', '8')]
    const wrapper = panel()
    await nextTick()

    wrapper.findComponent(AuthorListStub).vm.$emit('select', XIAOHONG)
    await settle()

    expect(timeline.setAuthor).toHaveBeenCalledWith(XIAOHONG)
    expect(wrapper.get('[data-testid="author-list-stub"]').attributes('data-selected')).toBe('8')
    const scope = wrapper.get('[data-testid="following-author-scope"]')
    expect(scope.text()).toContain('只看 小红')
    expect(scope.get('[data-testid="following-author-scope-profile"]').attributes('href')).toBe('/user/8')

    await scope.get('[data-testid="following-author-scope-clear"]').trigger('click')
    expect(timeline.setAuthor).toHaveBeenLastCalledWith(null)
  })

  it('says it is that person who has nothing yet', async () => {
    timeline.loaded.value = true
    timeline.author.value = XIAOHONG
    const wrapper = panel()
    await nextTick()

    expect(wrapper.get('[data-testid="home-following-empty"]').text()).toContain('小红 暂时没有动态')
  })

  it('switches the source filter from the pills and marks the selected one', async () => {
    timeline.loaded.value = true
    timeline.filter.value = 'CONTENT'
    const wrapper = panel()
    await nextTick()

    expect(wrapper.get('[data-testid="following-filter-CONTENT"]').attributes('aria-selected')).toBe('true')
    expect(wrapper.get('[data-testid="following-filter-ALL"]').attributes('aria-selected')).toBe('false')
    await wrapper.get('[data-testid="following-filter-FORUM_TOPIC"]').trigger('click')

    expect(timeline.setFilter).toHaveBeenCalledWith('FORUM_TOPIC')
  })

  it('renders one card per entry and forwards reactions to the timeline', async () => {
    timeline.loaded.value = true
    timeline.items.value = [contentEntry('1'), topicEntry('77')]
    timeline.reacting.value = ['content:1']
    const wrapper = panel()
    await nextTick()

    const cards = wrapper.findAllComponents(DynamicCardStub)
    expect(cards.map(card => card.attributes('data-reacting'))).toEqual(['true', 'false'])
    cards[1]!.vm.$emit('react', timeline.items.value[1])

    expect(timeline.toggleReaction).toHaveBeenCalledWith(timeline.items.value[1])
  })

  it('copies the absolute link when a card is shared', async () => {
    const writeText = vi.fn(async () => undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    timeline.loaded.value = true
    timeline.items.value = [contentEntry('1')]
    const wrapper = panel()
    await nextTick()

    wrapper.findComponent(DynamicCardStub).vm.$emit('share', '/video/1')
    await settle()

    expect(writeText).toHaveBeenCalledWith(new URL('/video/1', window.location.origin).toString())
    expect(feedback.success).toHaveBeenCalledTimes(1)
  })

  it('unfollows with an explicit intent and drops that author\'s entries', async () => {
    setFollowing.mockResolvedValue({ followed: false })
    panelWidth.value = TWO_COLUMNS
    timeline.loaded.value = true
    timeline.items.value = [contentEntry('1', '7'), topicEntry('77', '8')]
    const wrapper = panel()
    await nextTick()

    wrapper.findComponent(DynamicCardStub).vm.$emit('unfollow', { id: '7', name: '小明' })
    await settle()

    expect(setFollowing).toHaveBeenCalledWith('7', false, expect.anything())
    expect(timeline.removeAuthor).toHaveBeenCalledWith('7')
    expect(wrapper.findAllComponents(DynamicCardStub)).toHaveLength(1)
    expect(feedback.success).toHaveBeenCalledTimes(1)
    // 「我的关注」随之重取
    expect(wrapper.get('[data-testid="author-list-stub"]').attributes('data-revision')).toBe('1')
    expect(timeline.refresh).not.toHaveBeenCalled()
  })

  it('refetches after unfollowing the last author with entries, so the empty state tells the truth', async () => {
    setFollowing.mockResolvedValue({ followed: false })
    timeline.loaded.value = true
    timeline.items.value = [contentEntry('1', '7')]
    const wrapper = panel()
    await nextTick()

    wrapper.findComponent(DynamicCardStub).vm.$emit('unfollow', { id: '7', name: '小明' })
    await settle()

    expect(timeline.refresh).toHaveBeenCalledTimes(1)
  })

  it('keeps the entries when unfollowing fails', async () => {
    setFollowing.mockRejectedValue(new Error('offline'))
    timeline.loaded.value = true
    timeline.items.value = [contentEntry('1', '7')]
    const wrapper = panel()
    await nextTick()

    wrapper.findComponent(DynamicCardStub).vm.$emit('unfollow', { id: '7', name: '小明' })
    await settle()

    expect(timeline.removeAuthor).not.toHaveBeenCalled()
    expect(feedback.success).not.toHaveBeenCalled()
  })

  it('shows the failure with a retry instead of an empty stream', async () => {
    timeline.error.value = new Error('boom')
    const wrapper = panel()
    await nextTick()

    expect(wrapper.get('[data-testid="home-following-error"]').text()).toContain('boom')
    await wrapper.get('[data-testid="home-following-retry"]').trigger('click')
    expect(timeline.refresh).toHaveBeenCalled()
  })

  it('drops a freshly followed creator from the suggestions and refetches the stream', async () => {
    timeline.loaded.value = true
    timeline.followingAnyone.value = false
    timeline.suggestedCreators.value = [
      { id: '10', displayName: 'A', avatarUrl: '', bio: '', level: 1, works: 1, likes: 0 }
    ]
    const wrapper = panel()
    await nextTick()

    wrapper.findComponent({ name: 'SuggestedCreatorList' }).vm.$emit('followed', '10')
    await settle()

    expect(timeline.dismissCreator).toHaveBeenCalledWith('10')
    expect(timeline.refresh).toHaveBeenCalled()
  })
})
