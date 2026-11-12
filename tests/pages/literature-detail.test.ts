/**
 * 文学作品页：页头与其他四类详情页相同（标题、类型角标、日期、浏览、点赞），字数与阅读时长接在后面，只说一次；
 * 多章作品在页头说共几章、最近更新，目录上方给「开始阅读」；单章作品的正文直接在页上。
 * 封面在页头下面完整显示，正文里已经嵌着同一张图就不再放；标签在正文区块末尾。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import { createEmptyLiteratureDetail, type LiteratureDetailChapter, type LiteratureDetailDTO } from '../../app/features/content/model/literature-detail'

const state = {
  detail: ref<LiteratureDetailDTO>(createEmptyLiteratureDetail('9')),
  loaded: ref(true),
  commentsPending: ref(false),
  recommendationsPending: ref(false),
  error: ref<unknown>(null),
  loadDeferred: vi.fn(async () => {})
}
const auth = { authToken: ref<string | null>(null), sessionKey: ref('guest:0'), isAuthenticated: ref(false), currentUser: ref<{ id: string } | null>(null) }
const feedback = { success: vi.fn(), error: vi.fn() }
const siteSettings = { settings: ref({ content: { allowComments: true } }), refresh: vi.fn(async () => {}) }
const pageFetch = vi.fn(async () => ({ code: 200, data: {
  id: '9', authorId: '2', type: 'LITERATURE', status: 'PUBLISHED', visibility: 'PUBLIC', slug: null,
  title: '长夜', summary: '', bodyHtml: '', rating: 'GENERAL', publishedAt: null,
  updatedAt: '2026-07-19T00:00:00Z', version: 1, tags: [], cover: null, author: null,
  stats: { views: 0, likes: 0, comments: 0, favorites: 0 },
  content: { kind: 'LITERATURE', wordCount: 0, readingMinutes: 0, chapters: [] }
} }))
vi.mock('../../app/composables/content/useLiteratureDetail', () => ({ useLiteratureDetail: () => state }))
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => auth }))
vi.mock('../../app/composables/auth/useAuthNavigation', () => ({ useAuthNavigation: () => ({ goToAuthPage: vi.fn() }) }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))
vi.mock('../../app/composables/system/useSiteSettings', () => ({ useSiteSettings: () => siteSettings }))
vi.mock('../../app/features/user/api/profile', () => ({ fetchUserProfile: vi.fn(async () => null) }))
vi.mock('../../app/features/user/api/follow', () => ({ setFollowing: vi.fn() }))
vi.mock('../../app/features/content/api/article-actions', () => ({
  fetchArticleActionStatus: vi.fn(async () => ({ liked: false, collected: false })),
  setArticleLike: vi.fn(async () => true),
  setArticleCollected: vi.fn(async () => true),
  postArticleComment: vi.fn(),
  fetchArticleComments: vi.fn(async () => ({ items: [], nextCursor: null, hasMore: false })),
  setCommentLike: vi.fn(async () => true)
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    ArticleRichText: { props: ['html'], template: '<div data-testid="rich-text" v-html="html" />' },
    CommentPanel: true,
    ArticleActionRail: true,
    AuthorCompactBar: true,
    AuthorProfileCard: true,
    ContentRecommendationList: true
  }
}

const COVER = '/api/uploads/2025/09/cover.png'
const chapter = (id: string): LiteratureDetailChapter => ({ id, title: `第${id}章`, wordCount: 1200, publishedAt: '2026/9/1' })

function work(overrides: Partial<LiteratureDetailDTO> = {}): LiteratureDetailDTO {
  return {
    ...createEmptyLiteratureDetail('9'),
    title: '【中篇/翻译】与自己共舞',
    publishedAt: '2025/09/27',
    views: '157',
    likes: '1',
    wordCount: 27577,
    readingMinutes: 56,
    tags: ['悬疑', '爱情'],
    coverUrl: COVER,
    chapters: [chapter('11')],
    inlineChapter: { id: '11', title: '【中篇/翻译】与自己共舞', bodyHtml: '<p>星光熠熠推开了门。</p>' },
    ...overrides
  }
}

async function mountPage() {
  const { default: LiteratureDetailPage } = await import('../../app/pages/literature/[id]/index.vue')
  const wrapper = mount(LiteratureDetailPage, { global })
  await flushPromises()
  return wrapper
}

describe('LiteratureDetailPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    ;(globalThis as { $fetch?: unknown }).$fetch = pageFetch
    setMockRoute({ params: { id: '9' } })
    state.detail.value = work()
    state.loaded.value = true
  })

  it('opens with the same header as the other detail pages and says words and reading time only once', async () => {
    const wrapper = await mountPage()

    const header = wrapper.get('[data-testid="literature-detail-header"]')
    expect(header.get('[data-testid="literature-detail-title"]').text()).toBe('【中篇/翻译】与自己共舞')
    for (const text of ['LITERATURE', '2025/09/27', '157', '27,577 字', '约 56 分钟']) expect(header.text()).toContain(text)
    expect(wrapper.text().split('27,577').length - 1).toBe(1)
    expect(wrapper.text().split('56 分钟').length - 1).toBe(1)
    // 单章作品正文就在页上，不需要章节数与入口
    expect(wrapper.find('[data-testid="literature-detail-chapter-count"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="literature-start-reading"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="literature-inline-chapter"]').text()).toContain('星光熠熠推开了门。')
  })

  it('shows the cover whole under the header and the tags at the end of the text', async () => {
    const wrapper = await mountPage()

    const cover = wrapper.get('[data-testid="literature-detail-cover"]')
    expect(header(wrapper).element.compareDocumentPosition(cover.element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(cover.findAll('img')).toHaveLength(1)
    expect(cover.get('img').classes()).toEqual(expect.arrayContaining(['w-full', 'h-auto', 'object-contain']))
    const surface = wrapper.get('[data-testid="literature-reading-surface"]')
    expect(surface.element.lastElementChild?.getAttribute('data-testid')).toBe('literature-detail-tags')
    expect(surface.get('[data-testid="literature-detail-tags"]').text()).toContain('悬疑')
  })

  it('leaves the cover out when the text already shows the same image', async () => {
    state.detail.value = work({
      inlineChapter: { id: '11', title: '', bodyHtml: `<p><img src="https://cdn.example${COVER}?w=800"></p><p>正文</p>` }
    })
    const wrapper = await mountPage()

    expect(wrapper.find('[data-testid="literature-detail-cover"]').exists()).toBe(false)
  })

  it('tells how far a serialized work has got in the header and starts it from the first chapter above the contents', async () => {
    state.detail.value = work({ chapters: [chapter('3'), chapter('4')], latestChapterAt: '2026/9/2', inlineChapter: null })
    const wrapper = await mountPage()

    expect(wrapper.get('[data-testid="literature-detail-chapter-count"]').text()).toBe('共 2 章')
    expect(header(wrapper).text()).toContain('最近更新 2026/9/2')
    expect(wrapper.text().split('共 2 章').length - 1).toBe(1)
    const toc = wrapper.get('[data-testid="literature-toc-section"]')
    expect(toc.get('[data-testid="literature-start-reading"]').attributes('href')).toBe('/literature/9/chapters/3')
  })

  it('shows the header skeleton in the same place while the work loads', async () => {
    state.detail.value = createEmptyLiteratureDetail('9')
    state.loaded.value = false
    const wrapper = await mountPage()

    expect(wrapper.find('[data-testid="literature-detail-title-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="literature-detail-title"]').exists()).toBe(false)
  })
})

function header(wrapper: Awaited<ReturnType<typeof mountPage>>) {
  return wrapper.get('[data-testid="literature-detail-header"]')
}
