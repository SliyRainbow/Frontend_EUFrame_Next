import { defineComponent, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { useVideoHeroHeight } from '../../app/composables/content/useVideoHeroHeight'

describe('useVideoHeroHeight', () => {
  let resize: ResizeObserverCallback
  let mutate: MutationCallback
  let frames: FrameRequestCallback[]
  let heights: number[]
  let tagGrowth: number[]
  let hidden: boolean
  const disconnectResize = vi.fn()
  const disconnectMutation = vi.fn()
  const unobserve = vi.fn()
  const cancelFrame = vi.fn()

  beforeEach(() => {
    frames = []
    heights = [120, 100, 140, 100, 150, 110]
    tagGrowth = [0, 0, 0, 0, 0, 0]
    hidden = false
    vi.clearAllMocks()
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: ResizeObserverCallback) { resize = callback }
      observe() {}
      unobserve = unobserve
      disconnect = disconnectResize
    })
    vi.stubGlobal('MutationObserver', class {
      constructor(callback: MutationCallback) { mutate = callback }
      observe() {}
      disconnect = disconnectMutation
    })
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback))
    vi.stubGlobal('cancelAnimationFrame', cancelFrame)
    vi.spyOn(window, 'getComputedStyle').mockImplementation(element => ({
      display: hidden && element.hasAttribute('data-grid') ? 'none' : 'grid',
      gridTemplateColumns: '200px 200px 200px', rowGap: '16px', gridColumnEnd: 'auto'
    } as CSSStyleDeclaration))
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const index = Number(this.closest('[data-card]')?.getAttribute('data-card') ?? 0)
      const growth = tagGrowth[index] ?? 0
      const height = this.hasAttribute('data-card') ? heights[index]! + growth
        : this.classList.contains('content-card-tags') ? 24 + growth : 24
      return new DOMRect(0, 0, 200, height)
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  const Harness = defineComponent({
    setup() {
      const grid = ref<HTMLElement | null>(null)
      const count = ref(6)
      return { grid, count, height: useVideoHeroHeight(grid) }
    },
    template: `<div ref="grid" data-grid>
      <div v-for="index in count" :key="index" :data-card="index - 1">
        <div class="content-card-tags" data-expanded="false"><button>收起</button></div>
      </div>
    </div>`
  })

  async function flushResize() {
    resize([], {} as ResizeObserver)
    const pending = frames.splice(0)
    pending.forEach(callback => callback(0))
    await nextTick()
  }

  it('matches the tallest collapsed column and ignores expansions in different rows', async () => {
    const wrapper = mount(Harness)
    await nextTick()
    expect(wrapper.vm.height).toBe(266)
    const tags = wrapper.findAll('.content-card-tags')
    tags[0]!.element.setAttribute('data-expanded', 'true')
    tags[4]!.element.setAttribute('data-expanded', 'true')
    tagGrowth[0] = 180
    tagGrowth[4] = 80
    await flushResize()
    expect(wrapper.vm.height).toBe(266)

    heights = heights.map(height => height + 30)
    tagGrowth[0] = 240
    tagGrowth[4] = 160
    await flushResize()
    expect(wrapper.vm.height).toBe(326)

    hidden = true
    await flushResize()
    expect(wrapper.vm.height).toBeUndefined()
    hidden = false
    await flushResize()
    expect(wrapper.vm.height).toBe(326)
    wrapper.unmount()
  })

  it('measures cards without tags and updates when recommendation items are replaced', async () => {
    const wrapper = mount(Harness)
    await nextTick()
    wrapper.findAll('.content-card-tags').forEach(tags => tags.element.remove())
    heights = [80, 70, 60, 90, 80, 70]
    await flushResize()
    expect(wrapper.vm.height).toBe(186)

    wrapper.vm.count = 3
    await nextTick()
    mutate([], {} as MutationObserver)
    await flushResize()
    expect(wrapper.vm.height).toBe(80)
    expect(unobserve).toHaveBeenCalledTimes(3)
    wrapper.unmount()
  })

  it('releases observers and pending measurements when the page unmounts', async () => {
    const wrapper = mount(Harness)
    await nextTick()
    resize([], {} as ResizeObserver)
    wrapper.unmount()
    expect(disconnectResize).toHaveBeenCalledOnce()
    expect(disconnectMutation).toHaveBeenCalledOnce()
    expect(cancelFrame).toHaveBeenCalledOnce()
  })
})
