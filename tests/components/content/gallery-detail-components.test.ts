import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { mount } from '@vue/test-utils'
import GalleryDetailHeader from '../../../app/components/content/detail/GalleryDetailHeader.vue'
import GalleryImageCollection from '../../../app/components/content/detail/GalleryImageCollection.vue'
import { createEmptyGalleryDetail } from '../../../app/features/content/model/gallery-detail'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    Teleport: true
  }
}

describe('gallery detail components', () => {
  it('renders gallery metadata in unified header layout', () => {
    const detail = { ...createEmptyGalleryDetail('1'), title: 'Gallery', summary: 'Summary', views: '90', likes: '8', tags: ['Art'], images: [{ id: 'i', position: 0, title: '', caption: '', altText: 'Image', sourceUrl: '/image.jpg', thumbnailUrl: '/image.jpg', width: 600, height: 800 }] }
    const wrapper = mount(GalleryDetailHeader, { props: { detail }, global })
    expect(wrapper.get('[data-testid="gallery-detail-title"]').text()).toBe('Gallery')
    expect(wrapper.get('[data-testid="gallery-detail-summary"]').text()).toBe('Summary')
    expect(wrapper.text()).toContain('GALLERY')
    expect(wrapper.text()).toContain('90')
  })

  it('renders images incrementally and opens the lightbox overlay', async () => {
    const images = Array.from({ length: 30 }, (_, index) => ({ id: String(index), position: index, title: '', caption: '', altText: `Image ${index + 1}`, sourceUrl: `/image-${index}.jpg`, thumbnailUrl: `/thumb-${index}.jpg`, width: null, height: null }))
    const wrapper = mount(GalleryImageCollection, { props: { images, layoutStyle: 'MASONRY', title: 'Collection' }, global })
    expect(wrapper.findAll('[data-testid="gallery-detail-image"]')).toHaveLength(24)
    expect(wrapper.get('[data-testid="gallery-image-collection"] > div').attributes('data-layout')).toBe('MASONRY')
    await wrapper.get('[data-testid="gallery-load-more-images"]').trigger('click')
    expect(wrapper.findAll('[data-testid="gallery-detail-image"]')).toHaveLength(30)
    await wrapper.findAll('[data-testid="gallery-detail-image"]')[0]!.trigger('click')
    // get() 找不到即抛错，无需再断言 exists()
    const overlay = wrapper.get('.gallery-lightbox-overlay')
    expect(overlay.get('.gallery-lightbox__image').attributes('src')).toBe('/image-0.jpg')
    expect(overlay.findAll('button.gallery-lightbox__navigation')).toHaveLength(2)
  })

  it('keeps the active image contained by the fixed lightbox media viewport', () => {
    const source = readFileSync(resolve(process.cwd(), 'app/components/content/detail/GalleryImageCollection.vue'), 'utf8')
    expect(source).toContain('gallery-lightbox__content')
    expect(source).toContain('object-contain')
  })
})
