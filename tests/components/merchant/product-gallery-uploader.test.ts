/**
 * 商品主图与主图视频一体化网格上传组件测试。
 *
 * 验证同一网格内图片与可选介绍视频的并列方格布局、「我的文件」按类型选入、弹窗视频点播预览及移除行为，
 * 并确认商户侧不再残留旧版「媒体库」文案。
 */
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import ProductGalleryUploader from '../../../app/components/merchant/ProductGalleryUploader.vue'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    Teleport: true,
    ShowcaseVideoPlayer: {
      props: ['src', 'poster', 'title', 'active', 'testIdPrefix'],
      template: '<div :data-testid="`${testIdPrefix}-stub`" :data-src="src" :data-poster="poster" :data-active="String(active)" />'
    },
    MediaAssetLibraryDialog: {
      name: 'MediaAssetLibraryDialog',
      props: ['open', 'kind', 'multiple', 'usedIds'],
      emits: ['update:open', 'select', 'select-many'],
      template: '<div v-if="open" data-testid="media-library-stub" :data-kind="kind" :data-multiple="String(multiple)"><button type="button" data-testid="pick-video-asset" @click="$emit(\'select\', { id: \'5698\' })" /></div>'
    }
  }
}

describe('ProductGalleryUploader unified images and showcase video', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('merges showcase video into the main gallery grid, uses My Files wording, and previews video on demand', async () => {
    const wrapper = mount(ProductGalleryUploader, {
      props: {
        modelValue: ['/api/v1/media/5697/content'],
        videoUrl: '',
        productTitle: '《伟大战争：天角落日》'
      },
      global
    })

    expect(wrapper.text()).not.toContain('媒体库')
    expect(wrapper.text()).toContain('我的文件')
    // 顶部标题说明区不渲染任何重复操作按钮，所有上传与「从我的文件选择」入口均内聚在网格方格内
    expect(wrapper.get('h3').element.parentElement?.querySelectorAll('button').length ?? 0).toBe(0)
    expect(wrapper.find('[data-testid="merchant-product-image-add-tile"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="product-gallery-upload-btn"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="product-gallery-library-btn"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="product-video-dropzone"]').exists()).toBe(true)

    await wrapper.get('[data-testid="product-video-library-btn"]').trigger('click')
    const dialog = wrapper.get('[data-testid="media-library-stub"]')
    expect(dialog.attributes('data-kind')).toBe('VIDEO')
    expect(dialog.attributes('data-multiple')).toBe('false')

    await wrapper.get('[data-testid="pick-video-asset"]').trigger('click')
    expect(wrapper.emitted('update:videoUrl')?.[0]).toEqual(['/api/v1/media/5698/content'])

    await wrapper.setProps({ videoUrl: '/api/v1/media/5698/content' })
    expect(wrapper.find('[data-testid="product-video-preview-card"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="product-video-dropzone"]').exists()).toBe(false)

    await wrapper.get('[data-testid="product-video-open-preview"]').trigger('click')
    expect(wrapper.get('[data-testid="merchant-product-video-stub"]').attributes('data-src'))
      .toBe('/api/v1/media/5698/content')

    await wrapper.get('[data-testid="product-video-remove-btn"]').trigger('click')
    expect(wrapper.emitted('update:videoUrl')?.[1]).toEqual([''])
  })
})
