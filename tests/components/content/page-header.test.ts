import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import PageHeader from '../../../app/components/content/common/PageHeader.vue'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' }
  }
}

describe('PageHeader', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('renders icon, title, description and action slot', () => {
    const wrapper = mount(PageHeader, {
      props: { icon: 'i-lucide-video', title: '视频', description: '海量影像内容' },
      slots: { actions: '<button data-testid="action">上传</button>' },
      global
    })

    expect(wrapper.get('[data-testid="page-header"]').classes()).toEqual(
      expect.arrayContaining(['flex', 'items-center', 'justify-between', 'py-4', 'sm:h-20', 'sm:py-0'])
    )
    expect(wrapper.get('[data-testid="page-header-icon"]').attributes('name')).toBe('i-lucide-video')
    expect(wrapper.get('[data-testid="page-header-title"]').text()).toBe('视频')
    expect(wrapper.get('[data-testid="page-header-description"]').text()).toContain('海量影像内容')
    expect(wrapper.get('[data-testid="action"]').text()).toBe('上传')
  })

  it('omits description when none is provided', () => {
    const wrapper = mount(PageHeader, {
      props: { icon: 'i-lucide-house', title: '首页' },
      global
    })
    expect(wrapper.find('[data-testid="page-header-description"]').exists()).toBe(false)
  })
})
