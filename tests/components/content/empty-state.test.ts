import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import EmptyState from '../../../app/components/ui/EmptyState.vue'

const stubs = { UIcon: { props: ['name'], template: '<span :name="name" />' } }

describe('EmptyState', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('renders default i18n empty message and icon', () => {
    const wrapper = mount(EmptyState, { global: { stubs } })
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="empty-state-icon"]').attributes('name')).toBe('i-lucide-package-open')
    expect(wrapper.get('[data-testid="empty-state-message"]').text()).toContain('暂无可展示的内容')
  })

  it('accepts custom message via prop', () => {
    const wrapper = mount(EmptyState, { props: { message: '没有内容' }, global: { stubs } })
    expect(wrapper.get('[data-testid="empty-state-message"]').text()).toBe('没有内容')
    expect(wrapper.get('[data-testid="empty-state"]').classes()).not.toContain('ui-empty-state--plain')
  })

  it('supports the unframed plain variant for open catalog shelves', () => {
    const wrapper = mount(EmptyState, { props: { plain: true, message: '这个分类下还没有在售商品' }, global: { stubs } })
    expect(wrapper.get('[data-testid="empty-state"]').classes()).toContain('ui-empty-state--plain')
  })
})
