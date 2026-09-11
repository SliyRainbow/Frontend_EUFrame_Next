import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { resetNuxtImportMocks, useRouter } from '#imports'
import TopbarSearch from '../../../app/components/layout/TopbarSearch.vue'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' }
  }
}

const fetchSuggestionsMock = vi.hoisted(() => vi.fn(async (_keyword: string) => ['rain', 'rainbow']))

vi.mock('../../../app/composables/content/useSearch', async () => {
  const actual = await vi.importActual<typeof import('../../../app/composables/content/useSearch')>('../../../app/composables/content/useSearch')
  return {
    ...actual,
    useSearchSuggestions: (options: Parameters<typeof actual.useSearchSuggestions>[0] = {}) =>
      actual.useSearchSuggestions({ ...options, fetchSuggestionsImpl: fetchSuggestionsMock, debounceMs: 50 })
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
    fetchSuggestionsMock.mockReset()
    fetchSuggestionsMock.mockResolvedValue(['rain', 'rainbow'])
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('opens suggestion panel after typing', async () => {
    const wrapper = mount(TopbarSearch, { global })
    const input = wrapper.get('[data-testid="topbar-search"]')

    await input.setValue('rai')
    await flushSuggestions(wrapper)

    expect(fetchSuggestionsMock).toHaveBeenCalledWith('rai', expect.anything())
    const panel = wrapper.get('[data-testid="topbar-search-suggestions"]')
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

  describe('admin (settings) mode', () => {
    it('uses the admin placeholder and lists core pages plus all settings on focus', async () => {
      const wrapper = mount(TopbarSearch, { props: { admin: true }, global })
      const input = wrapper.get('[data-testid="topbar-search"]')

      expect(input.attributes('placeholder')).toBe('搜索设置项...')

      await input.trigger('focus')
      await nextTick()

      const panel = wrapper.get('[data-testid="topbar-search-suggestions"]')
      expect(panel.findAll('md-list-item')).toHaveLength(19)
      expect(panel.text()).toContain('仪表盘')
      expect(panel.text()).toContain('用户管理')
      expect(panel.text()).toContain('内容审核')
      expect(panel.text()).toContain('内容分类')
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
      expect(fetchSuggestionsMock).not.toHaveBeenCalled()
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
})
