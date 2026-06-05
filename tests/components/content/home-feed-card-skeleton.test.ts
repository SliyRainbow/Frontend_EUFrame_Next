import { mount } from '@vue/test-utils'
import HomeFeedCardSkeleton from '../../../app/components/content/skeletons/HomeFeedCardSkeleton.vue'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' }
  }
}

describe('HomeFeedCardSkeleton', () => {
  it('rotates between video / reading / visual variants by index % 3', () => {
    const wrapperA = mount(HomeFeedCardSkeleton, { props: { index: 0 }, global })
    expect(wrapperA.find('[data-testid="video-card-skeleton"]').exists()).toBe(true)

    const wrapperB = mount(HomeFeedCardSkeleton, { props: { index: 1 }, global })
    expect(wrapperB.find('[data-testid="reading-card-skeleton"]').exists()).toBe(true)

    const wrapperC = mount(HomeFeedCardSkeleton, { props: { index: 2 }, global })
    expect(wrapperC.find('[data-testid="video-card-skeleton"]').exists()).toBe(false)
    expect(wrapperC.find('[data-testid="reading-card-skeleton"]').exists()).toBe(false)
  })

  it('wraps each variant in a break-inside-avoid container so columns waterfall lays out', () => {
    const wrapper = mount(HomeFeedCardSkeleton, { props: { index: 0 }, global })
    const root = wrapper.get('[data-testid="home-feed-card-skeleton"]')
    expect(root.classes()).toEqual(expect.arrayContaining(['mb-3', 'break-inside-avoid']))
  })
})
