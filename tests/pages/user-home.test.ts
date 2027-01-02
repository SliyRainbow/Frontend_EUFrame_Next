/**
 * 个人主页的栏目切换。
 *
 * 这里钉住三件事：
 *
 * 1. 当前栏目由 URL 的 ?tab= 决定，不是组件内部 ref。账户中心那几个统计格子
 *    要能直接链到对应栏目（点"动态"落到动态），靠的就是这个——顺带让栏目可分享、
 *    可被前进/后退还原。
 * 2. 收藏栏目下的帖子/商品两组只在自己主页出现。这两种收藏的后端接口都只认登录态，
 *    别人来看拿不到；商品收藏本质是心愿单，不该让陌生人翻。
 * 3. 关注按钮按显示的状态说要哪一种（PUT 关注 / DELETE 取消），不让服务端翻转；失败改回。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import ConfirmDialog from '../../app/components/ui/ConfirmDialog.vue'
import UserHomePage from '../../app/pages/user/[id].vue'
import { useToast } from '../../app/composables/ui/useToast'

const IS_AUTHENTICATED = ref(true)
const VIEWER = ref<{ id: string } | null>(null)
const SESSION_KEY = ref('guest')

vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => ({ isAuthenticated: IS_AUTHENTICATED, currentUser: VIEWER, sessionKey: SESSION_KEY })
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    // to 可能是字符串，也可能是 { path, query, hash } 路由对象（评论跳原文就是后者）
    NuxtLink: {
      props: ['to'],
      computed: {
        href(this: { to: string | { path?: string } }) {
          return typeof this.to === 'string' ? this.to : this.to?.path
        }
      },
      template: '<a :href="href"><slot /></a>'
    },
    ProfileHero: {
      props: ['profile', 'emptyBioKey'],
      template: '<div data-testid="profile-hero-stub" :data-empty-bio-key="emptyBioKey"><slot name="aside-actions" /></div>'
    },
    ReportDialog: true,
    Teleport: true,
    // happy-dom 量不出 offsetHeight，真 MasonryGrid 会一直等测量；与首页面板测试同款的直出桩
    MasonryGrid: defineComponent({
      name: 'MasonryGrid',
      inheritAttrs: false,
      props: { items: { type: Array, required: true } },
      template: '<div v-bind="$attrs"><div v-for="item in items" :key="item.id"><slot :item="item" /></div></div>'
    })
  }
}

/** 记录每个列表端点被问过几次，用来断言"只取了当前栏目该取的那一份" */
let hits: Record<string, number>
/** 作品栏目返回的内容（搜索视图的线上形态），默认空；需要渲染卡片的用例自己填 */
let works: unknown[]
let worksTotalPages: number
let worksError: unknown
let worksLoadMoreError: unknown
let userTopics: unknown[]
let postsError: unknown
let userComments: unknown[]
let favoriteTopics: unknown[]
let favoriteArticles: unknown[]
let favoriteTotalPages: number
let favoritesError: unknown
let failCollectionMutation: boolean
let articleMembershipIds: string[]
let userCollectionFolders: Array<{
  id: string
  name: string
  description: string | null
  visibility: 'PUBLIC' | 'PRIVATE'
  isDefault: boolean
  itemCount: number
  createdAt: string
  updatedAt: string
}>
let favoriteQueries: Array<Record<string, unknown> | undefined>
let worksQueries: Array<Record<string, unknown> | undefined>
let collectionMutations: Array<{ url: string, method: string, body?: unknown }>
/** 关注接口收到的请求方法，按顺序；failFollow 为真时关注接口报错 */
let followRequests: string[]
let failFollow: boolean
let followError: unknown
let initialFollowed: boolean
let initialBlocked: boolean
let blockRequests: string[]
/** 资料接口带的账号状态；缺省是正常账号（接口不带这个字段时同样按正常处理） */
let standing: string | undefined
let socialListsVisible = true
let profileStorefront: { merchantId: string | number, shopName?: string | null, activeProductCount?: number } | null | undefined

