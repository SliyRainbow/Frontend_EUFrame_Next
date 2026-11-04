import { mount } from '@vue/test-utils'
import MixedContentCardSkeleton from '../../../app/components/content/skeletons/MixedContentCardSkeleton.vue'
import LiteratureBookCardSkeleton from '../../../app/components/content/skeletons/LiteratureBookCardSkeleton.vue'
import GalleryCardSkeleton from '../../../app/components/content/skeletons/GalleryCardSkeleton.vue'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' }
  }
}

describe('MixedContentCardSkeleton', () => {
  it('uses the curated video / literature / gallery variant pattern', () => {
    const wrapperA = mount(MixedContentCardSkeleton, { props: { index: 0 }, global })
    expect(wrapperA.find('[data-testid="video-card-skeleton"]').exists()).toBe(true)

    const wrapperB = mount(MixedContentCardSkeleton, { props: { index: 1 }, global })
    expect(wrapperB.findComponent(LiteratureBookCardSkeleton).exists()).toBe(true)

    const wrapperC = mount(MixedContentCardSkeleton, { props: { index: 2 }, global })
    expect(wrapperC.findComponent(GalleryCardSkeleton).exists()).toBe(true)

    const wrapperD = mount(MixedContentCardSkeleton, { props: { index: 3 }, global })
    expect(wrapperD.findComponent(GalleryCardSkeleton).exists()).toBe(true)
  })

  it('wraps each variant in a break-inside-avoid container so columns waterfall lays out', () => {
    const wrapper = mount(MixedContentCardSkeleton, { props: { index: 0 }, global })
    const root = wrapper.get('[data-testid="mixed-content-card-skeleton"]')
    expect(root.classes()).toEqual(expect.arrayContaining(['mb-3', 'break-inside-avoid']))
  })

  it('uses content-free rectangular placeholders for every homepage variant', () => {
    for (const index of [0, 1, 2]) {
      const wrapper = mount(MixedContentCardSkeleton, { props: { index }, global })
      const placeholders = wrapper.findAll('.ef-shimmer')

      expect(placeholders.length).toBeGreaterThan(0)
      expect(placeholders.every(item => item.classes().includes('rounded-[var(--md-sys-shape-extra-large)]'))).toBe(true)
      expect(wrapper.find('.rounded-full').exists()).toBe(false)
      wrapper.unmount()
    }
  })
})
