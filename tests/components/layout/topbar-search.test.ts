import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import AdminCommandPalette from '../../../app/components/layout/AdminCommandPalette.vue'
import TopbarSearch from '../../../app/components/layout/TopbarSearch.vue'
import { adminNavigationGroups, adminNavigationPages } from '../../../app/config/adminNavigation'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'
import { useMerchantWorkspace } from '../../../app/composables/commerce/useMerchantWorkspace'
import { searchHistoryStorageKey } from '../../../app/composables/search/useSearchHistory'
import type { TrendingTerm } from '../../../app/features/discovery/api/search'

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
const trendingTermsMock = vi.hoisted(() => vi.fn(async (_limit?: number): Promise<TrendingTerm[]> => []))
const mallSuggestMock = vi.hoisted(() => vi.fn(async (_keyword: string) => ['小皮手办', '小皮抱枕']))

vi.mock('../../../app/features/discovery/api/search', async () => {
  const actual = await vi.importActual<typeof import('../../../app/features/discovery/api/search')>('../../../app/features/discovery/api/search')
  return { ...actual, fetchSuggestions: contentSuggestMock, fetchTrendingTerms: trendingTermsMock }
})
vi.mock('../../../app/features/commerce/api/storefront', async () => {
  const actual = await vi.importActual<typeof import('../../../app/features/commerce/api/storefront')>('../../../app/features/commerce/api/storefront')
  return { ...actual, fetchStorefrontSuggestions: mallSuggestMock }
})