function stubFetch() {
  hits = {}
  works = []
  worksTotalPages = 1
  worksError = null
  worksLoadMoreError = null
  userTopics = []
  postsError = null
  userComments = [
    { id: '11', content: '写得好', articleType: 'VIDEO', articleId: '955', articleTitle: '某视频', articleCover: null, createTime: '2026-09-01T00:00:00Z' },
    { id: '12', content: '这条跳不了', articleType: 'NOT_A_REAL_TYPE', articleId: '3', articleTitle: '未知类型', articleCover: null, createTime: '2026-09-01T00:00:00Z' }
  ]
  favoriteTopics = []
  favoriteArticles = []
  favoriteTotalPages = 1
  favoritesError = null
  failCollectionMutation = false
  articleMembershipIds = []
  userCollectionFolders = []
  favoriteQueries = []
  worksQueries = []
  collectionMutations = []
  followRequests = []
  failFollow = false
  followError = null
  initialFollowed = false
  initialBlocked = false
  blockRequests = []
  standing = undefined
  socialListsVisible = true
  profileStorefront = undefined
  const page = (content: unknown[]) => ({ content, totalElements: content.length, totalPages: 1, number: 0, size: 20 })

  ;(globalThis as Record<string, unknown>).$fetch = vi.fn(async (url: string, options?: { method?: string, query?: Record<string, unknown>, body?: Record<string, unknown> }) => {
    hits[url] = (hits[url] ?? 0) + 1

    if (url === '/api/v1/users/7/follow') {
      const method = options?.method ?? 'GET'
      followRequests.push(method)
      if (followError) throw followError
      if (failFollow) throw new Error('offline')
      return { data: { followed: method === 'PUT' } }
    }

    if (url === '/api/v1/me/blocks/7') {
      const method = options?.method ?? 'GET'
      blockRequests.push(method)
      if (method === 'GET') return { data: { blocked: initialBlocked } }
      if (method === 'PUT') {
        initialBlocked = true
        return undefined
      }
      if (method === 'DELETE') {
        initialBlocked = false
        return undefined
      }
    }

    if (url === '/api/v1/users/7') {
      return { data: {
        id: '7', nickname: '阿绫', avatar: null, banner: null, bio: null, ipLocation: null,
        role: 'USER', createdAt: '2026-01-01T00:00:00Z', level: 3, experience: 120,
        contentCount: 4, videoCount: 2, musicCount: 1, galleryCount: 0, gameCount: 0, literatureCount: 1,
        postCount: 2, commentCount: 1, likeCount: 9, followerCount: 5,
        favoriteCount: 3, favoriteTopicCount: 4, favoriteProductCount: 2,
        followingCount: 12, followed: initialFollowed, followerListVisible: socialListsVisible, followingListVisible: socialListsVisible,
        ...(standing ? { standing } : {}),
        ...(profileStorefront !== undefined ? { storefront: profileStorefront } : {})
      } }
    }
    if (url === '/api/v1/content/authors/7/articles') {
      worksQueries.push(options?.query)
      const requestedPage = Number(options?.query?.page ?? 1)
      if (requestedPage > 1 && worksLoadMoreError) throw worksLoadMoreError
      if (worksError) throw worksError
      return { data: { ...page(works), totalPages: worksTotalPages } }
    }
    if (url === '/api/v1/users/7/collections') return { data: userCollectionFolders }
    if (url === '/api/v1/collections' && options?.method === 'POST') {
      collectionMutations.push({ url, method: 'POST', body: options.body })
      return {
        data: {
          id: '300',
          name: String(options.body?.name ?? ''),
          description: (options.body?.description as string | undefined) ?? null,
          visibility: options.body?.visibility === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC',
          isDefault: false,
          itemCount: 0,
          createdAt: '2026-09-05T00:00:00Z',
          updatedAt: '2026-09-05T00:00:00Z'
        }
      }
    }
    if (url.startsWith('/api/v1/collections/') && options?.method === 'PATCH') {
      collectionMutations.push({ url, method: 'PATCH', body: options.body })
      const id = url.slice('/api/v1/collections/'.length)
      const existing = userCollectionFolders.find(f => f.id === id)
      return {
        data: {
          ...(existing ?? { id, name: 'Folder', description: null, visibility: 'PUBLIC', isDefault: false, itemCount: 0, createdAt: '', updatedAt: '' }),
          ...options.body
        }
      }
    }
    if (url.startsWith('/api/v1/collections/articles/') && (!options?.method || options.method === 'GET')) {
      return { data: { collected: articleMembershipIds.length > 0, collectionIds: [...articleMembershipIds] } }
    }
    if (/^\/api\/v1\/collections\/[^/]+\/articles\/[^/]+$/.test(url) && (options?.method === 'PUT' || options?.method === 'DELETE')) {
      collectionMutations.push({ url, method: options.method })
      if (failCollectionMutation) throw new Error('collection mutation failed')
      return { data: true }
    }
    if (url.startsWith('/api/v1/collections/') && options?.method === 'DELETE') {
      collectionMutations.push({ url, method: 'DELETE' })
      return { data: true }
    }
    if (url === '/api/v1/collections/users/7/articles') {
      favoriteQueries.push(options?.query)
      if (favoritesError) throw favoritesError
      return { data: { ...page(favoriteArticles), totalPages: favoriteTotalPages } }
    }
    if (url === '/api/v1/forum/users/7/topics') {
      if (postsError) throw postsError
      return { data: { items: userTopics, nextCursor: null, hasMore: false } }
    }
    if (url === '/api/v1/forum/topics/favorites') return { data: { items: favoriteTopics, nextCursor: null, hasMore: false } }
    if (url === '/api/v1/commerce/favorites') return { data: page([]) }
    if (url === '/api/v1/interaction/users/7/comments') {
      return { data: page(userComments) }
    }
    if (url === '/api/v1/users/7/followers') return { data: page([]) }
    if (url === '/api/v1/users/7/following') return { data: page([{ id: '9', nickname: '关注的用户', avatar: null, level: 3, bio: '用户简介' }]) }
    throw new Error(`unexpected fetch: ${url}`)
  })
}

/**
 * 挂载并登记，afterEach 里统一卸载。
 *
 * 不卸载的话上一个用例的组件还活着，下一个用例 resetNuxtImportMocks() 改 route
 * 会让它的 watch(userId) 重新触发、往新的 $fetch 桩上再打一轮请求——
 * 于是"这个端点被问了几次"的断言全是脏的。
 */
const mounted: Array<{ unmount: () => void }> = []

async function renderHome(query: Record<string, string> = {}) {
  setMockRoute({ params: { id: '7' }, path: '/user/7', query })
  const wrapper = mount(UserHomePage, { global })
  mounted.push(wrapper)
  await flushPromises()
  await vi.dynamicImportSettled()
  await flushPromises()
  return wrapper
}

afterEach(() => {
  mounted.splice(0).forEach(wrapper => wrapper.unmount())
})

function activeTabLabel(wrapper: ReturnType<typeof mount>) {
  const active = wrapper.findAll('[data-testid^="user-home-tab-"]')
    .find(btn => btn.attributes('aria-selected') === 'true')
  return active?.attributes('data-testid')
}

describe('user home tabs', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    VIEWER.value = null
    stubFetch()
  })

  it('opens the tab named in the URL instead of always starting on works', async () => {
    const wrapper = await renderHome({ tab: 'posts' })

    expect(activeTabLabel(wrapper)).toBe('user-home-tab-posts')
    // 落地就该只取动态那一份，不该顺手把作品也拉一遍
    expect(hits['/api/v1/forum/users/7/topics']).toBe(1)
    expect(hits['/api/v1/content/authors/7/articles']).toBeUndefined()
  })

  it('loads the public following list through the shared people panel', async () => {
    const wrapper = await renderHome({ tab: 'following' })
    expect(hits['/api/v1/users/7/following']).toBe(1)
    expect(wrapper.get('[data-testid="user-home-tab-following"]').text()).toContain('12')
    expect(wrapper.find('a[href="/user/9"]').exists()).toBe(true)
    const person = wrapper.get('[data-testid="user-card"]')
    expect(person.get('[data-testid="user-card-level"]').text()).toBe('Lv.3')
    expect(person.get('[data-testid="user-card-bio"]').text()).toBe('用户简介')
  })

  it.each(['following', 'followers'])('does not request a private %s list', async (tab) => {
    socialListsVisible = false
    const wrapper = await renderHome({ tab })
    expect(hits[`/api/v1/users/7/${tab}`]).toBeUndefined()
    expect(wrapper.get('[data-testid="empty-state"]').text()).toContain('未公开')
  })

  it('falls back to works for a tab value that is not a real tab', async () => {
    // ?tab=../../etc 这种伪造 query 不该给它留渲染分支
    const wrapper = await renderHome({ tab: 'nonsense' })

    expect(activeTabLabel(wrapper)).toBe('user-home-tab-works')
    expect(hits['/api/v1/content/authors/7/articles']).toBe(1)
  })

  it('writes the tab into the URL on click, and drops it again for works', async () => {
    const wrapper = await renderHome({ tab: 'posts' })
    const router = useRouter()

    await wrapper.get('[data-testid="user-home-tab-favorites"]').trigger('click')
    expect(router.replace).toHaveBeenCalledWith({ query: { tab: 'favorites' } })

    // 作品是默认栏目，回到它时把 tab 从地址上摘掉，保持 /user/7 干净
    await wrapper.get('[data-testid="user-home-tab-works"]').trigger('click')
    expect(router.replace).toHaveBeenLastCalledWith({ query: {} })
  })
})

