import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { vImageFailure } from '../../app/utils/image-failure'

const Harness = defineComponent({
  props: { src: { type: String, required: true }, onFailure: { type: Function, required: true } },
  directives: { imageFailure: vImageFailure },
  template: '<img v-image-failure="onFailure" :src="src" alt="">'
})

describe('image failure handling', () => {
  afterEach(() => vi.restoreAllMocks())

  it('reports an image that failed before hydration, without reporting the same source twice', async () => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(0)
    vi.spyOn(HTMLImageElement.prototype, 'currentSrc', 'get').mockReturnValue('/failed.jpg')
    const onFailure = vi.fn()
    const wrapper = mount(Harness, { props: { src: '/failed.jpg', onFailure } })

    expect(onFailure).toHaveBeenCalledWith('/failed.jpg')
    await wrapper.get('img').trigger('error')
    expect(onFailure).toHaveBeenCalledTimes(1)
    await wrapper.setProps({ src: '/another-failed.jpg' })
    expect(onFailure).toHaveBeenLastCalledWith('/another-failed.jpg')
    wrapper.unmount()
  })

  it('keeps a successfully cached image visible', () => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(400)
    const onFailure = vi.fn()
    const wrapper = mount(Harness, { props: { src: '/loaded.jpg', onFailure } })

    expect(onFailure).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('handles later failures and releases its listener when the image is removed', async () => {
    const onFailure = vi.fn()
    const wrapper = mount(Harness, { props: { src: '/slow.jpg', onFailure } })
    const image = wrapper.get('img').element
    await wrapper.get('img').trigger('error')
    expect(onFailure).toHaveBeenCalledWith('/slow.jpg')

    wrapper.unmount()
    image.setAttribute('src', '/removed.jpg')
    image.dispatchEvent(new Event('error'))
    expect(onFailure).toHaveBeenCalledTimes(1)
  })
})
