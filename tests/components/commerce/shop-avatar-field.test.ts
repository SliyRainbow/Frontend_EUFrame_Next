/**
 * 店铺设置里的头像一栏。
 *
 * 钉住：没设时预览店主头像；选图 → 裁成正方形 → 上传，上传得到的地址交回表单（不自己保存）；
 * 上传失败就地提示、表单值不变；设过的才给「恢复默认」，点了交回空串；未保存时提示保存后生效。
 */
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import ShopAvatarField from '../../../app/components/commerce/ShopAvatarField.vue'

// 裁剪器是重型画布组件：换成只记录入参、由用例决定何时交出裁好的图的替身
const cropper = vi.hoisted(() => ({ lastProps: null as Record<string, unknown> | null, emitCropped: null as ((blob: Blob) => void) | null }))
vi.mock('../../../app/components/shared/ImageCropperDialog.vue', () => ({
  default: defineComponent({
    name: 'ImageCropperDialog',
    props: ['open', 'file', 'aspectRatio', 'maxOutputSize', 'outputMime', 'title'],
    emits: ['cropped', 'update:open'],
    setup(props, { emit }) {
      return () => {
        cropper.lastProps = { ...props }
        cropper.emitCropped = (blob: Blob) => emit('cropped', blob)
        return h('div', { 'data-testid': 'cropper-stub' })
      }
    }
  })
}))

const uploader = vi.hoisted(() => ({ upload: vi.fn() }))
vi.mock('../../../app/composables/ui/useFileUpload', async () => {
  const { ref } = await import('vue')
  return { useFileUpload: () => ({ upload: uploader.upload, uploading: ref(false) }) }
})

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' } } }

function field(props: Partial<{ modelValue: string, fallbackUrl: string | null, unsaved: boolean }> = {}) {
  return mount(ShopAvatarField, {
    props: { modelValue: '', fallbackUrl: 'https://cdn.example.com/owner.png', shopName: '夜流的小铺', unsaved: false, ...props },
    global
  })
}

async function pickAndCrop(wrapper: ReturnType<typeof field>) {
  const input = wrapper.get('[data-testid="shop-avatar-input"]')
  const file = new File(['x'], 'photo.png', { type: 'image/png' })
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  await input.trigger('change')
  expect(cropper.lastProps).toMatchObject({ open: true, file, aspectRatio: 1, maxOutputSize: 512 })
  cropper.emitCropped!(new Blob(['cropped'], { type: 'image/jpeg' }))
  await flushPromises()
}

describe('ShopAvatarField', () => {
  beforeEach(() => {
    uploader.upload.mockReset()
    cropper.lastProps = null
  })

  it('previews the owner\'s avatar while the shop has none, and offers no reset', () => {
    const wrapper = field()

    expect(wrapper.get('img').attributes('src')).toBe('https://cdn.example.com/owner.png')
    expect(wrapper.get('[data-testid="shop-avatar-upload"]').text()).toBe('上传头像')
    expect(wrapper.find('[data-testid="shop-avatar-reset"]').exists()).toBe(false)
  })

  it('uploads the cropped square and hands the address back to the form', async () => {
    uploader.upload.mockResolvedValue('/api/uploads/2026/09/24/shop.jpg')
    const wrapper = field()

    await pickAndCrop(wrapper)

    const [uploaded] = uploader.upload.mock.calls[0] as [File]
    expect(uploaded.type).toBe('image/jpeg')
    expect(wrapper.emitted('update:modelValue')).toEqual([['/api/uploads/2026/09/24/shop.jpg']])
  })

  it('shows an upload failure in place and leaves the form value alone', async () => {
    uploader.upload.mockRejectedValue(new Error('图片超过 5MB 限制'))
    const wrapper = field()

    await pickAndCrop(wrapper)

    expect(wrapper.get('[data-testid="shop-avatar-error"]').text()).toBe('图片超过 5MB 限制')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('previews and offers to reset a custom avatar, and says when it is not saved yet', async () => {
    const wrapper = field({ modelValue: 'https://cdn.example.com/shop.png', unsaved: true })

    expect(wrapper.get('img').attributes('src')).toBe('https://cdn.example.com/shop.png')
    expect(wrapper.get('[data-testid="shop-avatar-upload"]').text()).toBe('更换头像')
    expect(wrapper.get('[data-testid="shop-avatar-unsaved"]').text()).toBe('新头像保存后生效')

    await wrapper.get('[data-testid="shop-avatar-reset"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')).toEqual([['']])
  })
})