describe('user home works', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    VIEWER.value = null
    stubFetch()
  })

  /** 搜索视图的线上形态：没有 preview，所以时长无从得知 */
  function work(id: string, type: string, title: string) {
    return {
      id, authorId: '7', authorNickname: '阿绫', authorAvatar: null, title, summary: null, coverUrl: null,
      type, rating: 'GENERAL', tags: [], viewCount: 1, likeCount: 0,
      createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z'
    }
  }

  it('lays mixed works out in a waterfall with each section\'s own card', async () => {
    // 视频卡与横版文学卡高度天生不同；放进等高 grid 会被拉成一样高，文学卡撑出大片空白
    works = [work('101', 'VIDEO', '某视频'), work('102', 'LITERATURE', '拥有一个账号')]
    const wrapper = await renderHome()

    expect(wrapper.find('[data-testid="user-home-content-masonry"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="mixed-content-card"]')).toHaveLength(2)
    expect(wrapper.find('[data-testid="video-card"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="literature-book-card"]').exists()).toBe(true)
  })

  it('shows no invented 00:00 on videos whose duration the list does not carry', async () => {
    works = [work('101', 'VIDEO', '某视频')]
    const wrapper = await renderHome()

    expect(wrapper.find('[data-testid="video-card"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="video-card-duration"]').exists()).toBe(false)
  })

  it('renders accessible media-type filter chips with counts and filters works requests', async () => {
    works = [work('101', 'VIDEO', '某视频'), work('102', 'LITERATURE', '某文学')]
    const wrapper = await renderHome()

    const group = wrapper.get('[data-testid="works-type-filters"]')
    expect(group.attributes('role')).toBe('group')
    expect(group.attributes('aria-label')).toBe('按作品类型筛选')

    expect(wrapper.get('[data-testid="works-type-chip-all"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-testid="works-type-count-all"]').text()).toBe('4')
    expect(wrapper.get('[data-testid="works-type-count-video"]').text()).toBe('2')
    expect(wrapper.get('[data-testid="works-type-count-music"]').text()).toBe('1')
    expect(wrapper.get('[data-testid="works-type-count-gallery"]').text()).toBe('0')
    expect(wrapper.get('[data-testid="works-type-count-game"]').text()).toBe('0')
    expect(wrapper.get('[data-testid="works-type-count-literature"]').text()).toBe('1')
    expect(worksQueries.at(-1)).toEqual({ page: 1, size: 20, type: undefined })

    // Filter by VIDEO
    works = [work('101', 'VIDEO', '某视频')]
    await wrapper.get('[data-testid="works-type-chip-video"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="works-type-chip-video"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-testid="works-type-chip-all"]').attributes('aria-pressed')).toBe('false')
    expect(worksQueries.at(-1)).toEqual({ page: 1, size: 20, type: 'VIDEO' })

    // Empty filtered type shows filtered empty state with reset action
    works = []
    await wrapper.get('[data-testid="works-type-chip-gallery"]').trigger('click')
    await flushPromises()
    expect(worksQueries.at(-1)).toEqual({ page: 1, size: 20, type: 'GALLERY' })
    expect(wrapper.find('[data-testid="works-empty-filtered"]').exists()).toBe(true)

    // Clicking reset returns to ALL and omits type
    works = [work('101', 'VIDEO', '某视频')]
    await wrapper.get('[data-testid="works-reset-filter"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="works-type-chip-all"]').attributes('aria-pressed')).toBe('true')
    expect(worksQueries.at(-1)).toEqual({ page: 1, size: 20, type: undefined })
  })

  it('supports sorting, debounced/submitted keyword search, clear button, and keeps media-type chip counts catalog-wide', async () => {
    vi.useFakeTimers()
    try {
      works = [work('101', 'VIDEO', '星空旅途'), work('102', 'LITERATURE', '银河笔记')]
      worksTotalPages = 2
      const wrapper = await renderHome()

      const sortGroup = wrapper.get('[data-testid="works-sort-filters"]')
      expect(sortGroup.attributes('role')).toBe('group')
      expect(sortGroup.attributes('aria-label')).toBe('作品排序方式')
      expect(wrapper.get('[data-testid="works-sort-chip-latest"]').attributes('aria-pressed')).toBe('true')
      expect(wrapper.get('[data-testid="works-sort-chip-views"]').attributes('aria-pressed')).toBe('false')
      expect(wrapper.get('[data-testid="works-sort-chip-likes"]').attributes('aria-pressed')).toBe('false')

      // Load page 2 first
      await wrapper.get('[data-testid="user-home-load-more"]').trigger('click')
      await flushPromises()
      expect(worksQueries.at(-1)).toEqual({ page: 2, size: 20, type: undefined })

      // Switching sort to VIEWS resets pagination to page 1 and passes sort=VIEWS
      await wrapper.get('[data-testid="works-sort-chip-views"]').trigger('click')
      await flushPromises()
      expect(wrapper.get('[data-testid="works-sort-chip-views"]').attributes('aria-pressed')).toBe('true')
      expect(worksQueries.at(-1)).toEqual({ page: 1, size: 20, type: undefined, sort: 'VIEWS' })

      // Combine with VIDEO type filter
      await wrapper.get('[data-testid="works-type-chip-video"]').trigger('click')
      await flushPromises()
      expect(worksQueries.at(-1)).toEqual({ page: 1, size: 20, type: 'VIDEO', sort: 'VIEWS' })

      // Typing a keyword debounces before querying
      const countBeforeType = worksQueries.length
      const searchInput = wrapper.get('[data-testid="works-search-input"]')
      ;(searchInput.element as HTMLInputElement).value = '星空'
      await searchInput.trigger('input')
      expect(worksQueries.length).toBe(countBeforeType)

      vi.advanceTimersByTime(300)
      await flushPromises()
      expect(worksQueries.at(-1)).toEqual({ page: 1, size: 20, type: 'VIDEO', sort: 'VIEWS', keyword: '星空' })

      // Media type chip counts stay scoped to the creator's overall public catalog
      expect(wrapper.get('[data-testid="works-type-count-all"]').text()).toBe('4')
      expect(wrapper.get('[data-testid="works-type-count-video"]').text()).toBe('2')

      // Submitting via Enter queries immediately with LIKES sort + trimmed keyword
      await wrapper.get('[data-testid="works-sort-chip-likes"]').trigger('click')
      await flushPromises()
      expect(worksQueries.at(-1)).toEqual({ page: 1, size: 20, type: 'VIDEO', sort: 'LIKES', keyword: '星空' })

      works = []
      ;(searchInput.element as HTMLInputElement).value = '  不存在的作品  '
      await searchInput.trigger('input')
      await searchInput.trigger('keydown', { key: 'Enter' })
      await flushPromises()
      expect(worksQueries.at(-1)).toEqual({ page: 1, size: 20, type: 'VIDEO', sort: 'LIKES', keyword: '不存在的作品' })
      expect(wrapper.get('[data-testid="works-empty-filtered"]').text()).toContain('没有找到符合条件的作品')

      // Clear button clears the keyword immediately while keeping active type & sort
      works = [work('101', 'VIDEO', '星空旅途')]
      await wrapper.get('[data-testid="works-search-input-clear"]').trigger('click')
      await flushPromises()
      expect(worksQueries.at(-1)).toEqual({ page: 1, size: 20, type: 'VIDEO', sort: 'LIKES' })

      // Reset button on filtered empty state resets type, sort, and keyword back to defaults
      works = []
      ;(searchInput.element as HTMLInputElement).value = '无结果'
      await searchInput.trigger('input')
      await searchInput.trigger('keydown', { key: 'Enter' })
      await flushPromises()
      expect(wrapper.find('[data-testid="works-empty-filtered"]').exists()).toBe(true)

      works = [work('101', 'VIDEO', '星空旅途')]
      await wrapper.get('[data-testid="works-reset-filter"]').trigger('click')
      await flushPromises()
      expect(wrapper.get('[data-testid="works-type-chip-all"]').attributes('aria-pressed')).toBe('true')
      expect(wrapper.get('[data-testid="works-sort-chip-latest"]').attributes('aria-pressed')).toBe('true')
      expect(worksQueries.at(-1)).toEqual({ page: 1, size: 20, type: undefined })
    } finally {
      vi.useRealTimers()
    }
  })

  it('resets Works tab sort, type, and pending keyword search when switching profiles', async () => {
    vi.useFakeTimers()
    try {
      works = [work('101', 'VIDEO', '星空旅途')]
      const wrapper = await renderHome()

      await wrapper.get('[data-testid="works-sort-chip-likes"]').trigger('click')
      await flushPromises()
      const searchInput = wrapper.get('[data-testid="works-search-input"]')
      ;(searchInput.element as HTMLInputElement).value = '待取消关键词'
      await searchInput.trigger('input')

      // Switch session/profile before debounce fires -> resets all works filters and cancels debounce
      SESSION_KEY.value = 'switched-viewer'
      await flushPromises()
      vi.advanceTimersByTime(400)
      await flushPromises()

      expect(wrapper.get('[data-testid="works-sort-chip-latest"]').attributes('aria-pressed')).toBe('true')
      expect(wrapper.get('[data-testid="works-type-chip-all"]').attributes('aria-pressed')).toBe('true')
      expect(worksQueries.at(-1)).toEqual({ page: 1, size: 20, type: undefined })
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('user home comments', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    VIEWER.value = null
    stubFetch()
  })

  it('links a comment to its article, and leaves it unlinked when the type has no route', async () => {
    // 这里曾经点不进原文：`:is="... ? 'NuxtLink' : 'div'"` 传的是名字字符串，
    // 本应用没有全局注册组件，解析不到就渲染成没有 href 的 <NuxtLink> 元素
    const wrapper = await renderHome({ tab: 'comments' })

    // 两条评论都渲染，但只有解析得出路由的那条带锚点
    expect(wrapper.findAll('[data-testid="user-comment-item"]')).toHaveLength(2)
    const links = wrapper.findAll('[data-testid="user-comment-link"]')
    expect(links).toHaveLength(1)
    expect(links[0]?.attributes('href')).toContain('/video/955')
    expect(wrapper.get('[data-testid="user-comment-item"]').text()).toContain('视频')
    expect(wrapper.get('[data-testid="user-comment-item"]').text()).toContain('某视频')
    expect(wrapper.text()).toContain('这条跳不了')
  })

  it('renders speaker context, reply target in header, comment likes and work metadata without extra quote block', async () => {
    userComments = [
      {
        id: '21',
        content: '你好',
        articleType: 'GAME',
        articleId: '401',
        articleTitle: '【Minecraft存档】EQAD服务器创造世界存档',
        articleCover: null,
        articleSummary: '完整复刻小马谷与中心城主城区的创造模式世界存档。',
        articleAuthorName: '红石工坊',
        likeCount: 6,
        replyToUser: '水银',
        replyExcerpt: '欢迎来存档服参观，出生点在火车站旁边～',
        createTime: '2026-02-07T00:00:00Z'
      }
    ]
    const wrapper = await renderHome({ tab: 'comments' })
    const cardText = wrapper.get('[data-testid="user-comment-item"]').text()

    expect(cardText).toContain('阿绫')
    expect(cardText).toContain('@水银')
    expect(cardText).not.toContain('欢迎来存档服参观')
    expect(cardText).toContain('@红石工坊')
    expect(cardText).toContain('完整复刻小马谷与中心城主城区的创造模式世界存档')
    expect(cardText).toContain('6')
  })
})

