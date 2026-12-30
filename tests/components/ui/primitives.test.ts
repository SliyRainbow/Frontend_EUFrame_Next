import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { resetNuxtImportMocks, useI18n } from '#imports'
import PaginationBar from '../../../app/components/shared/PaginationBar.vue'
import ConfirmDialog from '../../../app/components/ui/ConfirmDialog.vue'
import SearchField from '../../../app/components/ui/SearchField.vue'
import IconButton from '../../../app/components/ui/IconButton.vue'
import CarouselPagination from '../../../app/components/content/common/CarouselPagination.vue'
import DataTable from '../../../app/components/admin/DataTable.vue'

const global = { stubs: { UIcon: true } }

describe('shared UI interactions', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('pages through the shared change event and rejects disabled or out-of-range clicks', async () => {
    const wrapper = mount(PaginationBar, { props: { current: 1, totalPages: 3 }, global })
    const buttons = wrapper.findAll('md-outlined-button')
    await buttons[0]!.trigger('click')
    expect(wrapper.emitted('change')).toBeUndefined()
    await buttons[1]!.trigger('click')
    expect(wrapper.emitted('change')).toEqual([[2]])
    await wrapper.setProps({ current: 3 })
    await buttons[1]!.trigger('click')
    expect(wrapper.emitted('change')).toEqual([[2]])
    await wrapper.setProps({ current: 2, disabled: true })
    await buttons[0]!.trigger('click')
    await buttons[1]!.trigger('click')
    expect(wrapper.emitted('change')).toEqual([[2]])
    expect(wrapper.attributes('aria-busy')).toBe('true')
    await wrapper.setProps({ totalPages: 0 })
    expect(wrapper.find('nav').exists()).toBe(false)
  })

  it('does not submit a confirmation twice while pending or when its prerequisite is missing', async () => {
    const wrapper = mount(ConfirmDialog, { props: { open: true, message: '删除这条记录？', submitting: true }, global })
    const submit = () => document.querySelector('[data-testid="confirm-submit"]')!
    submit().dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await nextTick()
    expect(wrapper.emitted('confirm')).toBeUndefined()
    await wrapper.setProps({ submitting: false, confirmDisabled: true })
    submit().dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(wrapper.emitted('confirm')).toBeUndefined()
    await wrapper.setProps({ confirmDisabled: false })
    submit().dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(wrapper.emitted('confirm')).toEqual([[]])
    wrapper.unmount()
  })

  it('keeps composition Enter separate from search and clears both the value and the query', async () => {
    const wrapper = mount(SearchField, { props: { modelValue: 'pony' }, global })
    const field = wrapper.get('md-filled-text-field')
    await field.trigger('keydown', { key: 'Enter', isComposing: true })
    expect(wrapper.emitted('search')).toBeUndefined()
    await field.trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('search')).toEqual([['pony']])
    await wrapper.get('[data-testid="search-field-clear"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')).toEqual([['']])
    expect(wrapper.emitted('search')).toEqual([['pony'], ['']])
    await wrapper.setProps({ disabled: true })
    await field.trigger('keydown', { key: 'Enter' })
    await wrapper.get('[data-testid="search-field-clear"]').trigger('click')
    expect(wrapper.emitted('search')).toHaveLength(2)
  })

  it('preserves accessibility and disabled behavior on shared native carousel controls', async () => {
    const wrapper = mount(CarouselPagination, { props: {
      items: [{ id: 'a', label: '第一项' }, { id: 'b', label: '第二项' }],
      activeIndex: 0, label: '选择作品', disabled: true
    } })
    const buttons = wrapper.findAll('button')
    expect(buttons[0]!.attributes('aria-pressed')).toBe('true')
    expect(buttons[1]!.attributes('aria-label')).toBe('第二项')
    await buttons[1]!.trigger('click')
    expect(wrapper.emitted('select')).toBeUndefined()
    await wrapper.setProps({ disabled: false })
    await buttons[1]!.trigger('click')
    expect(wrapper.emitted('select')).toEqual([[1]])
    const icon = mount(IconButton, { props: { label: '下一项', disabled: true }, global })
    await icon.trigger('click')
    expect(icon.emitted('click')).toBeUndefined()
  })

  it('supports default 40px IconButton alongside compact and overlay variants', async () => {
    const iconStub = { UIcon: { props: ['name'], template: '<span :data-icon="name" />' } }

    const standard = mount(IconButton, {
      props: { label: '关闭', icon: 'i-lucide-x' },
      global: { stubs: iconStub }
    })
    expect(standard.classes()).toContain('ui-icon-button')
    expect(standard.classes()).toContain('ui-icon-button--tonal')
    expect(standard.classes()).not.toContain('ui-icon-button--compact')
    expect(standard.attributes('type')).toBe('button')
    expect(standard.attributes('aria-label')).toBe('关闭')
    expect(standard.get('[data-icon="i-lucide-x"]').classes()).toContain('size-5')
    expect(standard.get('[data-icon="i-lucide-x"]').attributes('aria-hidden')).toBe('true')
    expect(standard.find('md-ripple').exists()).toBe(true)

    const compact = mount(IconButton, {
      props: { label: '清除搜索', icon: 'i-lucide-x', variant: 'standard', size: 'compact' },
      global: { stubs: iconStub }
    })
    expect(compact.classes()).toContain('ui-icon-button')
    expect(compact.classes()).toContain('ui-icon-button--standard')
    expect(compact.classes()).toContain('ui-icon-button--compact')
    expect(compact.get('[data-icon="i-lucide-x"]').classes()).toContain('size-3.5')
    expect(compact.get('[data-icon="i-lucide-x"]').attributes('aria-hidden')).toBe('true')
    expect(compact.find('md-ripple').exists()).toBe(true)
    await compact.trigger('click')
    expect(compact.emitted('click')).toHaveLength(1)

    const overlay = mount(IconButton, {
      props: { label: '移除图片', icon: 'i-lucide-x', variant: 'overlay', size: 'compact' },
      global: { stubs: iconStub }
    })
    expect(overlay.classes()).toContain('ui-icon-button')
    expect(overlay.classes()).toContain('ui-icon-button--overlay')
    expect(overlay.classes()).toContain('ui-icon-button--compact')
    expect(overlay.find('md-ripple').exists()).toBe(false)
    await overlay.setProps({ disabled: true })
    await overlay.trigger('click')
    expect(overlay.emitted('click')).toBeUndefined()
  })

  it('renders an accessible pause/resume toggle on CarouselPagination and hides it for single-slide or reduced-motion states', async () => {
    const items = [{ id: 'a', label: '第一项' }, { id: 'b', label: '第二项' }]
    const wrapper = mount(CarouselPagination, {
      props: { items, activeIndex: 0, label: '选择作品', showPauseToggle: true, autoplayPaused: false },
      global
    })
    const toggle = wrapper.get('[data-testid="carousel-autoplay-toggle"]')
    expect(toggle.element.tagName).toBe('BUTTON')
    expect(toggle.attributes('type')).toBe('button')
    expect(toggle.attributes('aria-pressed')).toBe('false')
    expect(toggle.attributes('aria-label')).toBe('暂停自动轮播')
    await toggle.trigger('click')
    expect(wrapper.emitted('togglePause')).toHaveLength(1)

    await wrapper.setProps({ autoplayPaused: true })
    expect(toggle.attributes('aria-pressed')).toBe('true')
    expect(toggle.attributes('aria-label')).toBe('继续自动轮播')

    useI18n().setLocale('en-US')
    await nextTick()
    expect(toggle.attributes('aria-label')).toBe('Resume automatic slide rotation')
    await wrapper.setProps({ autoplayPaused: false })
    expect(toggle.attributes('aria-label')).toBe('Pause automatic slide rotation')

    await wrapper.setProps({ disabled: true })
    await toggle.trigger('click')
    expect(wrapper.emitted('togglePause')).toHaveLength(1)

    await wrapper.setProps({ disabled: false, showIndicators: false, items: [] })
    expect(wrapper.find('[data-testid="carousel-autoplay-toggle"]').exists()).toBe(true)

    await wrapper.setProps({ showIndicators: true, items: [items[0]!] })
    expect(wrapper.find('[data-testid="carousel-autoplay-toggle"]').exists()).toBe(false)
    wrapper.unmount()

    const matchMediaSpy = vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    } as unknown as MediaQueryList)
    try {
      const reducedWrapper = mount(CarouselPagination, {
        props: { items, activeIndex: 0, label: '选择作品', showPauseToggle: true, autoplayPaused: false },
        global
      })
      await nextTick()
      expect(reducedWrapper.find('[data-testid="carousel-autoplay-toggle"]').exists()).toBe(false)
      reducedWrapper.unmount()
    } finally {
      matchMediaSpy.mockRestore()
    }
  })

  it('retains table rows during refresh and uses a separate shared empty state', async () => {
    const wrapper = mount(DataTable, { props: {
      columns: [{ key: 'name', label: '名称' }], rows: [{ id: 'a', name: '已加载的记录' }],
      emptyText: '没有记录', loading: true
    }, global })
    expect(wrapper.get('tbody').text()).toContain('已加载的记录')
    expect(wrapper.attributes('aria-busy')).toBe('true')
    expect(wrapper.find('md-circular-progress').exists()).toBe(false)
    await wrapper.setProps({ rows: [] })
    expect(wrapper.find('md-circular-progress').exists()).toBe(true)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(false)
    await wrapper.setProps({ loading: false })
    expect(wrapper.get('[data-testid="empty-state"]').text()).toContain('没有记录')
  })
})
