import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import TopbarSearch from '../../../app/components/layout/TopbarSearch.vue'
import { adminNavigationGroups, adminNavigationPages } from '../../../app/config/adminNavigation'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' }
  }
}

/**
 * 打桩打在两个接口模块上，而不是覆盖 useSearchSuggestions 的 fetchSuggestionsImpl——
 * 组件自己要决定"现在该问内容还是该问商品"，把 impl 整个换掉就永远测不到这个分派。
 * 对 useSearchSuggestions 只做一件事：把防抖缩短到 50ms。
 */
const contentSuggestMock = vi.hoisted(() => vi.fn(async (_keyword: string) => ['rain', 'rainbow']))
const mallSuggestMock = vi.hoisted(() => vi.fn(async (_keyword: string) => ['小皮手办', '小皮抱枕']))

vi.mock('../../../app/features/search/api/search', async () => {
  const actual = await vi.importActual<typeof import('../../../app/features/search/api/search')>('../../../app/features/search/api/search')
  return { ...actual, fetchSuggestions: contentSuggestMock }
})
vi.mock('../../../app/features/commerce/api/storefront', async () => {
  const actual = await vi.importActual<typeof import('../../../app/features/commerce/api/storefront')>('../../../app/features/commerce/api/storefront')
  return { ...actual, fetchStorefrontSuggestions: mallSuggestMock }
})

vi.mock('../../../app/composables/content/useSearch', async () => {
  const actual = await vi.importActual<typeof import('../../../app/composables/content/useSearch')>('../../../app/composables/content/useSearch')
  return {
    ...actual,
    useSearchSuggestions: (options: Parameters<typeof actual.useSearchSuggestions>[0] = {}) =>
      actual.useSearchSuggestions({ ...options, debounceMs: 50 })
  }
})

async function flushSuggestions(wrapper: ReturnType<typeof mount>) {
  await vi.advanceTimersByTimeAsync(60)
  await Promise.resolve()
  await Promise.resolve()
  await nextTick()
  await wrapper.vm.$nextTick()
}