describe('user home posts', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    VIEWER.value = { id: '7' }
    stubFetch()
  })

  function topic(id: string, authorName: string) {
    return {
      id,
      boardSlug: 'general',
      boardName: '综合讨论',
      type: 'DISCUSSION',
      status: 'PUBLISHED',
      solved: false,
      title: '关于新专辑的混音笔记',
      excerpt: '这次尝试把弦乐声部往后退了一点，给人声留出更自然的空间。',
      coverImage: '',
      author: { id: '99', displayName: authorName, avatarUrl: '' },
      labels: [{ id: '1', kind: 'TAG', name: '幕后分享' }],
      pinnedScope: 'NONE',
      featured: true,
      locked: false,
      viewCount: 128,
      replyCount: 14,
      favoriteCount: 6,
      scoreTotal: 5,
      lastReplyAt: '2026-09-02T00:00:00Z',
      createdAt: '2026-09-01T00:00:00Z'
    }
  }

  it('renders post cards with excerpt and metrics without repeating own author on posts tab, while showing author on favorite topics', async () => {
    userTopics = [topic('301', '阿绫')]
    favoriteTopics = [topic('302', '星尘画师')]

    const postsWrapper = await renderHome({ tab: 'posts' })
    const postCard = postsWrapper.get('[data-testid="user-topic-card"]')
    expect(postCard.text()).toContain('综合讨论')
    expect(postCard.text()).toContain('关于新专辑的混音笔记')
    expect(postCard.text()).toContain('这次尝试把弦乐声部往后退了一点')
    expect(postCard.text()).not.toContain('阿绫')

    const favWrapper = await renderHome({ tab: 'favorites', kind: 'topics' })
    expect(favWrapper.get('[data-testid="user-topic-card"]').text()).toContain('星尘画师')
  })
})