vi.mock('../../../app/composables/search/useSearch', async () => {
  const actual = await vi.importActual<typeof import('../../../app/composables/search/useSearch')>('../../../app/composables/search/useSearch')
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
    window.localStorage.clear()
    contentSuggestMock.mockReset()
    contentSuggestMock.mockResolvedValue(['rain', 'rainbow'])
    trendingTermsMock.mockReset()
    trendingTermsMock.mockResolvedValue([])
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

  describe('admin (command palette modal) mode', () => {
    const adminGlobal = {
      stubs: {
        ...global.stubs,
        Teleport: true
      }
    }

    beforeEach(() => {
      useAuthSession().currentUser.value = { id: '1', username: 'admin', role: 'ADMIN' }
    })

    afterEach(() => {
      useAuthSession().currentUser.value = null
    })

    it('renders a compact trigger button and opens a centered command palette dialog listing every accessible page', async () => {
      const wrapper = mount(AdminCommandPalette, { global: adminGlobal })
      const trigger = wrapper.get('[data-testid="admin-command-trigger"]')

      expect(trigger.text()).toContain('搜索页面或设置...')
      expect(wrapper.get('[data-testid="topbar-search-shortcut"]').text()).toBe('Ctrl K')
      expect(wrapper.find('[data-testid="admin-command-dialog"]').exists()).toBe(false)

      await trigger.trigger('click')
      await nextTick()

      expect(wrapper.get('[data-testid="admin-command-dialog"]').attributes('role')).toBe('dialog')
      const panel = wrapper.get('[data-testid="topbar-search-suggestions"]')
      const options = panel.findAll('[data-testid^="topbar-search-suggestion-"]')
      expect(options).toHaveLength(adminNavigationPages(adminNavigationGroups).length)
      expect(panel.text()).toContain('仪表盘')
      expect(panel.text()).not.toContain('审核中心')
      expect(panel.text()).toContain('作品管理')
      expect(panel.text()).toContain('帖子管理')
      expect(panel.text()).toContain('评论管理')
      expect(panel.text()).toContain('作品分类')
      expect(panel.text()).toContain('论坛版块')
      expect(panel.text()).toContain('用户管理')
      expect(panel.text()).toContain('版主申请')
      expect(panel.text()).toContain('举报中心')
      expect(panel.text()).toContain('成长体系')
      expect(panel.text()).toContain('站点基础')
      expect(panel.text()).toContain('邮件')
      expect(panel.text()).toContain('第三方登录')
      expect(panel.text()).toContain('维护')
      expect(contentSuggestMock).not.toHaveBeenCalled()
    })

    it('toggles the command palette floating modal via Ctrl+K and closes on Escape', async () => {
      const wrapper = mount(AdminCommandPalette, { global: adminGlobal })

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))
      await nextTick()
      expect(wrapper.find('[data-testid="admin-command-dialog"]').exists()).toBe(true)

      await wrapper.get('[data-testid="admin-command-input"]').trigger('keydown', { key: 'Escape' })
      await nextTick()
      expect(wrapper.find('[data-testid="admin-command-dialog"]').exists()).toBe(false)
      wrapper.unmount()
    })

    it('only offers an editor the pages an editor can open', async () => {
      useAuthSession().currentUser.value = { id: '2', username: 'editor', role: 'EDITOR' }
      const wrapper = mount(AdminCommandPalette, { global: adminGlobal })

      await wrapper.get('[data-testid="admin-command-trigger"]').trigger('click')
      await nextTick()

      const panel = wrapper.get('[data-testid="topbar-search-suggestions"]')
      expect(panel.text()).toContain('帖子管理')
      expect(panel.text()).toContain('评论管理')
      expect(panel.text()).toContain('论坛版块')
      expect(panel.text()).toContain('公告')
      expect(panel.text()).not.toContain('版主申请')
      expect(panel.text()).not.toContain('邮件')
      expect(panel.text()).not.toContain('成长体系')
      expect(panel.text()).not.toContain('商品管理')
      expect(panel.text()).not.toContain('系统设置')
    })

    it('filters sections by keyword or deep field label and navigates to the route on pick', async () => {
      const wrapper = mount(AdminCommandPalette, { global: adminGlobal })
      const router = useRouter()
      await wrapper.get('[data-testid="admin-command-trigger"]').trigger('click')
      await nextTick()

      const input = wrapper.get('[data-testid="admin-command-input"]')
      await input.setValue('SMTP')
      await nextTick()

      expect(wrapper.get('[data-testid="admin-command-matched-field"]').text()).toContain('SMTP')
      await wrapper.get('[data-testid="topbar-search-suggestion-0"]').trigger('mousedown')

      expect(router.push).toHaveBeenCalledWith('/admin/system/mail')
      expect(wrapper.find('[data-testid="admin-command-dialog"]').exists()).toBe(false)

      // 搜索「商品评价」直接匹配评论管理下的子分栏并跳转至 /admin/comments?scope=commerce
      await wrapper.get('[data-testid="admin-command-trigger"]').trigger('click')
      await nextTick()
      await wrapper.get('[data-testid="admin-command-input"]').setValue('商品评价')
      await nextTick()
      expect(wrapper.get('[data-testid="admin-command-matched-field"]').text()).toContain('商品评价')
      await wrapper.get('[data-testid="topbar-search-suggestion-0"]').trigger('mousedown')
      expect(router.push).toHaveBeenLastCalledWith('/admin/comments?scope=commerce')
    })

    it('clears the admin filter without activating a search result from the button keyboard event', async () => {
      const wrapper = mount(AdminCommandPalette, { global: adminGlobal })
      await wrapper.get('[data-testid="admin-command-trigger"]').trigger('click')
      await nextTick()

      const input = wrapper.get('[data-testid="admin-command-input"]')
      await input.setValue('邮件')
      await nextTick()

      const clear = wrapper.get('[data-testid="topbar-search-clear"]')
      await clear.trigger('keydown', { key: 'Enter' })
      await clear.trigger('click')
      await nextTick()

      expect(useRouter().push).not.toHaveBeenCalled()
      expect(wrapper.find('[data-testid="topbar-search-clear"]').exists()).toBe(false)
      expect(wrapper.get('[data-testid="topbar-search-suggestions"]').findAll('[data-testid^="topbar-search-suggestion-"]'))
        .toHaveLength(adminNavigationPages(adminNavigationGroups).length)
    })

    it('finds QQ configuration from the complete settings catalog', async () => {
      const wrapper = mount(AdminCommandPalette, { global: adminGlobal })
      const router = useRouter()
      await wrapper.get('[data-testid="admin-command-trigger"]').trigger('click')
      await nextTick()

      await wrapper.get('[data-testid="admin-command-input"]').setValue('第三方登录')
      await nextTick()

      expect(wrapper.get('[data-testid="topbar-search-suggestions"]').findAll('[data-testid^="topbar-search-suggestion-"]')).toHaveLength(1)
      await wrapper.get('[data-testid="topbar-search-suggestion-0"]').trigger('mousedown')
      expect(router.push).toHaveBeenCalledWith('/admin/system/third-party-login')
    })

    it('navigates to the first match when Enter is pressed', async () => {
      const wrapper = mount(AdminCommandPalette, { global: adminGlobal })
      const router = useRouter()
      await wrapper.get('[data-testid="admin-command-trigger"]').trigger('click')
      await nextTick()

      const input = wrapper.get('[data-testid="admin-command-input"]')
      await input.setValue('邮件')
      await input.trigger('keydown', { key: 'Enter' })

      expect(router.push).toHaveBeenCalledWith('/admin/system/mail')
    })

    it('traps Tab and Shift+Tab inside the command palette (including md-icon-button) and restores trigger focus on Escape', async () => {
      vi.useRealTimers()
      const wrapper = mount(AdminCommandPalette, { global: adminGlobal, attachTo: document.body })
      try {
        const trigger = wrapper.get<HTMLButtonElement>('[data-testid="admin-command-trigger"]').element
        trigger.focus()
        await wrapper.get('[data-testid="admin-command-trigger"]').trigger('click')
        await nextTick()
        await nextTick()

        const input = wrapper.get<HTMLInputElement>('[data-testid="admin-command-input"]').element
        expect(document.activeElement).toBe(input)

        // Enter a keyword so the Material Web clear button (md-icon-button) is rendered.
        await wrapper.get('[data-testid="admin-command-input"]').setValue('邮件')
        await nextTick()

        const dialog = wrapper.get('[data-testid="admin-command-dialog"]').element as HTMLElement
        const clearBtn = wrapper.get('[data-testid="topbar-search-clear"]').element as HTMLElement
        const escBtn = wrapper.get<HTMLButtonElement>('[data-testid="admin-command-esc"]').element

        const rect = { x: 0, y: 0, width: 80, height: 32, top: 0, right: 80, bottom: 32, left: 0, toJSON: () => ({}) } as DOMRect
        const rectList = Object.assign([rect], { item: (i: number) => (i === 0 ? rect : null) }) as unknown as DOMRectList
        for (const el of [input, clearBtn, escBtn]) {
          Object.defineProperty(el, 'getClientRects', { configurable: true, value: () => rectList })
        }

        // Shift+Tab from first control (input) wraps to last control (Esc button).
        input.focus()
        const shiftTab = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })
        input.dispatchEvent(shiftTab)
        expect(shiftTab.defaultPrevented).toBe(true)
        expect(document.activeElement).toBe(escBtn)

        // Tab from last control (Esc button) wraps back to first control (input).
        const tabFromLast = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
        escBtn.dispatchEvent(tabFromLast)
        expect(tabFromLast.defaultPrevented).toBe(true)
        expect(document.activeElement).toBe(input)

        // Escape during IME composition does not close the dialog.
        const composingEsc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, isComposing: true })
        input.dispatchEvent(composingEsc)
        await nextTick()
        expect(wrapper.find('[data-testid="admin-command-dialog"]').exists()).toBe(true)

        // Escape from the md-icon-button clear control bubbles to close and restores focus to trigger.
        clearBtn.focus()
        Object.defineProperty(document, 'activeElement', { configurable: true, value: clearBtn })
        const escFromClear = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
        clearBtn.dispatchEvent(escFromClear)
        delete (document as unknown as Record<string, unknown>).activeElement
        await nextTick()
        await nextTick()

        expect(escFromClear.defaultPrevented).toBe(true)
        expect(wrapper.find('[data-testid="admin-command-dialog"]').exists()).toBe(false)
        expect(document.activeElement).toBe(trigger)
        expect(dialog.isConnected).toBe(false)
      } finally {
        wrapper.unmount()
      }
    })
  })

  describe('merchant (command palette modal) mode', () => {
    const merchantGlobal = {
      stubs: {
        ...global.stubs,
        Teleport: true
      }
    }

    beforeEach(() => {
      useMerchantWorkspace().reset()
    })

    afterEach(() => {
      useMerchantWorkspace().reset()
    })

    it('lists merchant operations and deep-links sub-features such as return address and shipment', async () => {
      const wrapper = mount(AdminCommandPalette, { props: { scope: 'merchant' }, global: merchantGlobal })
      const router = useRouter()

      expect(wrapper.get('[data-testid="merchant-command-trigger"]').text()).toContain('搜索经营功能或设置...')
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))
      await nextTick()

      const panel = wrapper.get('[data-testid="topbar-search-suggestions"]')
      expect(panel.text()).toContain('工作台')
      expect(panel.text()).toContain('订单')
      expect(panel.text()).toContain('售后')
      expect(panel.text()).toContain('新建商品')
      expect(panel.text()).toContain('店铺设置')

      const input = wrapper.get('[data-testid="merchant-command-input"]')
      await input.setValue('退货地址')
      await nextTick()

      expect(wrapper.get('[data-testid="merchant-command-matched-field"]').text()).toContain('退货地址')
      await wrapper.get('[data-testid="topbar-search-suggestion-0"]').trigger('mousedown')
      expect(router.push).toHaveBeenCalledWith('/merchant/settings#return-address')
      wrapper.unmount()
    })

    it('hides writable product creation entry when the shop is suspended', async () => {
      useMerchantWorkspace().workspace.value = {
        merchantId: '11',
        displayName: '夜流的小铺',
        summary: null,
        logoUrl: null,
        avatarUrl: null,
        status: 'SUSPENDED',
        tierCode: 'STANDARD',
        active: false,
        canFulfilOrders: true
      }
      const wrapper = mount(AdminCommandPalette, { props: { scope: 'merchant' }, global: merchantGlobal })
      await wrapper.get('[data-testid="merchant-command-trigger"]').trigger('click')
      await nextTick()

      const panel = wrapper.get('[data-testid="topbar-search-suggestions"]')
      const titles = panel.findAll('[data-testid^="topbar-search-suggestion-"] .text-sm').map(node => node.text())
      expect(titles).toContain('商品')
      expect(titles).not.toContain('新建商品')
      wrapper.unmount()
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

  // ------------------------------------------------------------------
  // 搜索历史与热门搜索词
  // ------------------------------------------------------------------

  it('opens recent searches and trending terms when focusing an empty input', async () => {
    window.localStorage.setItem(searchHistoryStorageKey('content'), JSON.stringify(['Twilight', 'Rainbow']))
    trendingTermsMock.mockResolvedValue([
      { term: '动画', tagId: '101', count: 18, score: 12.5 },
      { term: '音乐', tagId: '102', count: 9, score: 8.2 }
    ])

    const wrapper = mount(TopbarSearch, { global })
    const input = wrapper.get('[data-testid="topbar-search"]')

    await input.trigger('focus')
    await Promise.resolve()
    await Promise.resolve()
    await nextTick()

    expect(trendingTermsMock).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-testid="topbar-search-suggestions"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="topbar-search-discovery"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="topbar-search-recent-item"]').map(el => el.text())).toEqual(['Twilight', 'Rainbow'])
    expect(wrapper.findAll('[data-testid="topbar-search-trending-item"]').map(el => el.text())).toEqual(['1动画', '2音乐'])
  })

  it('fills query, records history, and executes search when clicking a trending term', async () => {
    trendingTermsMock.mockResolvedValue([
      { term: '同人音乐', tagId: '201', count: 22, score: 15 }
    ])

    const wrapper = mount(TopbarSearch, { global })
    const router = useRouter()
    const input = wrapper.get<HTMLInputElement>('[data-testid="topbar-search"]')

    await input.trigger('focus')
    await Promise.resolve()
    await Promise.resolve()
    await nextTick()

    const trendingBtn = wrapper.get('[data-testid="topbar-search-trending-item"]')
    await trendingBtn.trigger('click')
    await nextTick()

    expect(input.element.value).toBe('同人音乐')
    expect(router.push).toHaveBeenCalledWith({ path: '/search', query: { q: '同人音乐' } })
    expect(JSON.parse(window.localStorage.getItem(searchHistoryStorageKey('content')) ?? '[]')).toEqual(['同人音乐'])
  })

  it('activates desktop recent and trending items via click (keyboard Enter/Space) while preventing early blur on mousedown', async () => {
    window.localStorage.setItem(searchHistoryStorageKey('content'), JSON.stringify(['Twilight']))
    trendingTermsMock.mockResolvedValue([
      { term: '同人音乐', tagId: '201', count: 22, score: 15 }
    ])

    const wrapper = mount(TopbarSearch, { global })
    const router = useRouter()
    const input = wrapper.get<HTMLInputElement>('[data-testid="topbar-search"]')

    await input.trigger('focus')
    await Promise.resolve()
    await Promise.resolve()
    await nextTick()

    const recentBtn = wrapper.get('[data-testid="topbar-search-recent-item"]')
    const mousedownEvent = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    recentBtn.element.dispatchEvent(mousedownEvent)
    expect(mousedownEvent.defaultPrevented).toBe(true)
    // mousedown alone does not submit; click (mouse or keyboard Enter/Space) submits.
    expect(router.push).not.toHaveBeenCalled()

    await recentBtn.trigger('click')
    await nextTick()
    expect(input.element.value).toBe('Twilight')
    expect(router.push).toHaveBeenCalledWith({ path: '/search', query: { q: 'Twilight' } })
  })

  it('keeps desktop discovery panel open on internal focusout, closes on external focusout, and returns focus on Escape without reopening', async () => {
    vi.useRealTimers()
    window.localStorage.setItem(searchHistoryStorageKey('content'), JSON.stringify(['Twilight']))
    trendingTermsMock.mockResolvedValue([
      { term: '同人音乐', tagId: '201', count: 22, score: 15 }
    ])

    const outsideButton = document.createElement('button')
    outsideButton.type = 'button'
    outsideButton.textContent = 'Outside'
    document.body.appendChild(outsideButton)

    const wrapper = mount(TopbarSearch, { global, attachTo: document.body })
    try {
      const wrap = wrapper.get('[data-testid="topbar-search-wrap"]')
      const input = wrapper.get<HTMLInputElement>('[data-testid="topbar-search"]')

      input.element.focus()
      await input.trigger('focus')
      await Promise.resolve()
      await Promise.resolve()
      await nextTick()
      expect(wrapper.find('[data-testid="topbar-search-discovery"]').exists()).toBe(true)

      // Tabbing from input to a discovery button fires focusout with relatedTarget inside topbar-search-wrap -> stays open.
      const recentBtn = wrapper.get<HTMLButtonElement>('[data-testid="topbar-search-recent-item"]')
      recentBtn.element.focus()
      await wrap.trigger('focusout', { relatedTarget: recentBtn.element })
      await nextTick()
      expect(wrapper.find('[data-testid="topbar-search-discovery"]').exists()).toBe(true)

      // Pressing Escape during IME composition does not close the panel.
      await recentBtn.trigger('keydown', { key: 'Escape', isComposing: true })
      await nextTick()
      expect(wrapper.find('[data-testid="topbar-search-discovery"]').exists()).toBe(true)

      // Pressing Escape from a discovery button closes the panel and returns focus to inputRef without reopening.
      await recentBtn.trigger('keydown', { key: 'Escape' })
      await nextTick()
      expect(wrapper.find('[data-testid="topbar-search-discovery"]').exists()).toBe(false)
      expect(document.activeElement).toBe(input.element)
      expect(input.attributes('aria-expanded')).toBe('false')
      expect(input.attributes('aria-controls')).toBeUndefined()

      // Re-open and tab outside topbar-search-wrap -> closes immediately without timeout.
      await input.trigger('focus')
      await nextTick()
      expect(wrapper.find('[data-testid="topbar-search-discovery"]').exists()).toBe(true)

      await wrap.trigger('focusout', { relatedTarget: outsideButton })
      await nextTick()
      expect(wrapper.find('[data-testid="topbar-search-discovery"]').exists()).toBe(false)
    } finally {
      wrapper.unmount()
      outsideButton.remove()
    }
  })

  it('activates mobile recent and trending items via click and syncs mobile discovery ARIA attributes', async () => {
    window.localStorage.setItem(searchHistoryStorageKey('content'), JSON.stringify(['Rainbow']))
    trendingTermsMock.mockResolvedValue([
      { term: '动画', tagId: '101', count: 18, score: 12.5 }
    ])
    const mobileGlobal = {
      stubs: {
        ...global.stubs,
        Teleport: true
      }
    }
    const wrapper = mount(TopbarSearch, { global: mobileGlobal })
    const router = useRouter()

    await (wrapper.vm as unknown as { open: () => Promise<void> }).open()
    await Promise.resolve()
    await Promise.resolve()
    await nextTick()

    const mobileInput = wrapper.get('[data-testid="topbar-search-mobile"]')
    const mobileDiscovery = wrapper.get('[data-testid="topbar-search-mobile-discovery"]')
    expect(mobileInput.attributes('aria-expanded')).toBe('true')
    expect(mobileDiscovery.attributes('id')).toBeTruthy()
    expect(mobileInput.attributes('aria-controls')).toBe(mobileDiscovery.attributes('id'))
    expect(mobileInput.attributes('aria-activedescendant')).toBeUndefined()

    await wrapper.get('[data-testid="topbar-search-mobile-recent-item"]').trigger('click')
    await nextTick()
    expect(router.push).toHaveBeenCalledWith({ path: '/search', query: { q: 'Rainbow' } })

    // Re-open and activate mobile trending item via click.
    await (wrapper.vm as unknown as { open: () => Promise<void> }).open()
    await wrapper.get('[data-testid="topbar-search-mobile"]').setValue('')
    await nextTick()
    await wrapper.get('[data-testid="topbar-search-mobile-trending-item"]').trigger('click')
    await nextTick()
    expect(router.push).toHaveBeenLastCalledWith({ path: '/search', query: { q: '动画' } })
  })

  it('supports single-item deletion and clear-all for recent searches in the dropdown', async () => {
    window.localStorage.setItem(searchHistoryStorageKey('content'), JSON.stringify(['Alpha', 'Beta']))

    const wrapper = mount(TopbarSearch, { global })
    await wrapper.get('[data-testid="topbar-search"]').trigger('focus')
    await nextTick()

    const removeButtons = wrapper.findAll('[data-testid="topbar-search-recent-remove"]')
    expect(removeButtons).toHaveLength(2)
    for (const btn of removeButtons) {
      expect(btn.classes()).toContain('size-6')
      expect(btn.classes()).not.toContain('size-5')
    }
    await removeButtons[0]!.trigger('click')
    await nextTick()

    expect(wrapper.findAll('[data-testid="topbar-search-recent-item"]').map(el => el.text())).toEqual(['Beta'])
    expect(JSON.parse(window.localStorage.getItem(searchHistoryStorageKey('content')) ?? '[]')).toEqual(['Beta'])

    await wrapper.get('[data-testid="topbar-search-history-clear"]').trigger('click')
    await nextTick()

    expect(wrapper.find('[data-testid="topbar-search-recent"]').exists()).toBe(false)
    expect(window.localStorage.getItem(searchHistoryStorageKey('content'))).toBeNull()
  })

  it('exposes accessible modal semantics, traps Tab, closes on Escape from any control, and restores opener focus in the mobile search overlay', async () => {
    vi.useRealTimers()
    const opener = document.createElement('button')
    opener.type = 'button'
    opener.textContent = 'Open mobile search'
    document.body.appendChild(opener)

    const mobileGlobal = {
      stubs: {
        ...global.stubs,
        Teleport: true
      }
    }
    const wrapper = mount(TopbarSearch, { global: mobileGlobal, attachTo: document.body })
    try {
      opener.focus()
      await (wrapper.vm as unknown as { open: () => Promise<void> }).open()
      await nextTick()
      await nextTick()

      const dialog = wrapper.get('[data-testid="topbar-search-mobile-panel"]')
      expect(dialog.attributes('role')).toBe('dialog')
      expect(dialog.attributes('aria-modal')).toBe('true')
      expect(dialog.attributes('tabindex')).toBe('-1')

      const closeBtn = wrapper.get('[data-testid="topbar-search-mobile-close"]')
      expect(closeBtn.attributes('aria-label')).toBe('关闭')
      expect(closeBtn.attributes('aria-label')).not.toBe('更多操作')

      const input = wrapper.get<HTMLInputElement>('[data-testid="topbar-search-mobile"]').element
      expect(document.activeElement).toBe(input)

      // Enter a keyword so the clear button (md-icon-button) is also rendered inside the overlay.
      await wrapper.get('[data-testid="topbar-search-mobile"]').setValue('rain')
      await nextTick()

      const closeEl = wrapper.get('[data-testid="topbar-search-mobile-close"]').element as HTMLElement
      const mobileInput = wrapper.get<HTMLInputElement>('[data-testid="topbar-search-mobile"]').element
      const clearEl = wrapper.get('[data-testid="topbar-search-mobile-clear"]').element as HTMLElement
      const rect = { x: 0, y: 0, width: 40, height: 40, top: 0, right: 40, bottom: 40, left: 0, toJSON: () => ({}) } as DOMRect
      const rectList = Object.assign([rect], { item: (i: number) => (i === 0 ? rect : null) }) as unknown as DOMRectList
      for (const el of [closeEl, mobileInput, clearEl]) {
        Object.defineProperty(el, 'getClientRects', { configurable: true, value: () => rectList })
      }

      const closeFocusSpy = vi.spyOn(closeEl, 'focus').mockImplementation(() => {
        Object.defineProperty(document, 'activeElement', { configurable: true, value: closeEl })
      })
      const clearFocusSpy = vi.spyOn(clearEl, 'focus').mockImplementation(() => {
        Object.defineProperty(document, 'activeElement', { configurable: true, value: clearEl })
      })

      // Shift+Tab from first control (close button) wraps to last control (clear button).
      closeEl.focus()
      const shiftTab = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })
      closeEl.dispatchEvent(shiftTab)
      expect(shiftTab.defaultPrevented).toBe(true)
      expect(clearFocusSpy).toHaveBeenCalledTimes(1)
      expect(document.activeElement).toBe(clearEl)

      // Tab from last control (clear button) wraps back to first control (close button).
      closeFocusSpy.mockClear()
      const tabFromLast = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
      clearEl.dispatchEvent(tabFromLast)
      expect(tabFromLast.defaultPrevented).toBe(true)
      expect(closeFocusSpy).toHaveBeenCalledTimes(1)
      expect(document.activeElement).toBe(closeEl)

      // Escape during IME composition does not close the overlay.
      delete (document as unknown as Record<string, unknown>).activeElement
      mobileInput.focus()
      const composingEsc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, isComposing: true })
      mobileInput.dispatchEvent(composingEsc)
      await nextTick()
      expect(wrapper.find('[data-testid="topbar-search-mobile-panel"]').exists()).toBe(true)

      // Escape from a non-input control (clear button) closes the overlay and restores focus to opener.
      clearEl.focus()
      const escFromClear = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      clearEl.dispatchEvent(escFromClear)
      delete (document as unknown as Record<string, unknown>).activeElement
      await nextTick()
      await nextTick()

      expect(escFromClear.defaultPrevented).toBe(true)
      expect(wrapper.find('[data-testid="topbar-search-mobile-panel"]').exists()).toBe(false)
      expect(document.activeElement).toBe(opener)

      // Re-open and close via the close button also restores focus to opener.
      await (wrapper.vm as unknown as { open: () => Promise<void> }).open()
      await nextTick()
      await nextTick()
      expect(wrapper.find('[data-testid="topbar-search-mobile-panel"]').exists()).toBe(true)

      await wrapper.get('[data-testid="topbar-search-mobile-close"]').trigger('click')
      await nextTick()
      await nextTick()
      expect(wrapper.find('[data-testid="topbar-search-mobile-panel"]').exists()).toBe(false)
      expect(document.activeElement).toBe(opener)
    } finally {
      wrapper.unmount()
      opener.remove()
    }
  })

  it('degrades gracefully to local recent history only when /api/v1/search/trending fails', async () => {
    window.localStorage.setItem(searchHistoryStorageKey('content'), JSON.stringify(['离线历史']))
    trendingTermsMock.mockRejectedValueOnce(new Error('503 Service Unavailable'))

    const wrapper = mount(TopbarSearch, { global })
    await wrapper.get('[data-testid="topbar-search"]').trigger('focus')
    await Promise.resolve()
    await Promise.resolve()
    await nextTick()

    expect(wrapper.find('[data-testid="topbar-search-recent"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="topbar-search-recent-item"]').map(el => el.text())).toEqual(['离线历史'])
    expect(wrapper.find('[data-testid="topbar-search-trending"]').exists()).toBe(false)
  })

  it('isolates mall search history and skips content trending terms in mall mode', async () => {
    setMockRoute({ path: '/market' })
    window.localStorage.setItem(searchHistoryStorageKey('content'), JSON.stringify(['站内词']))
    window.localStorage.setItem(searchHistoryStorageKey('mall'), JSON.stringify(['手办']))
    trendingTermsMock.mockResolvedValue([{ term: '动画', tagId: '1', count: 10, score: 5 }])

    const wrapper = mount(TopbarSearch, { global })
    await wrapper.get('[data-testid="topbar-search"]').trigger('focus')
    await Promise.resolve()
    await nextTick()

    expect(trendingTermsMock).not.toHaveBeenCalled()
    expect(wrapper.findAll('[data-testid="topbar-search-recent-item"]').map(el => el.text())).toEqual(['手办'])
    expect(wrapper.find('[data-testid="topbar-search-trending"]').exists()).toBe(false)
  })

  // ------------------------------------------------------------------
  // WAI-ARIA Combobox 语义与 aria-activedescendant 同步
  // ------------------------------------------------------------------

  it('exposes desktop combobox ARIA attributes without dangling references and syncs aria-activedescendant on arrow navigation', async () => {
    window.localStorage.setItem(searchHistoryStorageKey('content'), JSON.stringify(['Twilight']))
    const wrapper = mount(TopbarSearch, { global })
    const input = wrapper.get('[data-testid="topbar-search"]')

    // Closed state: combobox role present, aria-expanded="false", no aria-controls/aria-activedescendant.
    expect(input.attributes('role')).toBe('combobox')
    expect(input.attributes('aria-autocomplete')).toBe('list')
    expect(input.attributes('aria-expanded')).toBe('false')
    expect(input.attributes('aria-controls')).toBeUndefined()
    expect(input.attributes('aria-activedescendant')).toBeUndefined()

    // Discovery chips shown: aria-expanded is true and aria-controls points to the mounted discovery panel ID.
    await input.trigger('focus')
    await nextTick()
    const discoveryPanel = wrapper.get('[data-testid="topbar-search-discovery"]')
    expect(wrapper.find('[data-testid="topbar-search-suggestions"]').exists()).toBe(false)
    expect(discoveryPanel.attributes('id')).toBeTruthy()
    expect(discoveryPanel.attributes('id')).not.toContain(':')
    expect(input.attributes('aria-expanded')).toBe('true')
    expect(input.attributes('aria-controls')).toBe(discoveryPanel.attributes('id'))
    expect(input.attributes('aria-activedescendant')).toBeUndefined()

    // Typing opens the suggestion listbox and links aria-controls to its ID.
    await input.setValue('ra')
    await flushSuggestions(wrapper)
    const listbox = wrapper.get('[data-testid="topbar-search-suggestions"]')
    expect(listbox.attributes('role')).toBe('listbox')
    expect(listbox.attributes('id')).toBeTruthy()
    expect(listbox.attributes('id')).not.toContain(':')
    expect(input.attributes('aria-expanded')).toBe('true')
    expect(input.attributes('aria-controls')).toBe(listbox.attributes('id'))
    expect(input.attributes('aria-activedescendant')).toBeUndefined()

    const opt0 = wrapper.get('[data-testid="topbar-search-suggestion-0"]')
    const opt1 = wrapper.get('[data-testid="topbar-search-suggestion-1"]')
    const opt2 = wrapper.get('[data-testid="topbar-search-suggestion-2"]')
    expect(opt0.attributes('role')).toBe('option')
    expect(opt1.attributes('role')).toBe('option')
    expect(opt0.attributes('aria-selected')).toBe('false')
    expect(new Set([opt0.attributes('id'), opt1.attributes('id'), opt2.attributes('id')]).size).toBe(3)

    // ArrowDown moves active option and updates aria-activedescendant & aria-selected.
    await input.trigger('keydown', { key: 'ArrowDown' })
    expect(input.attributes('aria-activedescendant')).toBe(opt0.attributes('id'))
    expect(opt0.attributes('aria-selected')).toBe('true')
    expect(opt1.attributes('aria-selected')).toBe('false')

    await input.trigger('keydown', { key: 'ArrowDown' })
    expect(input.attributes('aria-activedescendant')).toBe(opt1.attributes('id'))
    expect(opt0.attributes('aria-selected')).toBe('false')
    expect(opt1.attributes('aria-selected')).toBe('true')

    // ArrowUp moves back to option 0.
    await input.trigger('keydown', { key: 'ArrowUp' })
    expect(input.attributes('aria-activedescendant')).toBe(opt0.attributes('id'))
    expect(opt0.attributes('aria-selected')).toBe('true')

    // IME composing ignores ArrowDown.
    await input.trigger('keydown', { key: 'ArrowDown', isComposing: true })
    expect(input.attributes('aria-activedescendant')).toBe(opt0.attributes('id'))

    // Escape closes the listbox and clears aria-controls & aria-activedescendant.
    await input.trigger('keydown', { key: 'Escape' })
    expect(input.attributes('aria-expanded')).toBe('false')
    expect(input.attributes('aria-controls')).toBeUndefined()
    expect(input.attributes('aria-activedescendant')).toBeUndefined()
  })

  it('exposes distinct mobile combobox ARIA semantics, listbox roles, and active highlight styling', async () => {
    const mobileGlobal = {
      stubs: {
        ...global.stubs,
        Teleport: true
      }
    }
    const wrapper = mount(TopbarSearch, { global: mobileGlobal })
    const router = useRouter()

    // Open desktop suggestions as well so we can verify distinct listbox IDs between desktop and mobile.
    const desktopInput = wrapper.get('[data-testid="topbar-search"]')
    await desktopInput.setValue('ra')
    await flushSuggestions(wrapper)
    const desktopListboxId = wrapper.get('[data-testid="topbar-search-suggestions"]').attributes('id')

    await (wrapper.vm as unknown as { open: () => Promise<void> }).open()
    await nextTick()

    const mobileInput = wrapper.get('[data-testid="topbar-search-mobile"]')
    const mobileListbox = wrapper.get('[data-testid="topbar-search-mobile-suggestions"]')
    const mobileListboxId = mobileListbox.attributes('id')

    expect(mobileInput.attributes('role')).toBe('combobox')
    expect(mobileInput.attributes('aria-autocomplete')).toBe('list')
    expect(mobileInput.attributes('aria-expanded')).toBe('true')
    expect(mobileListbox.attributes('role')).toBe('listbox')
    expect(mobileListboxId).toBeTruthy()
    expect(mobileListboxId).not.toContain(':')
    expect(mobileListboxId).not.toBe(desktopListboxId)
    expect(mobileInput.attributes('aria-controls')).toBe(mobileListboxId)
    expect(mobileInput.attributes('aria-activedescendant')).toBeUndefined()

    const mobileOpt0 = wrapper.get('[data-testid="topbar-search-mobile-suggestion-0"]')
    const mobileOpt1 = wrapper.get('[data-testid="topbar-search-mobile-suggestion-1"]')
    expect(mobileOpt0.attributes('role')).toBe('option')
    expect(mobileOpt1.attributes('role')).toBe('option')
    expect(mobileOpt0.attributes('id')).not.toBe(wrapper.get('[data-testid="topbar-search-suggestion-0"]').attributes('id'))

    await mobileInput.trigger('keydown', { key: 'ArrowDown' })
    await mobileInput.trigger('keydown', { key: 'ArrowDown' })
    expect(mobileInput.attributes('aria-activedescendant')).toBe(mobileOpt1.attributes('id'))
    expect(mobileOpt1.attributes('aria-selected')).toBe('true')
    expect(mobileOpt0.attributes('aria-selected')).toBe('false')
    expect(mobileOpt1.classes()).toEqual(expect.arrayContaining(['bg-blue-50', 'text-blue-600']))

    // Enter activates the highlighted mobile suggestion.
    await mobileInput.trigger('keydown', { key: 'Enter' })
    expect(router.push).toHaveBeenCalledWith({ path: '/search', query: { q: 'rain' } })
  })

  it('exposes grouped combobox ARIA semantics and active-descendant tracking in AdminCommandPalette', async () => {
    useAuthSession().currentUser.value = { id: '1', username: 'admin', role: 'ADMIN' }
    const adminGlobal = {
      stubs: {
        ...global.stubs,
        Teleport: true
      }
    }
    const wrapper = mount(AdminCommandPalette, { global: adminGlobal })
    try {
      await wrapper.get('[data-testid="admin-command-trigger"]').trigger('click')
      await nextTick()

      const input = wrapper.get('[data-testid="admin-command-input"]')
      const listbox = wrapper.get('[data-testid="topbar-search-suggestions"]')
      expect(input.attributes('role')).toBe('combobox')
      expect(input.attributes('aria-autocomplete')).toBe('list')
      expect(input.attributes('aria-expanded')).toBe('true')
      expect(listbox.attributes('role')).toBe('listbox')
      expect(listbox.attributes('id')).toBeTruthy()
      expect(listbox.attributes('id')).not.toContain(':')
      expect(input.attributes('aria-controls')).toBe(listbox.attributes('id'))

      // Each group <section> has role="group" + aria-labelledby pointing to its heading, and each <ul> has role="none".
      const sections = listbox.findAll('section')
      expect(sections.length).toBeGreaterThan(0)
      for (const section of sections) {
        expect(section.attributes('role')).toBe('group')
        const labelledBy = section.attributes('aria-labelledby')
        expect(labelledBy).toBeTruthy()
        expect(section.find(`[id="${labelledBy}"]`).exists()).toBe(true)
        expect(section.get('ul').attributes('role')).toBe('none')
      }

      // Options have unique IDs and initial activeIndex = 0 is reflected in aria-activedescendant.
      const opt0 = wrapper.get('[data-testid="topbar-search-suggestion-0"]')
      const opt1 = wrapper.get('[data-testid="topbar-search-suggestion-1"]')
      expect(opt0.attributes('role')).toBe('option')
      expect(opt0.attributes('id')).toBeTruthy()
      expect(opt0.attributes('id')).not.toBe(opt1.attributes('id'))
      expect(opt0.attributes('aria-selected')).toBe('true')
      expect(input.attributes('aria-activedescendant')).toBe(opt0.attributes('id'))

      // ArrowDown moves aria-activedescendant to option 1; ArrowUp returns to option 0.
      await input.trigger('keydown', { key: 'ArrowDown' })
      expect(input.attributes('aria-activedescendant')).toBe(opt1.attributes('id'))
      expect(opt1.attributes('aria-selected')).toBe('true')
      expect(opt0.attributes('aria-selected')).toBe('false')

      await input.trigger('keydown', { key: 'ArrowUp' })
      expect(input.attributes('aria-activedescendant')).toBe(opt0.attributes('id'))
      expect(opt0.attributes('aria-selected')).toBe('true')

      // Zero-match filter unmounts the listbox and omits aria-controls & aria-activedescendant.
      await input.setValue('__no_such_command_xyz__')
      await nextTick()
      expect(wrapper.find('[data-testid="topbar-search-suggestions"]').exists()).toBe(false)
      expect(input.attributes('aria-expanded')).toBe('false')
      expect(input.attributes('aria-controls')).toBeUndefined()
      expect(input.attributes('aria-activedescendant')).toBeUndefined()
    } finally {
      wrapper.unmount()
      useAuthSession().currentUser.value = null
    }
  })

  it('applies shared ui-focus-ring primitives and removes focus-visible outline suppressors across affected inputs', async () => {
    const mobileGlobal = {
      stubs: {
        ...global.stubs,
        Teleport: true
      }
    }
    const searchWrapper = mount(TopbarSearch, { global: mobileGlobal })
    await (searchWrapper.vm as unknown as { open: () => Promise<void> }).open()
    await nextTick()

    const desktopInput = searchWrapper.get('[data-testid="topbar-search"]')
    const mobileInput = searchWrapper.get('[data-testid="topbar-search-mobile"]')
    expect(desktopInput.classes()).toContain('ui-focus-ring')
    expect(desktopInput.classes()).not.toContain('outline-none')
    expect(mobileInput.classes()).toContain('ui-focus-ring')
    expect(mobileInput.classes()).not.toContain('outline-none')
    searchWrapper.unmount()

    useAuthSession().currentUser.value = { id: '1', username: 'admin', role: 'ADMIN' }
    const cmdWrapper = mount(AdminCommandPalette, { global: mobileGlobal })
    try {
      await cmdWrapper.get('[data-testid="admin-command-trigger"]').trigger('click')
      await nextTick()
      const cmdInput = cmdWrapper.get('[data-testid="admin-command-input"]')
      expect(cmdInput.classes()).toContain('ui-focus-ring')
      expect(cmdInput.classes()).not.toContain('outline-none')
    } finally {
      cmdWrapper.unmount()
      useAuthSession().currentUser.value = null
    }

    const root = resolve(process.cwd(), 'app')
    const primitivesCss = readFileSync(resolve(root, 'assets/css/ui-primitives.css'), 'utf8')
    expect(primitivesCss).toContain('.ui-focus-ring:focus-visible')
    expect(primitivesCss).toContain('.ui-focus-within-ring')
    expect(primitivesCss).toContain('outline: 2px solid var(--md-sys-color-primary)')

    const topbarSource = readFileSync(resolve(root, 'components/layout/TopbarSearch.vue'), 'utf8')
    expect(topbarSource).not.toMatch(/\.topbar-search-input:focus-visible\s*\{[^}]*outline:\s*none/)

    const paletteSource = readFileSync(resolve(root, 'components/layout/AdminCommandPalette.vue'), 'utf8')
    expect(paletteSource).not.toMatch(/\.admin-cmd-palette__input:focus-visible\s*\{[^}]*outline:\s*none/)

    const quickPostSource = readFileSync(resolve(root, 'components/forum/ForumQuickPost.vue'), 'utf8')
    expect(quickPostSource).not.toMatch(/\.forum-quick-post__title input\s*\{[^}]*outline:\s*none/)
    expect(quickPostSource).not.toMatch(/\.forum-quick-post__body textarea\s*\{[^}]*outline:\s*none/)
    expect(quickPostSource).toContain('data-testid="quick-post-title" class="ui-focus-ring"')
    expect(quickPostSource).toContain('data-testid="quick-post-body" class="ui-focus-ring"')

    const videoPanelSource = readFileSync(resolve(root, 'components/content/detail/VideoPlayerPanel.vue'), 'utf8')
    expect(videoPanelSource).not.toContain('danmaku-settings-input min-w-0 flex-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-2.5 py-1.5 text-xs outline-none')
    expect(videoPanelSource).not.toContain('danmaku-settings-input min-w-0 flex-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-2.5 py-1.5 font-mono text-xs outline-none')
    expect(videoPanelSource).toContain('danmaku-settings-input ui-focus-ring')
  })
})
