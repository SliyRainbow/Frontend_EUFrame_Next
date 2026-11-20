import { mount } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import { useCarouselSwipe } from '../../app/composables/ui/useCarouselSwipe'

function createSwipe() {
  const enabled = ref(true)
  const onSwipe = vi.fn()
  let api!: ReturnType<typeof useCarouselSwipe>
  const wrapper = mount(defineComponent({
    setup() { api = useCarouselSwipe({ enabled, onSwipe }); return { handlers: api.handlers } },
    template: '<div v-bind="handlers"><a href="/work">封面</a><button>操作</button><div data-carousel-swipe-ignore><a href="/tag">标签</a></div></div>'
  }))
  const pointer = { pointerType: 'touch', pointerId: 1, isPrimary: true, clientX: 160, clientY: 80 }
  return { wrapper, api, enabled, onSwipe, pointer }
}

it('switches once per horizontal swipe and suppresses only its generated pointer click', async () => {
  const { wrapper, api, onSwipe, pointer } = createSwipe()
  try {
    const cover = wrapper.get('a')
    await cover.trigger('pointerdown', pointer)
    expect(api.interacting.value).toBe(true)
    await cover.trigger('pointermove', { ...pointer, clientX: 70 })
    await cover.trigger('lostpointercapture', pointer)
    expect(api.interacting.value).toBe(true)
    await cover.trigger('pointerup', { ...pointer, clientX: 60 })
    expect(onSwipe).toHaveBeenCalledExactlyOnceWith(1)
    expect(api.interacting.value).toBe(false)
    const click = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })
    cover.element.dispatchEvent(click)
    expect(click.defaultPrevented).toBe(true)
    await cover.trigger('pointerdown', pointer)
    await cover.trigger('pointerup', pointer)
    const tap = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })
    cover.element.dispatchEvent(tap)
    expect(tap.defaultPrevented).toBe(false)
    await cover.trigger('pointerdown', pointer)
    await cover.trigger('pointerup', { ...pointer, clientX: 240 })
    expect(onSwipe).toHaveBeenLastCalledWith(-1)
    const keyboard = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 })
    cover.element.dispatchEvent(keyboard)
    expect(keyboard.defaultPrevented).toBe(false)
  } finally { wrapper.unmount() }
})

it('leaves vertical scrolling, short touches, mouse dragging and controls unchanged', async () => {
  const { wrapper, api, onSwipe, pointer } = createSwipe()
  try {
    const cover = wrapper.get('a')
    await cover.trigger('pointerdown', pointer)
    await cover.trigger('pointermove', { ...pointer, clientX: 150, clientY: 120 })
    await cover.trigger('pointerup', { ...pointer, clientX: 50, clientY: 130 })
    await cover.trigger('pointerdown', pointer)
    await cover.trigger('pointerup', { ...pointer, clientX: 140 })
    await cover.trigger('pointerdown', { ...pointer, pointerType: 'mouse' })
    await cover.trigger('pointerup', { ...pointer, pointerType: 'mouse', clientX: 40 })
    for (const control of [wrapper.get('button'), wrapper.get('[data-carousel-swipe-ignore] a')]) {
      await control.trigger('pointerdown', pointer)
      expect(api.interacting.value).toBe(false)
      await control.trigger('pointerup', { ...pointer, clientX: 40 })
    }
    expect(onSwipe).not.toHaveBeenCalled()
  } finally { wrapper.unmount() }
})

it('cancels interrupted, multi-touch and disabled gestures without retaining interaction state', async () => {
  const { wrapper, api, enabled, onSwipe, pointer } = createSwipe()
  try {
    const cover = wrapper.get('a')
    await cover.trigger('pointerdown', pointer)
    await cover.trigger('pointercancel', pointer)
    await cover.trigger('pointerup', { ...pointer, clientX: 40 })
    await cover.trigger('pointerdown', pointer)
    await cover.trigger('pointerdown', { ...pointer, pointerId: 2, isPrimary: false })
    await cover.trigger('pointerup', { ...pointer, clientX: 40 })
    await cover.trigger('pointerdown', pointer)
    enabled.value = false
    await wrapper.vm.$nextTick()
    await cover.trigger('pointerup', { ...pointer, clientX: 40 })
    await cover.trigger('pointerdown', pointer)
    expect(api.interacting.value).toBe(false)
    expect(onSwipe).not.toHaveBeenCalled()
  } finally { wrapper.unmount() }
})
