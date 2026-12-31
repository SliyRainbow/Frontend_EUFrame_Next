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

  it('preserves keyboard focus with aria-disabled="true" and blocks duplicate clicks while downloading', async () => {
    let resolveFetch!: (value: Response) => void
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => {
      resolveFetch = resolve
    }))
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-focus-url')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    const wrapper = mount(ImageLightbox, {
      attachTo: document.body,
      props: {
        images: [{ id: 'img-1', src: '/media/starry-sky.png', alt: 'Starry Sky Illustration' }],
        index: 0,
        title: 'Gallery Showcase'
      },
      global
    })

    const button = wrapper.get('[data-testid="image-lightbox-download"]')
    const buttonEl = button.element as HTMLButtonElement
    buttonEl.focus()
    expect(document.activeElement).toBe(buttonEl)
    expect(button.attributes('aria-disabled')).toBeUndefined()
    expect(button.attributes('disabled')).toBeUndefined()

    await button.trigger('click')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(button.attributes('disabled')).toBeUndefined()
    expect(button.attributes('aria-disabled')).toBe('true')
    expect(button.attributes('aria-busy')).toBe('true')
    expect(document.activeElement).toBe(buttonEl)

    // Duplicate click / keyboard activation while aria-disabled="true" must not trigger another fetch
    await button.trigger('keydown', { key: 'Enter' })
    await button.trigger('click')
    await button.trigger('keydown', { key: ' ' })
    await button.trigger('click')
    expect(fetchMock).toHaveBeenCalledTimes(1)

    resolveFetch(new Response(new Blob(['png-bytes'], { type: 'image/png' }), {
      status: 200,
      headers: { 'content-type': 'image/png' }
    }))
    await flushPromises()

    expect(button.attributes('aria-disabled')).toBeUndefined()
    expect(button.attributes('aria-busy')).toBeUndefined()
    expect(document.activeElement).toBe(buttonEl)
    wrapper.unmount()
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

function mockStageGeometry(wrapper: ReturnType<typeof mountLightbox>, stageWidth = 400, stageHeight = 300, imageWidth = 400, imageHeight = 300) {
  const stageEl = wrapper.get('.image-lightbox__stage').element
  const imgEl = wrapper.get('.image-lightbox__image').element
  Object.defineProperty(stageEl, 'clientWidth', { value: stageWidth, configurable: true })
  Object.defineProperty(stageEl, 'clientHeight', { value: stageHeight, configurable: true })
  Object.defineProperty(imgEl, 'offsetWidth', { value: imageWidth, configurable: true })
  Object.defineProperty(imgEl, 'offsetHeight', { value: imageHeight, configurable: true })
}

