import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import CardGrid from '../../../app/components/content/common/CardGrid.vue'

describe('CardGrid', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('renders one slot child per data item with max width', () => {
    const wrapper = mount(CardGrid, {
      props: { items: [1, 2, 3] },
      slots: {
        default: '<div data-testid="grid-item">x</div>'
      }
    })
    expect(wrapper.get('[data-testid="card-grid"]').classes()).toEqual(
      expect.arrayContaining(['mx-auto', 'max-w-3xl', 'space-y-3'])
    )
    expect(wrapper.findAll('[data-testid="grid-item"]')).toHaveLength(3)
  })
})
