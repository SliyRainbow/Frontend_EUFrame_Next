import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import ContentCategoryHeader from '../../../app/components/content/common/ContentCategoryHeader.vue'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

describe('ContentCategoryHeader', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('renders the section back link plus title and description when named', () => {
    const wrapper = mount(ContentCategoryHeader, {
      props: { backTo: '/video', backLabel: '视频', name: '官方动画', description: '官方与同人动画剧集' },
      global
    })

    const back = wrapper.get('[data-testid="content-category-back"]')
    expect(back.attributes('href')).toBe('/video')
    expect(back.text()).toBe('视频')
    expect(wrapper.get('[data-testid="content-category-title"]').text()).toBe('官方动画')
    expect(wrapper.get('[data-testid="content-category-description"]').text()).toBe('官方与同人动画剧集')
  })

  it('omits the description when the term has none', () => {
    const wrapper = mount(ContentCategoryHeader, {
      props: { backTo: '/music', backLabel: '音乐', name: '原声' },
      global
    })

    expect(wrapper.get('[data-testid="content-category-title"]').text()).toBe('原声')
    expect(wrapper.find('[data-testid="content-category-description"]').exists()).toBe(false)
  })

  it('degrades to just the section back link when the category name is unresolved', () => {
    const wrapper = mount(ContentCategoryHeader, {
      props: { backTo: '/video', backLabel: '视频' },
      global
    })

    expect(wrapper.get('[data-testid="content-category-back"]').attributes('href')).toBe('/video')
    expect(wrapper.find('[data-testid="content-category-title"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="content-category-description"]').exists()).toBe(false)
  })

  it('uses the banner container only when the category is resolved', () => {
    const named = mount(ContentCategoryHeader, {
      props: { backTo: '/video', backLabel: '视频', name: '官方动画' },
      global
    })
    expect(named.get('[data-testid="content-category-header"]').classes()).toContain('bg-gradient-to-r')

    const unnamed = mount(ContentCategoryHeader, {
      props: { backTo: '/video', backLabel: '视频' },
      global
    })
    expect(unnamed.get('[data-testid="content-category-header"]').classes()).not.toContain('bg-gradient-to-r')
  })
})
