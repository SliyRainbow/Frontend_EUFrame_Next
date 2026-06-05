import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import CardWaterfall from '../../../app/components/content/common/CardWaterfall.vue'

describe('CardWaterfall', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('renders one slot child per data item using CSS columns', () => {
    const wrapper = mount(CardWaterfall, {
      props: { items: [1, 2, 3, 4, 5] },
      slots: {
        default: '<div data-testid="wf-item">x</div>'
      }
    })
    expect(wrapper.get('[data-testid="card-waterfall"]').classes()).toEqual(
      expect.arrayContaining(['columns-1', 'sm:columns-2', 'lg:columns-3', 'xl:columns-4', 'gap-3'])
    )
    expect(wrapper.findAll('[data-testid="wf-item"]')).toHaveLength(5)
  })
})