/**
 * 封禁账号与系统占位账号（承接老站游客评论的「历史访客」）没有公开主页：
 * 只留名字与头像，简介处换成说明，不给关注、私信、举报，也不展示内容栏目。
 */
describe('user home without a public profile', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    VIEWER.value = { id: '99' }
    stubFetch()
  })

  it.each(['BANNED', 'SYSTEM'])('shows a %s account only by name, without actions or tabs', async (value) => {
    standing = value
    const wrapper = await renderHome({ tab: 'posts' })

    expect(wrapper.get('[data-testid="profile-hero-stub"]').attributes('data-empty-bio-key'))
      .toBe(`userHome.restricted.${value.toLowerCase()}`)
    expect(wrapper.find('[data-testid="user-home-follow"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="user-home-report"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="user-home-content"]').exists()).toBe(false)
  })

  it('keeps the actions and tabs for an active account', async () => {
    standing = 'ACTIVE'
    const wrapper = await renderHome()

    expect(wrapper.get('[data-testid="profile-hero-stub"]').attributes('data-empty-bio-key')).toBeUndefined()
    expect(wrapper.find('[data-testid="user-home-follow"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="user-home-content"]').exists()).toBe(true)
  })
})

describe('user home favourites', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    VIEWER.value = null
    stubFetch()
  })

  it('shows only the public article favourites to a visitor', async () => {
    VIEWER.value = { id: '99' }
    const wrapper = await renderHome({ tab: 'favorites' })

    expect(wrapper.find('[data-testid="user-home-favorite-kinds"]').exists()).toBe(false)
    expect(hits['/api/v1/collections/users/7/articles']).toBe(1)
    expect(hits['/api/v1/forum/topics/favorites']).toBeUndefined()
    expect(hits['/api/v1/commerce/favorites']).toBeUndefined()
  })

  it('does not present a private favorite count or a construction placeholder to visitors', async () => {
    VIEWER.value = { id: '99' }
    const wrapper = await renderHome({ tab: 'favorites' })

    expect(wrapper.get('[data-testid="user-home-tab-favorites"]').text()).toBe('收藏')
    expect(wrapper.get('[data-testid="empty-state"]').text()).toContain('这位用户还没有公开的作品收藏')
    expect(wrapper.text()).not.toContain('暂无可展示的内容')
  })

  it('offers the three groups on your own page and badges them as a total', async () => {
    VIEWER.value = { id: '7' }
    const wrapper = await renderHome({ tab: 'favorites' })

    expect(wrapper.find('[data-testid="user-home-favorite-kinds"]').exists()).toBe(true)
    // 3 作品 + 4 帖子 + 2 商品，与账户中心那格同一个口径
    expect(wrapper.get('[data-testid="user-home-tab-favorites"]').text()).toContain('9')
  })

  it('loads the favourited products when the URL asks for that group', async () => {
    VIEWER.value = { id: '7' }
    await renderHome({ tab: 'favorites', kind: 'products' })

    expect(hits['/api/v1/commerce/favorites']).toBe(1)
    // 而不是先按 articles 取一轮再改主意：profile 没回来之前 isSelf 还是 false，
    // URL 上的 kind 此刻不作数，照它去取就是一次注定被丢弃的请求
    expect(hits['/api/v1/collections/users/7/articles']).toBeUndefined()
  })

  it('ignores a favourite group in the URL when the page is not yours', async () => {
    // 分组只是前端开关，真正拦住的是后端——这里确认前端不会去敲那两个私有端点
    VIEWER.value = { id: '99' }
    await renderHome({ tab: 'favorites', kind: 'products' })

    expect(hits['/api/v1/commerce/favorites']).toBeUndefined()
    expect(hits['/api/v1/collections/users/7/articles']).toBe(1)
  })

  it('filters favorites by collectionId when a folder query is present and allows owner visibility toggle and deletion', async () => {
    VIEWER.value = { id: '7' }
    userCollectionFolders = [
      { id: '101', name: '默认收藏夹', description: null, visibility: 'PUBLIC', isDefault: true, itemCount: 2, createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z' },
      { id: '102', name: '私密画集', description: '画风参考', visibility: 'PRIVATE', isDefault: false, itemCount: 1, createdAt: '2026-09-02T00:00:00Z', updatedAt: '2026-09-02T00:00:00Z' }
    ]

    const wrapper = await renderHome({ tab: 'favorites', folder: '102' })
    expect(hits['/api/v1/users/7/collections']).toBe(1)
    expect(favoriteQueries.at(-1)).toMatchObject({ collectionId: '102' })
    expect(wrapper.find('[data-testid="collection-folder-bar"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="collection-folder-header"]').text()).toContain('私密画集')

    // Toggle visibility on folder 102 from PRIVATE -> PUBLIC
    expect(wrapper.findAllComponents(ConfirmDialog)).toHaveLength(0)
    await wrapper.get('[data-testid="collection-folder-toggle-visibility"]').trigger('click')
    await flushPromises()
    expect(collectionMutations).toContainEqual({
      url: '/api/v1/collections/102',
      method: 'PATCH',
      body: { visibility: 'PUBLIC' }
    })

    // Triggering folder delete mounts the delete ConfirmDialog and keeps it latched after closing
    await wrapper.get('[data-testid="collection-folder-delete-btn"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAllComponents(ConfirmDialog)).toHaveLength(1)
    expect(wrapper.get('[data-testid="collection-folder-delete-confirm"]').text()).toContain('私密画集')
    await wrapper.get('[data-testid="collection-folder-delete-confirm-submit"]').trigger('click')
    await flushPromises()
    expect(collectionMutations).toContainEqual({
      url: '/api/v1/collections/102',
      method: 'DELETE'
    })
    expect(wrapper.find('[data-testid="collection-folder-delete-confirm"]').exists()).toBe(false)
    expect(wrapper.findAllComponents(ConfirmDialog)).toHaveLength(1)

    // Selecting another folder writes ?folder= into the URL
    const router = useRouter()
    await wrapper.get('[data-testid="collection-folder-pill-101"]').trigger('click')
    expect(router.replace).toHaveBeenCalledWith({ query: { tab: 'favorites', folder: '101' } })
  })

  it('shows only public folders to visitors without management controls', async () => {
    VIEWER.value = { id: '99' }
    userCollectionFolders = [
      { id: '101', name: '公开音乐夹', description: '分享给访客', visibility: 'PUBLIC', isDefault: false, itemCount: 3, createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z' }
    ]

    const wrapper = await renderHome({ tab: 'favorites', folder: '101' })
    expect(wrapper.find('[data-testid="collection-folder-pill-101"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="collection-folder-create-btn"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="collection-folder-toggle-visibility"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="collection-folder-delete-btn"]').exists()).toBe(false)
    expect(favoriteQueries.at(-1)).toMatchObject({ collectionId: '101' })
  })

  it('filters collections by media type and keyword and resets pagination to page 1', async () => {
    VIEWER.value = { id: '7' }
    SESSION_KEY.value = 'user-7'
    userCollectionFolders = [
      { id: '101', name: '默认收藏夹', description: null, visibility: 'PUBLIC', isDefault: true, itemCount: 25, createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z' }
    ]
    favoriteArticles = [
      {
        id: '501', authorId: '7', type: 'VIDEO', title: '星空旅途 PV', summary: null, rating: 'GENERAL',
        authorNickname: '阿绫', authorAvatar: null, tags: ['动画'], viewCount: 10, likeCount: 2,
        createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z', coverUrl: null
      }
    ]
    favoriteTotalPages = 2

    const wrapper = await renderHome({ tab: 'favorites', folder: '101' })
    expect(favoriteQueries.at(-1)).toMatchObject({ page: 1, collectionId: '101' })

    // Load page 2 first
    await wrapper.get('[data-testid="user-home-load-more"]').trigger('click')
    await flushPromises()
    expect(favoriteQueries.at(-1)).toMatchObject({ page: 2, collectionId: '101' })

    // Select VIDEO type chip -> resets to page 1 with type=VIDEO
    await wrapper.get('[data-testid="collection-type-chip-video"]').trigger('click')
    await flushPromises()
    expect(favoriteQueries.at(-1)).toMatchObject({ page: 1, collectionId: '101', type: 'VIDEO' })

    // Submit keyword search -> resets to page 1 with type=VIDEO and keyword
    const searchField = wrapper.get('[data-testid="collection-search-input"]')
    ;(searchField.element as HTMLInputElement).value = '星空'
    await searchField.trigger('input')
    await searchField.trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(favoriteQueries.at(-1)).toMatchObject({ page: 1, collectionId: '101', type: 'VIDEO', keyword: '星空' })

    // Empty filtered result shows filtered empty state and reset button
    favoriteArticles = []
    await wrapper.get('[data-testid="collection-type-chip-music"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="collection-empty-filtered"]').exists()).toBe(true)

    await wrapper.get('[data-testid="collection-reset-filters"]').trigger('click')
    await flushPromises()
    expect(favoriteQueries.at(-1)).toEqual({ page: 1, size: 20, collectionId: '101' })
  })

  it('allows owner to remove and move collection items via per-card overflow menu with toast feedback', async () => {
    VIEWER.value = { id: '7' }
    SESSION_KEY.value = 'user-7'
    userCollectionFolders = [
      { id: '101', name: '默认收藏夹', description: null, visibility: 'PUBLIC', isDefault: true, itemCount: 2, createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z' },
      { id: '102', name: '音乐精选', description: null, visibility: 'PRIVATE', isDefault: false, itemCount: 1, createdAt: '2026-09-02T00:00:00Z', updatedAt: '2026-09-02T00:00:00Z' }
    ]
    favoriteArticles = [
      {
        id: '601', authorId: '8', type: 'MUSIC', title: '夜曲', summary: null, rating: 'GENERAL',
        authorNickname: '乐师', authorAvatar: null, tags: ['钢琴'], viewCount: 20, likeCount: 5,
        createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z', coverUrl: null
      },
      {
        id: '602', authorId: '8', type: 'GALLERY', title: '晨光插画', summary: null, rating: 'GENERAL',
        authorNickname: '画师', authorAvatar: null, tags: ['插画'], viewCount: 30, likeCount: 8,
        createdAt: '2026-09-02T00:00:00Z', updatedAt: '2026-09-02T00:00:00Z', coverUrl: null
      }
    ]

    const wrapper = await renderHome({ tab: 'favorites', folder: '101' })
    expect(wrapper.find('[data-testid="collection-card-menu-601"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="collection-card-menu-602"]').exists()).toBe(true)

    // Remove item 601 from folder 101
    await wrapper.get('[data-testid="collection-card-menu-601"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="collection-card-menu-601-item-remove"]').trigger('click')
    await flushPromises()

    expect(collectionMutations).toContainEqual({
      url: '/api/v1/collections/101/articles/601',
      method: 'DELETE'
    })
    expect(wrapper.find('[data-testid="collection-article-card-601"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="collection-article-card-602"]').exists()).toBe(true)
    expect(useToast().toasts.value.some(toast => toast.color === 'success' && (toast.description ?? '').includes('默认收藏夹'))).toBe(true)

    // Move item 602 from folder 101 to folder 102
    await wrapper.get('[data-testid="collection-card-menu-602"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="collection-card-menu-602-item-move"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-testid="collection-move-dialog"]').exists()).toBe(true)
    // Source folder 101 is excluded from destination options
    expect(wrapper.find('[data-testid="collection-move-target-101"]').exists()).toBe(false)
    await wrapper.get('[data-testid="collection-move-target-102"]').trigger('click')
    await flushPromises()

    expect(collectionMutations).toContainEqual({
      url: '/api/v1/collections/102/articles/602',
      method: 'PUT'
    })
    expect(collectionMutations).toContainEqual({
      url: '/api/v1/collections/101/articles/602',
      method: 'DELETE'
    })
    expect(wrapper.find('[data-testid="collection-article-card-602"]').exists()).toBe(false)
    expect(useToast().toasts.value.some(toast => toast.color === 'success' && (toast.description ?? '').includes('音乐精选'))).toBe(true)
  })

  it('shows error toast and preserves card when remove action fails, and hides card menu for visitors', async () => {
    VIEWER.value = { id: '7' }
    SESSION_KEY.value = 'user-7'
    userCollectionFolders = [
      { id: '101', name: '默认收藏夹', description: null, visibility: 'PUBLIC', isDefault: true, itemCount: 1, createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z' }
    ]
    favoriteArticles = [
      {
        id: '701', authorId: '8', type: 'GAME', title: '像素冒险', summary: null, rating: 'GENERAL',
        authorNickname: '作者', authorAvatar: null, tags: ['独立游戏'], viewCount: 10, likeCount: 1,
        createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z', coverUrl: null
      }
    ]
    failCollectionMutation = true

    const ownerWrapper = await renderHome({ tab: 'favorites', folder: '101' })
    await ownerWrapper.get('[data-testid="collection-card-menu-701"]').trigger('click')
    await flushPromises()
    await ownerWrapper.get('[data-testid="collection-card-menu-701-item-remove"]').trigger('click')
    await flushPromises()

    expect(ownerWrapper.find('[data-testid="collection-article-card-701"]').exists()).toBe(true)
    expect(useToast().toasts.value.some(toast => toast.color === 'error')).toBe(true)

    // Visitor viewing public favorites does not see owner card overflow menu
    VIEWER.value = { id: '99' }
    SESSION_KEY.value = 'user-99'
    const visitorWrapper = await renderHome({ tab: 'favorites', folder: '101' })
    expect(visitorWrapper.find('[data-testid="collection-card-menu-701"]').exists()).toBe(false)
  })
})

describe('user home follow button', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    VIEWER.value = { id: '1' }
    stubFetch()
  })

  it('asks for the state shown on the button instead of flipping it on the server', async () => {
    const wrapper = await renderHome()
    const button = () => wrapper.get('[data-testid="user-home-follow"]')
    expect(button().attributes('aria-pressed')).toBe('false')

    await button().trigger('click')
    await flushPromises()
    expect(followRequests).toEqual(['PUT'])
    expect(button().attributes('aria-pressed')).toBe('true')

    await button().trigger('click')
    await flushPromises()
    expect(followRequests).toEqual(['PUT', 'DELETE'])
    expect(button().attributes('aria-pressed')).toBe('false')
  })

  it('puts the button back when following fails', async () => {
    const wrapper = await renderHome()
    failFollow = true

    await wrapper.get('[data-testid="user-home-follow"]').trigger('click')
    await flushPromises()

    expect(followRequests).toEqual(['PUT'])
    expect(wrapper.get('[data-testid="user-home-follow"]').attributes('aria-pressed')).toBe('false')
  })

  it('handles HTTP 403 user.follow_blocked cleanly and rolls back follow state', async () => {
    const wrapper = await renderHome()
    followError = {
      status: 403,
      data: {
        type: 'about:blank',
        title: 'Forbidden',
        status: 403,
        code: 'user.follow_blocked',
        detail: '已屏蔽或被对方屏蔽，无法关注'
      }
    }

    await wrapper.get('[data-testid="user-home-follow"]').trigger('click')
    await flushPromises()

    expect(followRequests).toEqual(['PUT'])
    expect(wrapper.get('[data-testid="user-home-follow"]').attributes('aria-pressed')).toBe('false')
    expect(useToast().toasts.value.some(toast => toast.color === 'error' && toast.title.includes('已屏蔽或被对方屏蔽'))).toBe(true)
  })
})

