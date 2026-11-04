/**
 * 元素宽度观察：挂载时先量一次，之后跟随尺寸变化，卸载时断开观察。
 */
import { mount } from '@vue/test-utils'
import { defineComponent, h, ref, type VNode } from 'vue'
import { useElementWidth } from '../../app/composables/ui/useElementWidth'

type Listener = (entries: Array<{ contentRect: { width: number } }>) => void

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = []
  observed: Element[] = []
  disconnected = false
  constructor(readonly listener: Listener) { FakeResizeObserver.instances.push(this) }
  observe(element: Element) { this.observed.push(element) }
  disconnect() { this.disconnected = true }
  resize(width: number) { this.listener([{ contentRect: { width } }]) }
}

function probe(initialWidth: number) {
  let width: ReturnType<typeof useElementWidth> | undefined
  const wrapper = mount(defineComponent({
    setup() {
      const target = ref<HTMLElement | null>(null)
      width = useElementWidth(target)
      return () => h('div', {
        ref: target,
        // jsdom 不做布局：用 getBoundingClientRect 的桩给出挂载时量到的宽度
        onVnodeMounted: (vnode: VNode) => {
          (vnode.el as HTMLElement).getBoundingClientRect = () => ({ width: initialWidth } as DOMRect)
        }
      }, String(width!.value))
    }
  }))
  return { wrapper, width: width! }
}

describe('useElementWidth', () => {
  const original = globalThis.ResizeObserver
  beforeEach(() => {
    FakeResizeObserver.instances = []
    globalThis.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver
  })
  afterEach(() => { globalThis.ResizeObserver = original })

  it('measures on mount and follows later resizes', async () => {
    const { wrapper, width } = probe(1280)
    expect(width.value).toBe(1280)

    FakeResizeObserver.instances[0]!.resize(900)
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toBe('900')
  })

  it('stops observing when the component goes away', () => {
    const { wrapper } = probe(1280)
    wrapper.unmount()

    expect(FakeResizeObserver.instances[0]!.disconnected).toBe(true)
  })

  it('still reports the mounted width where ResizeObserver is missing', () => {
    globalThis.ResizeObserver = undefined as unknown as typeof ResizeObserver

    expect(probe(640).width.value).toBe(640)
  })
})
