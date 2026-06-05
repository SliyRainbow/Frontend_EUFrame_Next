import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import CardList from '../../../app/components/content/common/CardList.vue'

describe('CardList', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('renders space-y-3 list when variant is list', () => {
    const wrapper = mount(CardList, {
      props: { items: [1, 2, 3], variant: 'list' as const },
      slots: { default: '<div data-testid="list-item">x</div>' }
    })
    expect(wrapper.get('[data-testid="card-list"]').classes()).toEqual(
      expect.arrayContaining(['space-y-3'])
    )
    expect(wrapper.get('[data-testid="card-list"]').classes()).not.toContain('grid')
    expect(wrapper.findAll('[data-testid="list-item"]')).toHaveLength(3)
  })

  it('renders responsive grid when variant is grid', () => {
    const wrapper = mount(CardList, {
      props: { items: [1, 2, 3, 4], variant: 'grid' as const },
      slots: { default: '<div data-testid="grid-item">x</div>' }
    })
    expect(wrapper.get('[data-testid="card-list"]').classes()).toEqual(
      expect.arrayContaining(['grid', 'grid-cols-1', 'sm:grid-cols-2', 'lg:grid-cols-3', 'xl:grid-cols-4', 'gap-3'])
    )
    expect(wrapper.findAll('[data-testid="grid-item"]')).toHaveLength(4)
  })

  it('defaults to list variant when not specified', () => {
    const wrapper = mount(CardList, {
      props: { items: [1] },
      slots: { default: '<div data-testid="list-item">x</div>' }
    })
    expect(wrapper.get('[data-testid="card-list"]').classes()).toEqual(
      expect.arrayContaining(['space-y-3'])
    )
  })
})
