import { mount } from '@vue/test-utils'
import AdminListToolbar from '../../../app/components/admin/AdminListToolbar.vue'

describe('AdminListToolbar', () => {
  const tabs = [
    { key: 'queue', label: '待审队列', badge: 3 },
    { key: 'all', label: '全部作品' },
    { key: 'published', label: '已发布' },
    { key: 'rejected', label: '已驳回' }
  ]

  it('renders concentric capsule tabs with inline badges and search field without redundant top-right count pill or manual refresh button', async () => {
    const wrapper = mount(AdminListToolbar, {
      props: {
        tabs,
        activeKey: 'queue',
        tabsLabel: '稿件状态筛选',
        searchable: false,
        testId: 'admin-content-toolbar'
      },
      global: {
        stubs: {
          UIcon: { props: ['name'], template: '<span :data-icon="name" />' }
        }
      }
    })

    expect(wrapper.find('[data-testid="admin-content-toolbar-search"]').exists()).toBe(false)
    expect(wrapper.find('.admin-list-toolbar__count').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-content-toolbar-refresh"]').exists()).toBe(false)
    expect(wrapper.get('[role="tablist"]').attributes('aria-label')).toBe('稿件状态筛选')
    expect(wrapper.get('[data-testid="admin-content-toolbar-tab-queue"]').text()).toContain('3')
    expect(wrapper.get('[data-testid="admin-content-toolbar-tab-queue"]').attributes('active')).toBe('true')
    expect(wrapper.get('[data-testid="admin-content-toolbar-tab-queue"]').attributes('aria-selected')).toBe('true')
    expect(wrapper.get('[data-testid="admin-content-toolbar-tab-all"]').attributes('aria-selected')).toBe('false')

    await wrapper.setProps({
      activeKey: 'all',
      searchable: true,
      searchPlaceholder: '按标题搜索...'
    })

    expect(wrapper.find('[data-testid="admin-content-toolbar-search"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="admin-content-toolbar-tab-all"]').attributes('active')).toBe('true')
    expect(wrapper.get('[data-testid="admin-content-toolbar-tab-all"]').attributes('aria-selected')).toBe('true')
  })

  it('collapses automatically when there are no multi-tabs, search, or extra slots', () => {
    const wrapper = mount(AdminListToolbar, {
      props: {
        tabs: [],
        searchable: false,
        testId: 'admin-static-toolbar'
      }
    })
    expect(wrapper.find('[data-testid="admin-static-toolbar"]').exists()).toBe(false)
  })

  it('emits update:activeKey on tab click and WAI-ARIA arrow keyboard navigation', async () => {
    const wrapper = mount(AdminListToolbar, {
      props: {
        tabs,
        activeKey: 'queue',
        tabsLabel: '稿件状态筛选',
        testId: 'admin-content-toolbar'
      }
    })

    await wrapper.get('[data-testid="admin-content-toolbar-tab-published"]').trigger('click')
    expect(wrapper.emitted('update:activeKey')).toEqual([['published']])

    await wrapper.get('[role="tablist"]').trigger('keydown', { key: 'ArrowRight' })
    expect(wrapper.emitted('update:activeKey')).toEqual([['published'], ['all']])
  })
})
