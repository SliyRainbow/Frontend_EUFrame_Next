import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import RichTextContent from '../../../app/components/common/RichTextContent.vue'
import ImageLightboxHost from '../../../app/components/content/common/ImageLightboxHost.vue'
import ForumRichText from '../../../app/components/forum/ForumRichText.vue'
import { useImageLightbox } from '../../../app/composables/ui/useImageLightbox'
import { resetNuxtImportMocks, setMockRoute } from '../../mocks/nuxt-imports'

describe('native reading disclosures', () => {
  it('applies the same display policy to a comment passed directly to the renderer', () => {
    const markup = '<p class="old-layout" data-editor="old"><span data-mention="12">@作者</span> [g=经典/qiang.gif]</p>'
    const wrapper = mount(RichTextContent, { props: { html: markup, variant: 'comment' } })
    expect(wrapper.get('a').attributes('href')).toBe('/user/12')
    expect(wrapper.get('img').attributes('data-smiley')).toBe('经典')
    expect(wrapper.find('.old-layout, [data-editor]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('keeps collapsible content native and toggles spoiler text by pointer and keyboard', async () => {
    const wrapper = mount(RichTextContent, { props: { html: '<details><summary>Notes</summary><div data-details-body=""><p>Explanation</p></div></details><p>Ending: <span data-spoiler="">Twist</span>.</p>' } })
    expect(wrapper.get('details').attributes('open')).toBeUndefined()
    expect(wrapper.get('summary').text()).toBe('Notes')
    const spoiler = wrapper.get('[data-spoiler]')
    expect(spoiler.attributes('aria-expanded')).toBe('false')
    await spoiler.trigger('click')
    expect(spoiler.attributes('aria-expanded')).toBe('true')
    await spoiler.trigger('keydown', { key: 'Enter' })
    expect(spoiler.attributes('aria-expanded')).toBe('false')
    await spoiler.trigger('keydown', { key: ' ' })
    expect(spoiler.attributes('data-revealed')).toBeDefined()
    wrapper.unmount()
  })

  it('does not carry revealed state into a changed body or publish spoilers in a plain preview', async () => {
    const wrapper = mount(RichTextContent, { props: { html: '<p>Read <span data-spoiler="">First</span></p>' } })
    await wrapper.get('[data-spoiler]').trigger('click')
    await wrapper.setProps({ html: '<p>Read <span data-spoiler="">Second</span></p>' })
    expect(wrapper.get('[data-spoiler]').attributes('aria-expanded')).toBe('false')
    await wrapper.setProps({ plain: true })
    expect(wrapper.text()).toBe('Read')
    wrapper.unmount()
  })

  it('opens the shared lightbox for visible content images while excluding smilies, links, and undisclosed spoilers', async () => {
    resetNuxtImportMocks()
    const html = [
      '<p><img src="/api/content/media-assets/101/content" alt="截图一"></p>',
      '<p><a href="https://example.com"><img src="/api/content/media-assets/102/content" alt="外链图片"></a></p>',
      '<p>[g=经典/qiang.gif]</p>',
      '<details><summary>隐藏截图</summary><div data-details-body=""><p><img src="/api/content/media-assets/103/content" alt="折叠内截图"></p></div></details>',
      '<p><span data-spoiler=""><img src="/api/content/media-assets/104/content" alt="剧透截图"></span></p>',
      '<p><img src="/api/content/media-assets/105/content" alt="截图二"></p>'
    ].join('')
    const wrapper = mount(RichTextContent, { props: { html, variant: 'comment' } })
    const { lightbox, closeImageLightbox } = useImageLightbox()

    // Smiley and linked images must not trigger the lightbox.
    await wrapper.get('img[data-smiley]').trigger('click')
    expect(lightbox.value.open).toBe(false)
    await wrapper.get('a img').trigger('click')
    expect(lightbox.value.open).toBe(false)

    // First click on a concealed spoiler reveals the spoiler without opening the image.
    const spoilerImg = wrapper.get('[data-spoiler] img')
    await spoilerImg.trigger('click')
    expect(wrapper.get('[data-spoiler]').attributes('aria-expanded')).toBe('true')
    expect(lightbox.value.open).toBe(false)

    // Clicking the second visible screenshot groups disclosed images (101, 104, 105) while excluding closed <details> (103).
    const allImages = wrapper.findAll('img')
    await allImages[allImages.length - 1]!.trigger('click')
    expect(lightbox.value.open).toBe(true)
    expect(lightbox.value.images.map(item => item.src)).toEqual([
      '/api/content/media-assets/101/content',
      '/api/content/media-assets/104/content',
      '/api/content/media-assets/105/content'
    ])
    expect(lightbox.value.index).toBe(2)

    closeImageLightbox()
    wrapper.unmount()
  })

  it('groups images across ForumRichText segments and closes ImageLightboxHost on route navigation', async () => {
    resetNuxtImportMocks()
    setMockRoute({ path: '/community/topic/9' })
    const html = '<p><img src="/api/content/media-assets/201/content" alt="首段插图"></p><div data-hide-locked="reply"></div><p><img src="/api/content/media-assets/202/content" alt="末段插图"></p>'
    const forumWrapper = mount(ForumRichText, {
      props: { html, variant: 'reading' },
      global: { stubs: { UIcon: true } }
    })
    const hostWrapper = mount(ImageLightboxHost, {
      global: { stubs: { UIcon: true } }
    })

    const imgs = forumWrapper.findAll('img')
    expect(imgs).toHaveLength(2)
    await imgs[1]!.trigger('click')
    await nextTick()

    expect(hostWrapper.find('[data-testid="rich-text-image-lightbox"]').exists()).toBe(true)
    expect(useImageLightbox().lightbox.value.images).toHaveLength(2)
    expect(useImageLightbox().lightbox.value.index).toBe(1)

    setMockRoute({ path: '/community' })
    await nextTick()
    expect(useImageLightbox().lightbox.value.open).toBe(false)
    expect(hostWrapper.find('[data-testid="rich-text-image-lightbox"]').exists()).toBe(false)

    hostWrapper.unmount()
    forumWrapper.unmount()
  })
})
