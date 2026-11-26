import { mount } from '@vue/test-utils'
import AdminListToolbar from '../../../app/components/admin/AdminListToolbar.vue'

describe('AdminListToolbar', () => {
  const tabs = [
    { key: 'queue', label: '待审队列' },
    { key: 'all', label: '全部作品' },
    { key: 'published', label: '已发布' },
    { key: 'rejected', label: '已驳回' }
  ]

  it('keeps consistent toolbar structure and count badge across non-searchable and searchable views', async () => {
    const wrapper = mount(AdminListToolbar, {
      props: {
        tabs,
        activeKey: 'queue',
        tabsLabel: '稿件状态筛选',
        countLabel: '待审 0 篇',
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
    expect(wrapper.find('.admin-list-toolbar__count').text()).toBe('待审 0 篇')
    expect(wrapper.get('[data-testid="admin-content-toolbar-tab-queue"]').attributes('active')).toBe('true')

    await wrapper.setProps({
      activeKey: 'all',
      countLabel: '共 1000 篇',
      searchable: true,
      searchPlaceholder: '按标题搜索...'
    })

    expect(wrapper.find('[data-testid="admin-content-toolbar-search"]').exists()).toBe(true)
    expect(wrapper.find('.admin-list-toolbar__count').text()).toBe('共 1000 篇')
    expect(wrapper.get('[data-testid="admin-content-toolbar-tab-all"]').attributes('active')).toBe('true')
  })

  it('emits update:activeKey when md-tabs dispatches change', async () => {
    const wrapper = mount(AdminListToolbar, {
      props: {
        tabs,
        activeKey: 'queue',
        tabsLabel: '稿件状态筛选',
        testId: 'admin-content-toolbar'
      }
    })

    const mdTabs = wrapper.get('md-tabs')
    Object.defineProperty(mdTabs.element, 'activeTabIndex', { value: 2, configurable: true })
    await mdTabs.trigger('change')

    expect(wrapper.emitted('update:activeKey')).toEqual([['published']])
  })
})
