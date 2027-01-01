import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { mount, type DOMWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import GalleryImageCollection from '../../../app/components/content/detail/GalleryImageCollection.vue'
import type { GalleryImageView } from '../../../app/features/content/model/galleryDetail'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    Teleport: true
  }
}

function images(count: number): GalleryImageView[] {
  return Array.from({ length: count }, (_, index) => ({
    id: String(index), position: index, title: '', caption: '', altText: `Image ${index + 1}`,
    sourceUrl: `/image-${index}.jpg`, thumbnailUrl: `/thumb-${index}.jpg`, width: null, height: null
  }))
}

async function finishImage(image: Pick<DOMWrapper<HTMLImageElement>, 'element' | 'trigger'>, width = 600, height = 400) {
  Object.defineProperties(image.element, {
    naturalWidth: { configurable: true, value: width },
    naturalHeight: { configurable: true, value: height },
    complete: { configurable: true, value: true }
  })
  await image.trigger('load')
}

describe('gallery detail components', () => {
  beforeEach(() => vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false))
  afterEach(() => vi.restoreAllMocks())

  it('renders images incrementally and opens the lightbox overlay', async () => {
    const wrapper = mount(GalleryImageCollection, { props: { images: images(30), layoutStyle: 'MASONRY', title: 'Collection' }, global })
    expect(wrapper.findAll('[data-testid="gallery-detail-image"]')).toHaveLength(24)
    expect(wrapper.find('[data-testid="gallery-image-count"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="gallery-image-skeleton"]')).toHaveLength(24)
    expect(wrapper.get('[data-testid="gallery-image-collection"] > div').attributes('data-layout')).toBe('MASONRY')
    await wrapper.get('[data-testid="gallery-load-more-images"]').trigger('click')
    expect(wrapper.findAll('[data-testid="gallery-detail-image"]')).toHaveLength(30)
    await finishImage(wrapper.findAll<HTMLImageElement>('img')[0]!)
    await wrapper.findAll('[data-testid="gallery-detail-image"]')[0]!.trigger('click')
    await vi.dynamicImportSettled()
    await nextTick()
    // get() 找不到即抛错，无需再断言 exists()
    const overlay = wrapper.get('dialog')
    expect(overlay.get('.image-lightbox__image').attributes('src')).toBe('/image-0.jpg')
    expect(overlay.findAll('button.image-lightbox__step')).toHaveLength(2)
  })

  it('reserves known proportions and a square fallback until each image finishes', async () => {
    const entries = images(3)
    entries[0] = { ...entries[0]!, width: 600, height: 800 }
    entries[2] = { ...entries[2]!, width: Number.POSITIVE_INFINITY, height: 0 }
    const wrapper = mount(GalleryImageCollection, { props: { images: entries, layoutStyle: 'GRID', title: 'Collection' }, global })
    const frames = wrapper.findAll<HTMLElement>('[data-testid="gallery-image-frame"]')
    const sources = wrapper.findAll<HTMLImageElement>('img')
    expect(frames[0]!.element.style.aspectRatio).toBe('600 / 800')
    expect(frames[1]!.element.style.aspectRatio).toBe('1 / 1')
    expect(frames[2]!.element.style.aspectRatio).toBe('1 / 1')
    expect(sources[0]!.attributes()).toMatchObject({ width: '600', height: '800', loading: 'eager', fetchpriority: 'high' })
    expect(sources[1]!.attributes('loading')).toBe('lazy')
    expect(sources[2]!.attributes('width')).toBeUndefined()
    await finishImage(sources[0]!, 600, 800)
    expect(wrapper.findAll('[data-testid="gallery-image-skeleton"]')).toHaveLength(2)
    await finishImage(sources[1]!, 900, 600)
    expect(frames[1]!.element.style.aspectRatio).toBe('900 / 600')
    expect(sources[1]!.classes()).not.toContain('opacity-0')
  })

  it('retries a failed image in its own position without opening the lightbox', async () => {
    const wrapper = mount(GalleryImageCollection, { props: { images: images(2), layoutStyle: 'GRID', title: 'Collection' }, global })
    const first = wrapper.findAll('[data-testid="gallery-detail-image"]')[0]!
    await first.get('img').trigger('error')
    expect(first.get('[data-testid="load-error-state"]').text()).toContain('图片加载失败')
    expect(first.find('[data-testid="gallery-image-skeleton"]').exists()).toBe(false)
    await first.get('[data-testid="gallery-image-retry-0"]').trigger('click')
    expect(first.get('img').attributes('src')).toBe('/thumb-0.jpg')
    expect(first.find('[data-testid="gallery-image-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('dialog').exists()).toBe(false)
    await finishImage(first.get<HTMLImageElement>('img'))
    expect(first.find('[data-testid="load-error-state"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="gallery-image-skeleton"]')).toHaveLength(1)
  })

  it('uses the displayed thumbnail dimensions while preserving the original for the lightbox', async () => {
    const wrapper = mount(GalleryImageCollection, {
      props: { images: [{ ...images(1)[0]!, width: 600, height: 800, thumbnailWidth: 200, thumbnailHeight: 100 }], layoutStyle: 'GRID', title: 'Collection' }, global
    })
    const frame = wrapper.get<HTMLElement>('[data-testid="gallery-image-frame"]')
    expect(frame.element.style.aspectRatio).toBe('200 / 100')
    await finishImage(wrapper.get<HTMLImageElement>('img'), 200, 100)
    expect(frame.element.style.aspectRatio).toBe('200 / 100')
    await wrapper.get('[data-testid="gallery-detail-image"]').trigger('click')
    await vi.dynamicImportSettled()
    await nextTick()
    expect(wrapper.get('.image-lightbox__image').attributes('src')).toBe('/image-0.jpg')
  })

  it('synchronizes successfully cached images even when their load event preceded mounting', async () => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(800)
    vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(600)
    const wrapper = mount(GalleryImageCollection, { props: { images: images(1), layoutStyle: 'GRID', title: 'Collection' }, global })
    await nextTick()
    expect(wrapper.find('[data-testid="gallery-image-skeleton"]').exists()).toBe(false)
    expect(wrapper.get('img').classes()).not.toContain('opacity-0')
    expect(wrapper.get<HTMLElement>('[data-testid="gallery-image-frame"]').element.style.aspectRatio).toBe('800 / 600')
  })

  it('reports an image failure that occurred before hydration', async () => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(0)
    vi.spyOn(HTMLImageElement.prototype, 'currentSrc', 'get').mockReturnValue('/thumb-0.jpg')
    const wrapper = mount(GalleryImageCollection, { props: { images: images(1), layoutStyle: 'GRID', title: 'Collection' }, global })
    await nextTick()
    expect(wrapper.find('[data-testid="gallery-image-skeleton"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="gallery-image-retry-0"]').exists()).toBe(true)
  })

  it('resets image state when a source changes while its image id stays the same', async () => {
    const wrapper = mount(GalleryImageCollection, { props: { images: images(1), layoutStyle: 'GRID', title: 'Collection' }, global })
    const oldImage = wrapper.get<HTMLImageElement>('img')
    await finishImage(oldImage)
    await wrapper.get('[data-testid="gallery-detail-image"]').trigger('click')
    await wrapper.setProps({ images: [{ ...images(1)[0]!, sourceUrl: '/new-image.jpg', thumbnailUrl: '/new-thumb.jpg' }] })
    await oldImage.trigger('load')
    expect(wrapper.find('dialog').exists()).toBe(false)
    expect(wrapper.get('img').attributes('src')).toBe('/new-thumb.jpg')
    expect(wrapper.find('[data-testid="gallery-image-skeleton"]').exists()).toBe(true)
  })

  it('makes all slideshow images discoverable without expanding the page into a grid', async () => {
    const wrapper = mount(GalleryImageCollection, { props: { images: images(3), layoutStyle: 'SLIDESHOW', title: 'Collection' }, global })
    expect(wrapper.findAll('[data-testid="gallery-detail-image"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="gallery-view-all-images"]').text()).toContain('3')
    await wrapper.get('[data-testid="gallery-view-all-images"]').trigger('click')
    await vi.dynamicImportSettled()
    await nextTick()
    const dialog = wrapper.get('dialog')
    await dialog.findAll('button.image-lightbox__step')[1]!.trigger('click')
    expect(dialog.get('.image-lightbox__image').attributes('src')).toBe('/image-1.jpg')
  })

  it('distinguishes an empty gallery and unavailable source from loading pictures', () => {
    const wrapper = mount(GalleryImageCollection, { props: { images: [], layoutStyle: 'GRID', title: 'Collection' }, global })
    expect(wrapper.find('[data-testid="gallery-images-empty"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="gallery-image-count"]').exists()).toBe(false)
    const unavailable = mount(GalleryImageCollection, { props: { images: [{ ...images(1)[0]!, sourceUrl: '', thumbnailUrl: '' }], layoutStyle: 'GRID', title: 'Collection' }, global })
    expect(unavailable.find('[data-testid="load-error-state"]').exists()).toBe(true)
    expect(unavailable.find('[data-testid="gallery-image-skeleton"]').exists()).toBe(false)
    expect(unavailable.find('[data-testid="gallery-image-retry-0"]').exists()).toBe(false)
  })

  it('keeps the active image contained by the fixed lightbox media viewport', () => {
    const source = readFileSync(resolve(process.cwd(), 'app/components/content/common/ImageLightbox.vue'), 'utf8')
    expect(source).toContain('image-lightbox__stage')
    expect(source).toContain('object-fit: contain')
  })

  it('windows filmstrip thumbnails and prioritizes the active image on large galleries', async () => {
    const wrapper = mount(GalleryImageCollection, { props: { images: images(60), layoutStyle: 'GRID', title: 'Large Collection' }, global })
    const firstImg = wrapper.findAll<HTMLImageElement>('img')[0]!
    await finishImage(firstImg, 1200, 1600)
    await wrapper.findAll('[data-testid="gallery-detail-image"]')[0]!.trigger('click')
    await vi.dynamicImportSettled()
    await nextTick()

    const overlay = wrapper.get('dialog')
    await overlay.get('[data-testid="image-lightbox-toggle"]').trigger('click')
    const strip = overlay.get('[data-testid="image-lightbox-strip"]')
    const thumbs = strip.findAll('button.image-lightbox__thumb')
    expect(thumbs.length).toBeLessThan(60)
    expect(thumbs.length).toBeGreaterThanOrEqual(24)

    // Before the main lightbox original finishes loading, uncached neighbor thumbnails defer network requests.
    expect(thumbs[0]!.find('img').exists()).toBe(true)
    expect(thumbs[1]!.find('img').exists()).toBe(false)

    await finishImage(overlay.get<HTMLImageElement>('.image-lightbox__image'), 2400, 3200)
    expect(strip.findAll('button.image-lightbox__thumb')[1]!.get('img').attributes('src')).toBe('/thumb-1.jpg')
  })
})
