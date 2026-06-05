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
})
