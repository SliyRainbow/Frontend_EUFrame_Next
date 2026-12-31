import { mount } from '@vue/test-utils'
import HorizontalShelf from '../../../app/components/content/common/HorizontalShelf.vue'

const global = { stubs: { UIcon: { template: '<span />' } } }
describe('HorizontalShelf', () => {
  it('renders title, subtitle, native scroller, slots and disabled boundaries', () => {
    const wrapper = mount(HorizontalShelf, { props: { title: 'Popular', subtitle: 'Top listens' }, slots: { default: '<div>Card</div>', actions: '<button>Shuffle</button>' }, global })
    expect(wrapper.text()).toContain('Popular')
    expect(wrapper.text()).toContain('Top listens')
    expect(wrapper.get('[data-testid="shelf-scroller"]').classes()).toContain('overflow-x-auto')
    expect(wrapper.get('[data-testid="shelf-previous"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="shelf-next"]').attributes('disabled')).toBeDefined()
  })
  it('renders independent skeleton, empty and error slots', async () => {
    const wrapper = mount(HorizontalShelf, { props: { title: 'Shelf', loading: true }, slots: { skeleton: '<p data-testid="custom-skeleton">Loading</p>', empty: '<p data-testid="custom-empty">Empty</p>', error: '<p data-testid="custom-error">Error</p>' }, global })
    expect(wrapper.find('[data-testid="custom-skeleton"]').exists()).toBe(true)
    await wrapper.setProps({ loading: false, empty: true }); expect(wrapper.find('[data-testid="custom-empty"]').exists()).toBe(true)
    await wrapper.setProps({ empty: false, error: true }); expect(wrapper.find('[data-testid="custom-error"]').exists()).toBe(true)
  })
  it('keeps the section header while intentionally hiding its body', () => {
    const wrapper = mount(HorizontalShelf, { props: { title: 'Latest', subtitle: 'New releases', headerOnly: true }, slots: { default: '<div data-testid="card">Card</div>' }, global })
    expect(wrapper.text()).toContain('Latest')
    expect(wrapper.text()).toContain('New releases')
    expect(wrapper.find('[data-testid="card"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="shelf-scroller"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="shelf-previous"]').exists()).toBe(false)
  })

  it('supports the staggered horizontal entrance animation for enabled shelves', async () => {
    const wrapper = mount(HorizontalShelf, { props: { title: 'Animated shelf', animated: true }, slots: { default: '<div data-testid="shelf-card">Card</div><div data-testid="shelf-card">Card 2</div>' }, global })
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="shelf-scroller"]').classes()).toContain('shelf-items-entering')
    expect(wrapper.findAll('[data-testid="shelf-card"]')).toHaveLength(2)
    wrapper.unmount()
  })
})
