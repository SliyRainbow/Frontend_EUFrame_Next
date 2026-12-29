/**
 * 文学作品页：页头与其他四类详情页相同（标题、类型角标、日期、浏览、点赞），字数与阅读时长接在后面，只说一次；
 * 单章与多章作品都先展示封面、简介与阅读入口，完整正文留在章节页。
 * 导读中已经嵌着同一张封面就不重复放；标签留在导读末尾。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import { createEmptyLiteratureDetail, type LiteratureDetailChapter, type LiteratureDetailDTO } from '../../app/features/content/model/literatureDetail'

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
const pageFetch = vi.fn(async () => ({ data: {
  id: '9', authorId: '2', type: 'LITERATURE', status: 'PUBLISHED', visibility: 'PUBLIC',
  title: '长夜', summary: '', bodyHtml: '', rating: 'GENERAL', publishedAt: null,
  updatedAt: '2026-07-19T00:00:00Z', version: 1, tags: [], cover: null, author: null,
  stats: { views: 0, likes: 0, comments: 0, favorites: 0 },
  content: { kind: 'LITERATURE', wordCount: 0, readingMinutes: 0, chapters: [] }
} }))
vi.mock('../../app/composables/content/useLiteratureDetail', () => ({ useLiteratureDetail: () => state }))
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => auth }))
vi.mock('../../app/composables/auth/useAuthDialog', () => ({ useAuthDialog: () => ({ openAuthDialog: vi.fn() }) }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))
vi.mock('../../app/composables/system/useSiteSettings', () => ({ useSiteSettings: () => siteSettings }))
vi.mock('../../app/features/user/api/profile', () => ({ fetchUserProfile: vi.fn(async () => null) }))
vi.mock('../../app/features/user/api/follow', () => ({ setFollowing: vi.fn() }))
vi.mock('../../app/features/content/api/articleActions', () => ({
  deleteArticleComment: vi.fn(async () => {}),
  fetchArticleCommentReplies: vi.fn(),
  fetchArticleCommentThread: vi.fn(),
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
    RichTextContent: { props: ['html'], template: '<div data-testid="rich-text" v-html="html" />' },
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
    summary: '星光熠熠与另一个自己相遇，一次关于身份与选择的冒险。',
    publishedAt: '2025/09/27',
    views: '157',
    likes: '1',
    wordCount: 27577,
    readingMinutes: 56,
    tags: ['悬疑', '爱情'],
    coverUrl: COVER,
    chapters: [chapter('11')],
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
    window.localStorage.clear()
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false)
    resetNuxtImportMocks()
    auth.currentUser.value = null
    auth.isAuthenticated.value = false
    ;(globalThis as { $fetch?: unknown }).$fetch = pageFetch
    setMockRoute({ params: { id: '9' } })
    state.detail.value = work()
    state.loaded.value = true
  })
  afterEach(() => vi.restoreAllMocks())

  it('opens with the same header as the other detail pages and says words and reading time only once', async () => {
    const wrapper = await mountPage()

    const header = wrapper.get('[data-testid="literature-detail-header"]')
    expect(header.get('[data-testid="literature-detail-title"]').text()).toBe('【中篇/翻译】与自己共舞')
    for (const text of ['LITERATURE', '2025/09/27', '157']) expect(header.text()).toContain(text)
    expect(wrapper.text().split('27,577').length - 1).toBe(1)
    expect(wrapper.text().split('56 分钟').length - 1).toBe(1)
    expect(wrapper.get('[data-testid="literature-detail-chapter-count"]').text()).toBe('共 1 章')
    expect(header.find('[data-testid="literature-detail-summary"]').exists()).toBe(false)
    const guide = wrapper.get('[data-testid="literature-reading-guide"]')
    expect(guide.text()).toContain('27,577 字')
    expect(guide.text()).toContain('约 56 分钟')
    expect(guide.text()).not.toContain(state.detail.value.summary)
    expect(guide.get('[data-testid="literature-start-reading"]').attributes('href')).toBe('/literature/9/chapters/11')
    expect(guide.get('[data-testid="literature-latest-chapter"]').text()).toContain('更新至')
    expect(guide.get('[data-testid="literature-latest-chapter"]').text()).toContain('第11章')
    expect(guide.get('[data-testid="literature-latest-chapter"]').attributes('href')).toBe('/literature/9/chapters/11')
    expect(guide.find('[data-testid="literature-browse-intro"]').exists()).toBe(false)
    const contentsToggle = guide.get('[data-testid="literature-browse-contents"]')
    expect(contentsToggle.attributes('aria-controls')).toBe('literature-toc')
    expect(contentsToggle.attributes('aria-expanded')).toBe('false')
    await contentsToggle.trigger('click')
    expect(contentsToggle.attributes('aria-expanded')).toBe('true')
    const contents = wrapper.get('[data-testid="literature-toc-section"]')
    expect(wrapper.get('[data-testid="literature-reading-surface"]').element.contains(contents.element)).toBe(true)
    expect(wrapper.findAll('[data-testid="literature-toc-section"]')).toHaveLength(1)
    expect(contents.text()).not.toContain('1,200 字')
    expect(wrapper.get('[data-testid="literature-toc-11"]').attributes('href')).toBe('/literature/9/chapters/11')
    expect(wrapper.find('[data-testid="literature-inline-chapter"]').exists()).toBe(false)
    await contents.trigger('keydown', { key: 'Escape' })
    expect(contentsToggle.attributes('aria-expanded')).toBe('false')
  })

  it('uses the standard book cover frame and places tags in the work description', async () => {
    const wrapper = await mountPage()

    const cover = wrapper.get('[data-testid="literature-detail-cover"]')
    expect(header(wrapper).element.compareDocumentPosition(cover.element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(cover.findAll('img')).toHaveLength(1)
    expect(cover.classes()).toContain('aspect-[3/4]')
    expect(cover.get('img').classes()).toEqual(expect.arrayContaining(['w-full', 'h-full', 'object-cover']))
    expect(wrapper.get('[data-testid="literature-reading-surface"]').find('[data-testid="literature-detail-tags"]').exists()).toBe(false)
    const surface = wrapper.get('[data-testid="literature-intro"]')
    expect(surface.element.lastElementChild?.getAttribute('data-testid')).toBe('literature-detail-tags')
    expect(surface.get('[data-testid="literature-detail-tags"]').text()).toContain('悬疑')
  })

  it('keeps the reading guide cover independent of body illustrations', async () => {
    state.detail.value = work({
      bodyHtml: `<p><img src="https://cdn.example${COVER}?w=800"></p><p>作品背景</p>`
    })
    const wrapper = await mountPage()

    expect(wrapper.find('[data-testid="literature-detail-cover"]').exists()).toBe(true)
  })

  it('reclaims the cover column after an image failure and restores it for another cover', async () => {
    const wrapper = await mountPage()
    await wrapper.get('[data-testid="literature-detail-cover"] img').trigger('error')

    expect(wrapper.find('[data-testid="literature-detail-cover"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="literature-reading-guide"]').classes()).not.toContain('has-cover')
    expect(wrapper.get('[data-testid="literature-start-reading"]').attributes('href')).toBe('/literature/9/chapters/11')

    state.detail.value = work({ coverUrl: '/another-cover.jpg' })
    await flushPromises()
    expect(wrapper.get('[data-testid="literature-detail-cover"] img').attributes('src')).toBe('/another-cover.jpg')
  })

  it('tells how far a serialized work has got and starts it from the first chapter', async () => {
    state.detail.value = work({ chapters: [chapter('3'), chapter('4')], latestChapterAt: '2026/9/2' })
    const wrapper = await mountPage()

    expect(wrapper.get('[data-testid="literature-detail-chapter-count"]').text()).toBe('共 2 章')
    expect(wrapper.get('[data-testid="literature-reading-guide"]').text()).toContain('2026/9/2')
    expect(header(wrapper).text()).not.toContain('2026/9/2')
    expect(wrapper.text().split('共 2 章').length - 1).toBe(1)
    expect(wrapper.get('[data-testid="literature-start-reading"]').attributes('href')).toBe('/literature/9/chapters/3')
    expect(wrapper.get('[data-testid="literature-toc-4"]').attributes('href')).toBe('/literature/9/chapters/4')
    const latest = wrapper.get('[data-testid="literature-latest-chapter"]')
    expect(latest.attributes('href')).toBe('/literature/9/chapters/4')
    expect(latest.text()).toContain('第4章')
  })

  it('resumes from the last read chapter when local reading progress exists beyond chapter 1', async () => {
    window.localStorage.setItem('euframe_literature_reading_progress_v1', JSON.stringify({
      9: { chapterId: '4', updatedAt: 1000 }
    }))
    state.detail.value = work({ chapters: [chapter('3'), chapter('4')], latestChapterAt: '2026/9/2' })
    const wrapper = await mountPage()

    const start = wrapper.get('[data-testid="literature-start-reading"]')
    expect(start.attributes('href')).toBe('/literature/9/chapters/4')
    expect(start.text()).toContain('继续阅读 · 第 2 章')
    expect(wrapper.get('[data-testid="literature-toc-4"]').attributes('aria-current')).toBe('page')
  })

  it('offers resume inside chapter 1 when mid-chapter scroll progress exists', async () => {
    window.localStorage.setItem('euframe_literature_reading_progress_v1', JSON.stringify({
      9: { chapterId: '3', scrollRatio: 0.42, updatedAt: 2000 }
    }))
    state.detail.value = work({ chapters: [chapter('3'), chapter('4')], latestChapterAt: '2026/9/2' })
    const wrapper = await mountPage()

    const start = wrapper.get('[data-testid="literature-start-reading"]')
    expect(start.attributes('href')).toBe('/literature/9/chapters/3')
    expect(start.text()).toContain('继续阅读 · 第 1 章')
    expect(wrapper.get('[data-testid="literature-toc-3"]').attributes('aria-current')).toBe('page')
  })

  it('falls back cleanly to the first published chapter when the saved chapter was deleted', async () => {
    window.localStorage.setItem('euframe_literature_reading_progress_v1', JSON.stringify({
      9: { chapterId: '999', scrollRatio: 0.55, updatedAt: 2000 }
    }))
    state.detail.value = work({ chapters: [chapter('3'), chapter('4')], latestChapterAt: '2026/9/2' })
    const wrapper = await mountPage()

    const start = wrapper.get('[data-testid="literature-start-reading"]')
    expect(start.attributes('href')).toBe('/literature/9/chapters/3')
    expect(start.text()).toContain('开始阅读')
  })

  it('syncs server reading progress for signed-in readers and updates the resume link', async () => {
    auth.currentUser.value = { id: '7' }
    auth.isAuthenticated.value = true
    const signedFetch = vi.fn(async (url: string) => {
      if (url === '/api/v1/content/articles/9/reading/progress') {
        return {
          data: {
            articleId: '9',
            chapterId: '4',
            scrollRatio: 0.65,
            updatedAt: '2026-12-29T10:00:00.000Z'
          }
        }
      }
      return pageFetch()
    })
    ;(globalThis as { $fetch?: unknown }).$fetch = signedFetch
    state.detail.value = work({ chapters: [chapter('3'), chapter('4')], latestChapterAt: '2026/9/2' })

    const wrapper = await mountPage()
    const start = wrapper.get('[data-testid="literature-start-reading"]')
    expect(start.attributes('href')).toBe('/literature/9/chapters/4')
    expect(start.text()).toContain('继续阅读 · 第 2 章')
    expect(signedFetch).toHaveBeenCalledWith('/api/v1/content/articles/9/reading/progress', expect.anything())
  })

  it('keeps an introduction visible without inventing a reading destination when no chapter is published', async () => {
    state.detail.value = work({ chapters: [], coverUrl: '', bodyHtml: '<p>作者的话与版权说明</p>' })
    const wrapper = await mountPage()

    expect(wrapper.get('[data-testid="literature-intro"]').text()).toContain('作者的话与版权说明')
    expect(wrapper.find('[data-testid="literature-browse-intro"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="literature-reading-surface"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="literature-latest-chapter"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="literature-start-reading"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="literature-toc-section"]').text()).toContain('暂无在线章节。')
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