describe('user home block and unblock', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    IS_AUTHENTICATED.value = true
    VIEWER.value = { id: '99' }
    SESSION_KEY.value = 'user-99'
    stubFetch()
  })

  it('hides the block button on own profile and skips block status lookup', async () => {
    VIEWER.value = { id: '7' }
    SESSION_KEY.value = 'user-7'
    const wrapper = await renderHome()

    expect(wrapper.find('[data-testid="user-home-block"]').exists()).toBe(false)
    expect(blockRequests).toEqual([])
  })

  it('hides the block button when logged out and skips block status lookup', async () => {
    IS_AUTHENTICATED.value = false
    VIEWER.value = null
    SESSION_KEY.value = 'guest'
    const wrapper = await renderHome()

    expect(wrapper.find('[data-testid="user-home-block"]').exists()).toBe(false)
    expect(blockRequests).toEqual([])
  })

  it('loads initial blocked state and hides the follow button when already blocked', async () => {
    initialBlocked = true
    const wrapper = await renderHome()

    expect(blockRequests).toEqual(['GET'])
    expect(wrapper.get('[data-testid="user-home-block"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-testid="user-home-block"]').text()).toContain('解除屏蔽')
    expect(wrapper.find('[data-testid="user-home-follow"]').exists()).toBe(false)
  })

  it('confirms before blocking, clears local follow state and follower count on confirm, and supports unblocking', async () => {
    initialFollowed = true
    const wrapper = await renderHome()

    expect(blockRequests).toEqual(['GET'])
    expect(wrapper.findAllComponents(ConfirmDialog)).toHaveLength(0)
    expect(wrapper.get('[data-testid="user-home-follow"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-testid="user-home-tab-followers"]').text()).toContain('5')
    expect(wrapper.get('[data-testid="user-home-block"]').attributes('aria-pressed')).toBe('false')

    // Click block -> opens confirmation dialog without sending PUT yet
    await wrapper.get('[data-testid="user-home-block"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAllComponents(ConfirmDialog)).toHaveLength(1)
    const dialog = wrapper.get('[data-testid="user-home-block-confirm"]')
    expect(dialog.text()).toContain('阿绫')
    expect(dialog.text()).toContain('关注')
    expect(dialog.text()).toContain('评论')
    expect(dialog.text()).toContain('提及')
    expect(dialog.text()).toContain('私信')
    expect(blockRequests).toEqual(['GET'])

    // Confirm block -> sends PUT, clears follow state & decrements follower count, hides Follow button
    await wrapper.get('[data-testid="user-home-block-confirm-submit"]').trigger('click')
    await flushPromises()

    expect(blockRequests).toEqual(['GET', 'PUT'])
    expect(wrapper.get('[data-testid="user-home-block"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-testid="user-home-block"]').text()).toContain('解除屏蔽')
    expect(wrapper.find('[data-testid="user-home-follow"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="user-home-tab-followers"]').text()).toContain('4')
    expect(wrapper.find('[data-testid="user-home-block-confirm"]').exists()).toBe(false)
    // ConfirmDialog remains mounted once latched so close transitions stay intact
    expect(wrapper.findAllComponents(ConfirmDialog)).toHaveLength(1)

    // Unblock -> sends DELETE, restores Follow button in unfollowed state
    await wrapper.get('[data-testid="user-home-block"]').trigger('click')
    await flushPromises()

    expect(blockRequests).toEqual(['GET', 'PUT', 'DELETE'])
    expect(wrapper.get('[data-testid="user-home-block"]').attributes('aria-pressed')).toBe('false')
    expect(wrapper.find('[data-testid="user-home-follow"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="user-home-follow"]').attributes('aria-pressed')).toBe('false')
  })
})