describe('TopbarSearch', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    resetNuxtImportMocks()
    contentSuggestMock.mockReset()
    contentSuggestMock.mockResolvedValue(['rain', 'rainbow'])
    mallSuggestMock.mockReset()
    mallSuggestMock.mockResolvedValue(['小皮手办', '小皮抱枕'])
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('opens suggestion panel after typing', async () => {
    const wrapper = mount(TopbarSearch, { global })
    const input = wrapper.get('[data-testid="topbar-search"]')

    await input.setValue('rai')
    await flushSuggestions(wrapper)

    expect(contentSuggestMock).toHaveBeenCalledWith('rai', expect.anything())
    const panel = wrapper.get('[data-testid="topbar-search-suggestions"]')
    expect(input.classes()).toEqual(expect.arrayContaining(['rounded-t-[20px]', 'rounded-b-none']))
    expect(wrapper.get('[data-testid="topbar-search-dock"]').classes()).toEqual(expect.arrayContaining(['top-full', 'rounded-b-[20px]']))
    // 第 0 项是输入词本身（"查看全部"行为），后面跟着 backend 返回的两条
    expect(panel.findAll('li')).toHaveLength(3)
    expect(wrapper.get('[data-testid="topbar-search-suggestion-1"]').text()).toContain('rain')
  })

  it('routes to /search when Enter is pressed', async () => {
    const wrapper = mount(TopbarSearch, { global })
    const router = useRouter()
    const input = wrapper.get('[data-testid="topbar-search"]')

    await input.setValue('hello')
    await input.trigger('keydown', { key: 'Enter' })

    expect(router.push).toHaveBeenCalledWith({ path: '/search', query: { q: 'hello' } })
  })

  it('navigates to a suggestion picked via mousedown', async () => {
    const wrapper = mount(TopbarSearch, { global })
    const router = useRouter()
    const input = wrapper.get('[data-testid="topbar-search"]')

    await input.setValue('ra')
    await flushSuggestions(wrapper)

    await wrapper.get('[data-testid="topbar-search-suggestion-1"]').trigger('mousedown')

    expect(router.push).toHaveBeenCalledWith({ path: '/search', query: { q: 'rain' } })
  })

  it('moves active suggestion with arrow keys', async () => {
    const wrapper = mount(TopbarSearch, { global })
    const input = wrapper.get('[data-testid="topbar-search"]')

    await input.setValue('ra')
    await flushSuggestions(wrapper)

    await input.trigger('keydown', { key: 'ArrowDown' })
    await input.trigger('keydown', { key: 'ArrowDown' })

    const second = wrapper.get('[data-testid="topbar-search-suggestion-1"]')
    expect(second.classes()).toEqual(expect.arrayContaining(['bg-blue-50']))
  })

  it('clears suggestions when keyword goes empty', async () => {
    const wrapper = mount(TopbarSearch, { global })
    const input = wrapper.get('[data-testid="topbar-search"]')

    await input.setValue('hi')
    await flushSuggestions(wrapper)
    expect(wrapper.find('[data-testid="topbar-search-suggestions"]').exists()).toBe(true)

    await input.setValue('')
    await nextTick()
    expect(wrapper.find('[data-testid="topbar-search-suggestions"]').exists()).toBe(false)
  })

  it('clears the query and suggestions with a labelled Material button and keeps input focus', async () => {
    const wrapper = mount(TopbarSearch, { global, attachTo: document.body })
    const input = wrapper.get<HTMLInputElement>('[data-testid="topbar-search"]')
    expect(wrapper.find('[data-testid="topbar-search-clear"]').exists()).toBe(false)
    await input.setValue('rain')
    await flushSuggestions(wrapper)

    const clear = wrapper.get('[data-testid="topbar-search-clear"]')
    expect(clear.element.tagName).toBe('MD-ICON-BUTTON')
    expect(clear.attributes('aria-label')).toBe('清空搜索')
    expect(clear.find('[name="i-mdi-close"]').exists()).toBe(true)
    await clear.trigger('click')
    await flushSuggestions(wrapper)

    expect(input.element.value).toBe('')
    expect(document.activeElement).toBe(input.element)
    expect(wrapper.find('[data-testid="topbar-search-suggestions"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="topbar-search-clear"]').exists()).toBe(false)
    expect(useRouter().push).not.toHaveBeenCalled()
  })

  describe('admin (settings) mode', () => {
    beforeEach(() => {
      useAuthSession().currentUser.value = { id: '1', username: 'admin', role: 'ADMIN' }
    })

    afterEach(() => {
      useAuthSession().currentUser.value = null
    })

    it('uses the admin placeholder and lists every page an administrator can open on focus', async () => {
      const wrapper = mount(TopbarSearch, { props: { admin: true }, global })
      const input = wrapper.get('[data-testid="topbar-search"]')

      expect(input.attributes('placeholder')).toBe('搜索设置项...')

      await input.trigger('focus')
      await nextTick()

      const panel = wrapper.get('[data-testid="topbar-search-suggestions"]')
      // 期望值从导航配置派生而非写死数字：写死会让「新增一个后台页面」无谓地挂掉这条用例，
      // 而它真正要证的是「侧栏里的每个页面（含收在二级菜单里的设置）都进了面板」。
      expect(panel.findAll('md-list-item')).toHaveLength(adminNavigationPages(adminNavigationGroups).length)
      expect(panel.text()).toContain('仪表盘')
      expect(panel.text()).toContain('用户管理')
      expect(panel.text()).toContain('内容审核')
      expect(panel.text()).toContain('内容分类')
      expect(panel.text()).toContain('评论管理')
      expect(panel.text()).toContain('论坛管理')
      expect(panel.text()).toContain('举报中心')
      expect(panel.text()).toContain('成长体系')
      expect(panel.text()).toContain('站点基础')
      expect(panel.text()).toContain('邮件')
      expect(panel.text()).toContain('第三方登录')
      expect(panel.text()).toContain('维护')
      const routes = panel.findAll('md-list-item').map((item) => item.text())
      expect(new Set(routes).size).toBe(routes.length)
      // 不应打后端联想接口
      expect(contentSuggestMock).not.toHaveBeenCalled()
    })

    it('only offers an editor the pages an editor can open', async () => {
      useAuthSession().currentUser.value = { id: '2', username: 'editor', role: 'EDITOR' }
      const wrapper = mount(TopbarSearch, { props: { admin: true }, global })
      const input = wrapper.get('[data-testid="topbar-search"]')

      await input.trigger('focus')
      await nextTick()

      const panel = wrapper.get('[data-testid="topbar-search-suggestions"]')
      expect(panel.text()).toContain('评论管理')
      expect(panel.text()).toContain('公告')
      expect(panel.text()).not.toContain('邮件')
      expect(panel.text()).not.toContain('成长体系')
      expect(panel.text()).not.toContain('商品处置')
    })

    it('filters sections by keyword and navigates to the route on pick', async () => {
      const wrapper = mount(TopbarSearch, { props: { admin: true }, global })
      const router = useRouter()
      const input = wrapper.get('[data-testid="topbar-search"]')

      ;(input.element as HTMLElement & { value: string }).value = '邮件'
      await input.trigger('input')
      await nextTick()

      const panel = wrapper.get('[data-testid="topbar-search-suggestions"]')
      expect(panel.findAll('md-list-item')).toHaveLength(1)

      await wrapper.get('[data-testid="topbar-search-suggestion-0"]').trigger('mousedown')

      expect(router.push).toHaveBeenCalledWith('/admin/system/mail')
    })

    it('clears the admin filter without activating a search result from the button keyboard event', async () => {
      const wrapper = mount(TopbarSearch, { props: { admin: true }, global })
      const input = wrapper.get('[data-testid="topbar-search"]')
      ;(input.element as HTMLElement & { value: string }).value = '邮件'
      await input.trigger('input')
      const clear = wrapper.get('[data-testid="topbar-search-clear"]')
      expect(clear.attributes('slot')).toBe('trailing-icon')
      await clear.trigger('keydown', { key: 'Enter' })
      await clear.trigger('click')

      expect(useRouter().push).not.toHaveBeenCalled()
      expect(wrapper.find('[data-testid="topbar-search-clear"]').exists()).toBe(false)
      expect(wrapper.get('[data-testid="topbar-search-suggestions"]').findAll('md-list-item'))
        .toHaveLength(adminNavigationPages(adminNavigationGroups).length)
    })

    it('finds QQ configuration from the complete settings catalog', async () => {
      const wrapper = mount(TopbarSearch, { props: { admin: true }, global })
      const router = useRouter()
      const input = wrapper.get('[data-testid="topbar-search"]')

      ;(input.element as HTMLElement & { value: string }).value = '第三方登录'
      await input.trigger('input')
      await nextTick()

      expect(wrapper.get('[data-testid="topbar-search-suggestions"]').findAll('md-list-item')).toHaveLength(1)
      await wrapper.get('[data-testid="topbar-search-suggestion-0"]').trigger('mousedown')
      expect(router.push).toHaveBeenCalledWith('/admin/system/third-party-login')
    })

    it('navigates to the first match when Enter is pressed', async () => {
      const wrapper = mount(TopbarSearch, { props: { admin: true }, global })
      const router = useRouter()
      const input = wrapper.get('[data-testid="topbar-search"]')

      ;(input.element as HTMLElement & { value: string }).value = '邮件'
      await input.trigger('input')
      await input.trigger('keydown', { key: 'Enter' })

      expect(router.push).toHaveBeenCalledWith('/admin/system/mail')
    })
  })

  // ------------------------------------------------------------------
  // 商城语境：在 /market 下这个框搜的是商品，商城页因此不再自带搜索框
  // ------------------------------------------------------------------

  it('asks the storefront for suggestions while inside the market', async () => {
    setMockRoute({ path: '/market' })
    const wrapper = mount(TopbarSearch, { global })

    await wrapper.get('[data-testid="topbar-search"]').setValue('小皮')
    await flushSuggestions(wrapper)

    expect(mallSuggestMock).toHaveBeenCalledWith('小皮', expect.anything())
    expect(contentSuggestMock).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="topbar-search-suggestion-1"]').text()).toContain('小皮手办')
  })

  it('stays on the content suggestions everywhere else', async () => {
    setMockRoute({ path: '/video' })
    const wrapper = mount(TopbarSearch, { global })

    await wrapper.get('[data-testid="topbar-search"]').setValue('rai')
    await flushSuggestions(wrapper)

    expect(contentSuggestMock).toHaveBeenCalledWith('rai', expect.anything())
    expect(mallSuggestMock).not.toHaveBeenCalled()
  })

  it('is not fooled by a path that merely starts with the same letters', async () => {
    setMockRoute({ path: '/marketing-stuff' })
    const wrapper = mount(TopbarSearch, { global })

    await wrapper.get('[data-testid="topbar-search"]').setValue('rai')
    await flushSuggestions(wrapper)

    expect(contentSuggestMock).toHaveBeenCalled()
    expect(mallSuggestMock).not.toHaveBeenCalled()
  })

  it('searches within the market instead of leaving for global search', async () => {
    setMockRoute({ path: '/market', query: { category: '7', sort: 'price_asc' } })
    const wrapper = mount(TopbarSearch, { global })
    const input = wrapper.get('[data-testid="topbar-search"]')

    await input.setValue('小皮')
    await input.trigger('keydown', { key: 'Enter' })

    // 在「挂件」类目下搜，是想在这个类目里搜，不是想从头搜一遍全站商品
    expect(useRouter().push).toHaveBeenCalledWith({
      path: '/market',
      query: { category: '7', sort: 'price_asc', keyword: '小皮' }
    })
  })

  it('tells the buyer what this box searches once they are in the market', () => {
    setMockRoute({ path: '/market/100' })
    const wrapper = mount(TopbarSearch, { global })

    expect(wrapper.get('[data-testid="topbar-search"]').attributes('placeholder'))
      .toBe('搜索商城里的商品...')
  })

  it('drops suggestions from the previous context when leaving the market', async () => {
    setMockRoute({ path: '/market' })
    const wrapper = mount(TopbarSearch, { global })
    await wrapper.get('[data-testid="topbar-search"]').setValue('小皮')
    await flushSuggestions(wrapper)
    expect(wrapper.find('[data-testid="topbar-search-suggestions"]').exists()).toBe(true)

    setMockRoute({ path: '/video' })
    await flushSuggestions(wrapper)

    // 商品名留在站内搜索的联想面板里，点下去只会搜出一片空。
    // 面板本身不消失——输入的原词始终作为"就搜这个"的第一条留着。
    const entries = wrapper.findAll('[data-testid^="topbar-search-suggestion-"]')
    expect(entries.map((entry) => entry.text())).toEqual(['小皮'])
  })
})