describe('ImageLightbox pan, zoom, and keyboard controls', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders localized zoom controls and announces zoom changes via aria-live="polite"', async () => {
    const wrapper = mountLightbox()
    mockStageGeometry(wrapper)

    const zoomOutBtn = wrapper.get('[data-testid="image-lightbox-zoom-out"]')
    const zoomInBtn = wrapper.get('[data-testid="image-lightbox-zoom-in"]')
    const resetBtn = wrapper.get('[data-testid="image-lightbox-zoom-reset"]')
    const status = wrapper.get('[data-testid="image-lightbox-zoom-status"]')

    expect(zoomOutBtn.attributes('aria-label')).toBe('缩小图片')
    expect(zoomInBtn.attributes('aria-label')).toBe('放大图片')
    expect(resetBtn.attributes('aria-label')).toBe('还原缩放')
    expect(status.attributes('aria-live')).toBe('polite')
    expect(zoomOutBtn.attributes('disabled')).toBeDefined()
    expect(resetBtn.attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="image-lightbox-pan-controls"]').exists()).toBe(false)

    await zoomInBtn.trigger('click')
    expect(wrapper.get('.image-lightbox__image').attributes('style')).toContain('scale(1.5)')
    expect(status.text()).toBe('当前缩放 150%')
    expect(zoomOutBtn.attributes('disabled')).toBeUndefined()
    expect(resetBtn.attributes('disabled')).toBeUndefined()
    expect(wrapper.find('[data-testid="image-lightbox-pan-controls"]').exists()).toBe(true)

    await zoomOutBtn.trigger('click')
    expect(wrapper.get('.image-lightbox__image').attributes('style')).toContain('scale(1)')
    expect(status.text()).toBe('当前缩放 100%')
    expect(wrapper.find('[data-testid="image-lightbox-pan-controls"]').exists()).toBe(false)

    await zoomInBtn.trigger('click')
    await resetBtn.trigger('click')
    expect(wrapper.get('.image-lightbox__image').attributes('style')).toContain('translate(0px,0px) scale(1)')
    expect(status.text()).toBe('缩放已还原为 100%')

    const { setLocale } = useI18n()
    setLocale('en-US')
    const enWrapper = mountLightbox()
    mockStageGeometry(enWrapper)
    expect(enWrapper.get('[data-testid="image-lightbox-zoom-out"]').attributes('aria-label')).toBe('Zoom out')
    expect(enWrapper.get('[data-testid="image-lightbox-zoom-in"]').attributes('aria-label')).toBe('Zoom in')
    expect(enWrapper.get('[data-testid="image-lightbox-zoom-reset"]').attributes('aria-label')).toBe('Reset zoom')

    await enWrapper.get('[data-testid="image-lightbox-zoom-in"]').trigger('click')
    expect(enWrapper.get('[data-testid="image-lightbox-zoom-status"]').text()).toBe('Zoom 150%')
    expect(enWrapper.get('[data-testid="image-lightbox-pan-up"]').attributes('aria-label')).toBe('Pan up')
    expect(enWrapper.get('[data-testid="image-lightbox-pan-down"]').attributes('aria-label')).toBe('Pan down')
    expect(enWrapper.get('[data-testid="image-lightbox-pan-left"]').attributes('aria-label')).toBe('Pan left')
    expect(enWrapper.get('[data-testid="image-lightbox-pan-right"]').attributes('aria-label')).toBe('Pan right')

    await enWrapper.get('[data-testid="image-lightbox-zoom-reset"]').trigger('click')
    expect(enWrapper.get('[data-testid="image-lightbox-zoom-status"]').text()).toBe('Zoom reset to 100%')
  })

  it('pans zoomed image with directional buttons clamped to viewport bounds and hides controls on error', async () => {
    const wrapper = mountLightbox()
    mockStageGeometry(wrapper, 400, 300, 400, 300)

    await wrapper.get('[data-testid="image-lightbox-zoom-in"]').trigger('click')
    // At scale=1.5: roomX = (400*1.5 - 400)/2 = 100, roomY = (300*1.5 - 300)/2 = 75
    await wrapper.get('[data-testid="image-lightbox-pan-up"]').trigger('click')
    expect(wrapper.get('.image-lightbox__image').attributes('style')).toContain('translate(0px,64px) scale(1.5)')

    // Second pan up clamps at roomY = 75
    await wrapper.get('[data-testid="image-lightbox-pan-up"]').trigger('click')
    expect(wrapper.get('.image-lightbox__image').attributes('style')).toContain('translate(0px,75px) scale(1.5)')

    await wrapper.get('[data-testid="image-lightbox-pan-left"]').trigger('click')
    expect(wrapper.get('.image-lightbox__image').attributes('style')).toContain('translate(64px,75px) scale(1.5)')

    await wrapper.get('[data-testid="image-lightbox-pan-right"]').trigger('click')
    expect(wrapper.get('.image-lightbox__image').attributes('style')).toContain('translate(0px,75px) scale(1.5)')

    await wrapper.get('[data-testid="image-lightbox-pan-down"]').trigger('click')
    expect(wrapper.get('.image-lightbox__image').attributes('style')).toContain('translate(0px,11px) scale(1.5)')

    await wrapper.get('.image-lightbox__image').trigger('error')
    expect(wrapper.find('[data-testid="image-lightbox-pan-controls"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="image-lightbox-zoom-in"]').exists()).toBe(false)
  })

  it('switches images with ArrowLeft/ArrowRight at scale 1 and pans/zooms with keyboard when zoomed', async () => {
    const wrapper = mountLightbox({
      images: [
        { id: 'img-1', src: '/media/one.png', alt: 'One' },
        { id: 'img-2', src: '/media/two.png', alt: 'Two' }
      ],
      index: 0
    })
    mockStageGeometry(wrapper, 400, 300, 400, 300)

    const dialog = wrapper.get('dialog')
    await dialog.trigger('keydown', { key: 'ArrowRight' })
    expect(wrapper.emitted('select')).toEqual([[1]])

    await dialog.trigger('keydown', { key: 'ArrowLeft' })
    expect(wrapper.emitted('select')).toEqual([[1], [1]])

    // Zoom in with '+' and '='
    await dialog.trigger('keydown', { key: '+' })
    expect(wrapper.get('.image-lightbox__image').attributes('style')).toContain('scale(1.5)')
    await dialog.trigger('keydown', { key: '=' })
    expect(wrapper.get('.image-lightbox__image').attributes('style')).toContain('scale(2)')

    // Arrows now pan instead of switching images
    await dialog.trigger('keydown', { key: 'ArrowLeft' })
    expect(wrapper.emitted('select')).toHaveLength(2)
    expect(wrapper.get('.image-lightbox__image').attributes('style')).toContain('translate(64px,0px) scale(2)')

    await dialog.trigger('keydown', { key: 'ArrowDown' })
    expect(wrapper.get('.image-lightbox__image').attributes('style')).toContain('translate(64px,-64px) scale(2)')

    // Zoom out with '-'
    await dialog.trigger('keydown', { key: '-' })
    expect(wrapper.get('.image-lightbox__image').attributes('style')).toContain('scale(1.5)')

    // Modifier keys are ignored
    await dialog.trigger('keydown', { key: '+', ctrlKey: true })
    expect(wrapper.get('.image-lightbox__image').attributes('style')).toContain('scale(1.5)')

    // Reset with '0'
    await dialog.trigger('keydown', { key: '0' })
    expect(wrapper.get('.image-lightbox__image').attributes('style')).toContain('translate(0px,0px) scale(1)')
    expect(wrapper.get('[data-testid="image-lightbox-zoom-status"]').text()).toBe('缩放已还原为 100%')
  })
})