describe('user home storefront CTA', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    IS_AUTHENTICATED.value = true
    VIEWER.value = { id: '99' }
    SESSION_KEY.value = 'user-99'
    stubFetch()
  })

  it('renders a Visit Shop link pointing to /market/shops/{merchantId} when profile.storefront is present', async () => {
    profileStorefront = {
      merchantId: '508',
      shopName: '星光周边工坊',
      activeProductCount: 14
    }
    const wrapper = await renderHome()

    const cta = wrapper.get('[data-testid="user-home-storefront"]')
    expect(cta.attributes('href')).toBe('/market/shops/508')
    expect(cta.text()).toContain('逛店铺')
    expect(cta.get('[data-testid="user-home-storefront-name"]').text()).toContain('星光周边工坊')
    expect(cta.get('[data-testid="user-home-storefront-count"]').text()).toBe('14')
  })

  it('renders the Visit Shop CTA without a count badge when activeProductCount is 0', async () => {
    profileStorefront = {
      merchantId: '509',
      shopName: '新品筹备店',
      activeProductCount: 0
    }
    const wrapper = await renderHome()

    const cta = wrapper.get('[data-testid="user-home-storefront"]')
    expect(cta.attributes('href')).toBe('/market/shops/509')
    expect(cta.find('[data-testid="user-home-storefront-count"]').exists()).toBe(false)
  })

  it('hides the storefront CTA when profile.storefront is null or omitted', async () => {
    profileStorefront = undefined
    const omittedWrapper = await renderHome()
    expect(omittedWrapper.find('[data-testid="user-home-storefront"]').exists()).toBe(false)

    profileStorefront = null
    const nullWrapper = await renderHome()
    expect(nullWrapper.find('[data-testid="user-home-storefront"]').exists()).toBe(false)
  })

  it('hides the storefront CTA on restricted accounts even if storefront data is present', async () => {
    standing = 'BANNED'
    profileStorefront = {
      merchantId: '510',
      shopName: '已封禁店铺',
      activeProductCount: 3
    }
    const wrapper = await renderHome()
    expect(wrapper.find('[data-testid="user-home-storefront"]').exists()).toBe(false)
  })
})

