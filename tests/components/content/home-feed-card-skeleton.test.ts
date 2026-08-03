import { mount } from '@vue/test-utils'
import HomeFeedCardSkeleton from '../../../app/components/content/skeletons/HomeFeedCardSkeleton.vue'
import LiteratureBookCardSkeleton from '../../../app/components/content/skeletons/LiteratureBookCardSkeleton.vue'
import GalleryCardSkeleton from '../../../app/components/content/skeletons/GalleryCardSkeleton.vue'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' }
  }
}

describe('HomeFeedCardSkeleton', () => {
  it('uses the curated video / literature / gallery variant pattern', () => {
    const wrapperA = mount(HomeFeedCardSkeleton, { props: { index: 0 }, global })
    expect(wrapperA.find('[data-testid="video-card-skeleton"]').exists()).toBe(true)

    const wrapperB = mount(HomeFeedCardSkeleton, { props: { index: 1 }, global })
    expect(wrapperB.findComponent(LiteratureBookCardSkeleton).exists()).toBe(true)

    const wrapperC = mount(HomeFeedCardSkeleton, { props: { index: 2 }, global })
    expect(wrapperC.findComponent(GalleryCardSkeleton).exists()).toBe(true)

    const wrapperD = mount(HomeFeedCardSkeleton, { props: { index: 3 }, global })
    expect(wrapperD.findComponent(GalleryCardSkeleton).exists()).toBe(true)
  })

  it('wraps each variant in a break-inside-avoid container so columns waterfall lays out', () => {
    const wrapper = mount(HomeFeedCardSkeleton, { props: { index: 0 }, global })
    const root = wrapper.get('[data-testid="home-feed-card-skeleton"]')
    expect(root.classes()).toEqual(expect.arrayContaining(['mb-3', 'break-inside-avoid']))
  })

  it('uses content-free rectangular placeholders for every homepage variant', () => {
    for (const index of [0, 1, 2]) {
      const wrapper = mount(HomeFeedCardSkeleton, { props: { index }, global })
      const placeholders = wrapper.findAll('.ef-shimmer')

      expect(placeholders.length).toBeGreaterThan(0)
      expect(placeholders.every(item => item.classes().includes('rounded-[var(--md-sys-shape-extra-large)]'))).toBe(true)
      expect(wrapper.find('.rounded-full').exists()).toBe(false)
      wrapper.unmount()
    }
  })
})
