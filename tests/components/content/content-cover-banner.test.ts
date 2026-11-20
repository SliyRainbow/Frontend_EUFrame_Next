/**
 * 详情页封面：原图铺满正文宽度，高度自然展开；
 * 地址不能用或图片加载失败时整块不显示，不拿占位图充数。
 */
import { mount } from '@vue/test-utils'
import ContentCoverBanner from '../../../app/components/content/detail/ContentCoverBanner.vue'

describe('ContentCoverBanner', () => {
  beforeEach(() => vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false))
  afterEach(() => vi.restoreAllMocks())

  it('shows a single full-width cover with its intrinsic dimensions', () => {
    const wrapper = mount(ContentCoverBanner, { props: { url: 'https://cdn.example/cover.jpg', alt: '小马国余烬', width: 600, height: 800 } })

    expect(wrapper.findAll('img')).toHaveLength(1)
    const cover = wrapper.get('img')
    expect(cover.attributes('src')).toBe('https://cdn.example/cover.jpg')
    expect(cover.attributes('alt')).toBe('小马国余烬')
    expect(cover.attributes('width')).toBe('600')
    expect(cover.attributes('height')).toBe('800')
    expect(cover.classes()).toEqual(expect.arrayContaining(['w-full', 'h-auto', 'object-contain']))
  })

  it('shows nothing for an address that is not an image', () => {
    const wrapper = mount(ContentCoverBanner, { props: { url: 'javascript:alert(1)', alt: '封面' } })
    expect(wrapper.find('img').exists()).toBe(false)
  })

  it('goes away when the cover fails to load and comes back for another cover', async () => {
    const wrapper = mount(ContentCoverBanner, { props: { url: '/api/uploads/a.png', alt: '封面' } })

    await wrapper.get('img').trigger('error')
    expect(wrapper.find('img').exists()).toBe(false)

    await wrapper.setProps({ url: '/api/uploads/b.png' })
    expect(wrapper.get('img').attributes('src')).toBe('/api/uploads/b.png')
  })
})
