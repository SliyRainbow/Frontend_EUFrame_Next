import { mount } from '@vue/test-utils'
import ContentDetailLayout from '../../../app/components/content/detail/ContentDetailLayout.vue'

describe('ContentDetailLayout', () => {
  it('keeps the shared responsive regions while allowing type-specific slot content', () => {
    const wrapper = mount(ContentDetailLayout, {
      props: {
        pageTestId: 'detail-page',
        mainTestId: 'detail-main',
        sidebarTestId: 'detail-sidebar',
        sidebarClass: 'hidden lg:block'
      },
      slots: {
        actions: '<button data-testid="actions">Actions</button>',
        default: '<article data-testid="article">Article</article>',
        sidebar: '<section data-testid="sidebar-content">Sidebar</section>'
      }
    })

    expect(wrapper.get('[data-testid="detail-page"]').classes()).toContain('lg:grid-cols-[5.5rem_minmax(0,1fr)_20rem]')
    expect(wrapper.get('[data-testid="detail-main"]').classes()).toContain('min-w-0')
    expect(wrapper.get('[data-testid="detail-sidebar"]').classes()).toEqual(expect.arrayContaining(['hidden', 'lg:block']))
    expect(wrapper.get('[data-testid="actions"]').text()).toBe('Actions')
    expect(wrapper.get('[data-testid="article"]').text()).toBe('Article')
    expect(wrapper.get('[data-testid="sidebar-content"]').text()).toBe('Sidebar')
  })
})