describe('user home tab load error and retry', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    VIEWER.value = null
    stubFetch()
  })

  function work(id: string, type: string, title: string) {
    return {
      id, authorId: '7', authorNickname: '阿绫', authorAvatar: null, title, summary: null, coverUrl: null,
      type, rating: 'GENERAL', tags: [], viewCount: 1, likeCount: 0,
      createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z'
    }
  }

  function topic(id: string, title: string) {
    return {
      id,
      boardSlug: 'general',
      boardName: '综合讨论',
      type: 'DISCUSSION',
      status: 'PUBLISHED',
      solved: false,
      title,
      excerpt: '动态正文摘要',
      coverImage: '',
      author: { id: '7', displayName: '阿绫', avatarUrl: '' },
      labels: [],
      pinnedScope: 'NONE',
      featured: false,
      locked: false,
      viewCount: 12,
      replyCount: 1,
      favoriteCount: 0,
      scoreTotal: 0,
      lastReplyAt: '2026-09-02T00:00:00Z',
      createdAt: '2026-09-01T00:00:00Z'
    }
  }

  it('renders LoadErrorState when a profile tab fails to load and retries on click', async () => {
    postsError = new Error('network error')
    const wrapper = await renderHome({ tab: 'posts' })

    const errorPanel = wrapper.get('[data-testid="user-tab-error"]')
    expect(errorPanel.text()).toContain('帖子加载失败')
    expect(wrapper.find('[data-testid="user-home-topics-grid"]').exists()).toBe(false)

    const hitsBeforeRetry = hits['/api/v1/forum/users/7/topics'] ?? 0
    postsError = null
    userTopics = [topic('401', '重试后加载成功的动态')]
    await wrapper.get('[data-testid="user-tab-retry"]').trigger('click')
    await flushPromises()
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(hits['/api/v1/forum/users/7/topics']).toBe(hitsBeforeRetry + 1)
    expect(wrapper.find('[data-testid="user-tab-error"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="user-home-topics-grid"]').text()).toContain('重试后加载成功的动态')
  })

  it('renders LoadErrorState when switching Works filter fails and retries with the active filter', async () => {
    works = [work('101', 'VIDEO', '初始视频')]
    const wrapper = await renderHome()
    expect(wrapper.findAll('[data-testid="mixed-content-card"]')).toHaveLength(1)

    worksError = new Error('network error')
    await wrapper.get('[data-testid="works-type-chip-video"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="user-tab-error"]').text()).toContain('用户作品加载失败')
    expect(wrapper.find('[data-testid="user-home-content-masonry"]').exists()).toBe(false)

    worksError = null
    works = [work('202', 'VIDEO', '重试后的视频')]
    await wrapper.get('[data-testid="user-tab-retry"]').trigger('click')
    await flushPromises()

    expect(worksQueries.at(-1)).toEqual({ page: 1, size: 20, type: 'VIDEO' })
    expect(wrapper.find('[data-testid="user-tab-error"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="user-home-content-masonry"]').text()).toContain('重试后的视频')
  })

  it('renders LoadErrorState when a favorites folder fails to load and retries with the active folder', async () => {
    VIEWER.value = { id: '7' }
    userCollectionFolders = [
      { id: '101', name: '默认收藏夹', description: null, visibility: 'PUBLIC', isDefault: true, itemCount: 1, createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z' }
    ]
    favoritesError = new Error('network error')

    const wrapper = await renderHome({ tab: 'favorites', folder: '101' })
    expect(wrapper.get('[data-testid="user-tab-error"]').text()).toContain('用户收藏加载失败')

    favoritesError = null
    favoriteArticles = [work('301', 'VIDEO', '收藏的视频')]
    await wrapper.get('[data-testid="user-tab-retry"]').trigger('click')
    await flushPromises()
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(favoriteQueries.at(-1)).toMatchObject({ page: 1, collectionId: '101' })
    expect(wrapper.find('[data-testid="user-tab-error"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="user-home-content-masonry"]').text()).toContain('收藏的视频')
  })

  it('preserves displayed items and shows a compact inline retry prompt when load more fails', async () => {
    works = [work('101', 'VIDEO', '第一页视频')]
    worksTotalPages = 2
    const wrapper = await renderHome()
    expect(wrapper.findAll('[data-testid="mixed-content-card"]')).toHaveLength(1)

    worksLoadMoreError = new Error('network error')
    await wrapper.get('[data-testid="user-home-load-more"]').trigger('click')
    await flushPromises()

    // Existing items stay visible and full-panel error is NOT shown
    expect(wrapper.find('[data-testid="user-tab-error"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="mixed-content-card"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="user-tab-load-more-error"]').text()).toContain('用户作品加载失败')

    worksLoadMoreError = null
    works = [work('102', 'VIDEO', '第二页视频')]
    await wrapper.get('[data-testid="user-tab-load-more-retry"]').trigger('click')
    await flushPromises()

    expect(worksQueries.at(-1)).toEqual({ page: 2, size: 20, type: undefined })
    expect(wrapper.find('[data-testid="user-tab-load-more-error"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="mixed-content-card"]')).toHaveLength(2)
    expect(wrapper.get('[data-testid="user-home-content-masonry"]').text()).toContain('第二页视频')
  })
})
