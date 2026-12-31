import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ImageLightbox from '../../../app/components/content/common/ImageLightbox.vue'
import { resolveImageDownloadFilename } from '../../../app/utils/imageDownload'
import { resetNuxtImportMocks, useI18n } from '../../mocks/nuxt-imports'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' }
  }
}

function mountLightbox(overrides: Partial<{
  images: Array<{ id: string; src: string; alt: string; thumbnail?: string; caption?: string }>
  index: number
  title: string
  allowDownload?: boolean
}> = {}) {
  return mount(ImageLightbox, {
    props: {
      images: [
        { id: 'img-1', src: '/media/starry-sky.png', alt: 'Starry Sky Illustration' }
      ],
      index: 0,
      title: 'Gallery Showcase',
      ...overrides
    },
    global
  })
}

describe('ImageLightbox download button', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders the download button with localized aria-label for loaded images', () => {
    const wrapper = mountLightbox()
    const button = wrapper.get('[data-testid="image-lightbox-download"]')
    expect(button.attributes('aria-label')).toBe('保存图片')
    expect(button.attributes('title')).toBe('保存图片')
    expect(button.get('span').attributes('data-icon')).toBe('i-lucide-download')

    const { setLocale } = useI18n()
    setLocale('en-US')
    const englishWrapper = mountLightbox()
    expect(englishWrapper.get('[data-testid="image-lightbox-download"]').attributes('aria-label')).toBe('Download image')
  })

  it('downloads the active image via blob and sets a derived filename on click', async () => {
    const blob = new Blob(['png-bytes'], { type: 'image/png' })
    const fetchMock = vi.fn(async () => new Response(blob, {
      status: 200,
      headers: { 'content-type': 'image/png' }
    }))
    vi.stubGlobal('fetch', fetchMock)

    const createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-image-url')
    const revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const clickedAnchors: Array<{ href: string; download: string; rel: string }> = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clickedAnchors.push({
        href: this.getAttribute('href') ?? '',
        download: this.download,
        rel: this.rel
      })
    })

    const wrapper = mountLightbox({
      images: [{ id: 'img-1', src: '/api/v1/media/42/content', alt: 'Sunset: Over/Sea' }]
    })

    await wrapper.get('[data-testid="image-lightbox-download"]').trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith('/api/v1/media/42/content', { credentials: 'same-origin' })
    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1)
    expect(clickedAnchors).toEqual([
      {
        href: 'blob:mock-image-url',
        download: 'Sunset- Over-Sea.png',
        rel: 'noopener'
      }
    ])

    wrapper.unmount()
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:mock-image-url')
  })

  it('falls back to opening a new tab when cross-origin fetch fails', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    vi.stubGlobal('fetch', fetchMock)
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)

    const wrapper = mountLightbox({
      images: [{ id: 'img-ext', src: 'https://cdn.example.com/art/cover.webp', alt: 'External Art' }]
    })

    await wrapper.get('[data-testid="image-lightbox-download"]').trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith('https://cdn.example.com/art/cover.webp', { credentials: 'omit' })
    expect(openSpy).toHaveBeenCalledWith('https://cdn.example.com/art/cover.webp', '_blank', 'noopener,noreferrer')
  })

  it('hides the download button when the image fails to load', async () => {
    const wrapper = mountLightbox()
    expect(wrapper.find('[data-testid="image-lightbox-download"]').exists()).toBe(true)

    await wrapper.get('.image-lightbox__image').trigger('error')

    expect(wrapper.find('[data-testid="image-lightbox-download"]').exists()).toBe(false)
  })

  it('hides the download button when allowDownload is false', () => {
    const wrapper = mountLightbox({ allowDownload: false })
    expect(wrapper.find('[data-testid="image-lightbox-download"]').exists()).toBe(false)
  })

  it('derives clean filenames from alt, title, URL, and contentType', () => {
    expect(resolveImageDownloadFilename('/uploads/hero.jpg?w=1200', { alt: 'Hero Banner' }))
      .toBe('Hero Banner.jpg')
    expect(resolveImageDownloadFilename('/api/v1/media/99/content', { title: 'My Gallery', index: 1, total: 3, contentType: 'image/webp' }))
      .toBe('My Gallery-2.webp')
    expect(resolveImageDownloadFilename('https://cdn.example.com/files/sketch%20final.png'))
      .toBe('sketch final.png')
    expect(resolveImageDownloadFilename('/api/v1/media/99/content', { contentType: 'image/jpeg' }))
      .toBe('image.jpg')
  })
})
