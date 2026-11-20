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

    expect(wrapper.get('[data-testid="detail-page"]').classes()).toEqual(expect.arrayContaining([
      'lg:grid-cols-[5.5rem_minmax(0,1fr)]', 'xl:grid-cols-[5.5rem_minmax(0,1fr)_20rem]'
    ]))
    expect(wrapper.get('[data-testid="detail-main"]').classes()).toContain('min-w-0')
    expect(wrapper.get('[data-testid="detail-sidebar"]').classes()).toEqual(expect.arrayContaining(['hidden', 'lg:block']))
    expect(wrapper.get('[data-testid="actions"]').text()).toBe('Actions')
    expect(wrapper.get('[data-testid="article"]').text()).toBe('Article')
    expect(wrapper.get('[data-testid="sidebar-content"]').text()).toBe('Sidebar')
  })

  it('hides secondary regions and centers the gate in focus mode', () => {
    const wrapper = mount(ContentDetailLayout, {
      props: { pageTestId: 'restricted-page', mainTestId: 'restricted-main', focusMode: true },
      slots: {
        actions: '<button data-testid="actions">Actions</button>',
        default: '<div data-testid="gate">Restricted</div>',
        sidebar: '<div data-testid="sidebar">Sidebar</div>',
        discussion: '<section data-testid="discussion">Replies</section>'
      }
    })

    expect(wrapper.find('[data-testid="actions"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="sidebar"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="discussion"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="restricted-page"]').classes()).toContain('grid-cols-1')
    expect(wrapper.get('[data-testid="restricted-main"]').classes()).toEqual(expect.arrayContaining([
      'flex', 'min-h-[60vh]', 'items-center', 'justify-center'
    ]))
    expect(wrapper.get('[data-testid="gate"]').text()).toBe('Restricted')
  })

  it('renders secondary information once before the separate discussion region', () => {
    const wrapper = mount(ContentDetailLayout, {
      props: { pageTestId: 'detail-page', mainTestId: 'detail-main', sidebarTestId: 'detail-sidebar' },
      slots: {
        default: '<article data-testid="article">Body</article>',
        sidebar: '<section data-testid="board">Board information</section>',
        discussion: '<section data-testid="discussion">Replies</section>'
      }
    })
    const board = wrapper.get('[data-testid="board"]').element
    const discussion = wrapper.get('[data-testid="discussion"]').element
    expect(wrapper.findAll('[data-testid="board"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="detail-sidebar"]').element.contains(board)).toBe(true)
    expect(board.compareDocumentPosition(discussion) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0)
  })
})
