/**
 * 商品详情主舞台媒体画廊组件测试。
 *
 * 验证配置主图介绍视频时首屏默认展示视频舞台、左上角「视频 / 图册」双态切换、缩略图轨视频首格入口，
 * 以及买家切换带规格图的款式时自动切至对应规格图并支持随时切回视频。
 */
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import ProductImageGallery from '../../../app/components/commerce/ProductImageGallery.vue'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    ShowcaseVideoPlayer: {
      props: ['src', 'poster', 'title', 'active', 'testIdPrefix'],
      template: '<div :data-testid="`${testIdPrefix}-stub`" :data-src="src" :data-poster="poster" :data-active="String(active)" />'
    },
    ImageLightbox: true
  }
}

describe('ProductImageGallery showcase video integration', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('defaults to showcase video stage when videoUrl is configured and toggles cleanly to photos', async () => {
    const wrapper = mount(ProductImageGallery, {
      props: {
        productId: '112',
        title: '《伟大战争：天角落日》',
        coverUrl: '/api/v1/media/5697/content',
        videoUrl: '/api/v1/media/5698/content',
        imageUrls: ['/api/v1/media/5697/content', '/api/v1/media/9840/content'],
        skuId: 's1',
        skuImageUrl: '/api/v1/media/5697/content'
      },
      global
    })

    const videoStage = wrapper.get('[data-testid="market-detail-video-stub"]')
    expect(videoStage.attributes('data-src')).toBe('/api/v1/media/5698/content')
    expect(videoStage.attributes('data-poster')).toBe('/api/v1/media/5697/content')
    expect(wrapper.get('[data-testid="market-detail-mode-video"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-testid="market-detail-gallery-video"]').attributes('aria-current')).toBe('true')

    await wrapper.get('[data-testid="market-detail-mode-photos"]').trigger('click')
    expect(wrapper.find('[data-testid="market-detail-video-stub"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="market-detail-cover"]').attributes('src')).toBe('/api/v1/media/5697/content')

    await wrapper.get('[data-testid="market-detail-gallery-video"]').trigger('click')
    expect(wrapper.find('[data-testid="market-detail-video-stub"]').exists()).toBe(true)
  })

  it('automatically switches from video stage to variant image when buyer selects another SKU with an image', async () => {
    const wrapper = mount(ProductImageGallery, {
      props: {
        productId: '112',
        title: '《伟大战争：天角落日》',
        coverUrl: '/api/v1/media/5697/content',
        videoUrl: '/api/v1/media/5698/content',
        imageUrls: ['/api/v1/media/5697/content', '/api/v1/media/9840/content'],
        skuId: 's1',
        skuImageUrl: null
      },
      global
    })

    expect(wrapper.find('[data-testid="market-detail-video-stub"]').exists()).toBe(true)

    await wrapper.setProps({
      skuId: 's2',
      skuImageUrl: '/api/v1/media/9840/content'
    })

    expect(wrapper.find('[data-testid="market-detail-video-stub"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="market-detail-cover"]').attributes('src')).toBe('/api/v1/media/9840/content')
  })
})
