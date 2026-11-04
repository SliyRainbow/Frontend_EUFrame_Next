/**
 * 五类详情页共用的页头：标题、类型角标、日期、浏览与点赞一行排开，各类的补充信息接在后面；
 * 加载中是同样位置的骨架。测试标识按页面前缀生成，各页原有的 video-detail-title 等标识不变。
 */
import { mount } from '@vue/test-utils'
import ContentDetailHeader from '../../../app/components/content/detail/ContentDetailHeader.vue'

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' } } }

describe('ContentDetailHeader', () => {
  it('shows the whole title with the type, date, views and likes in one row, then the summary', () => {
    const wrapper = mount(ContentDetailHeader, {
      props: { testIdPrefix: 'gallery-detail', type: 'GALLERY', title: '【设定集】马国记忆吉祥物', publishedAt: '2026/02/28', views: '152', likes: '3', summary: '欢迎二创' },
      global
    })

    const title = wrapper.get('[data-testid="gallery-detail-title"]')
    expect(title.element.tagName).toBe('H1')
    expect(title.text()).toBe('【设定集】马国记忆吉祥物')
    expect(title.classes()).not.toContain('line-clamp-2')
    const meta = title.element.nextElementSibling as HTMLElement
    expect(meta.textContent).toContain('GALLERY')
    expect(meta.textContent).toContain('2026/02/28')
    expect(meta.querySelector('[data-icon="i-lucide-eye"]')?.parentElement?.textContent).toBe('152')
    expect(meta.querySelector('[data-icon="i-lucide-thumbs-up"]')?.parentElement?.textContent).toBe('3')
    expect(wrapper.get('[data-testid="gallery-detail-summary"]').text()).toBe('欢迎二创')
  })

  it('appends what only one kind of work has after the likes', () => {
    const wrapper = mount(ContentDetailHeader, {
      props: { testIdPrefix: 'literature-detail', type: 'LITERATURE', title: '长夜', views: '9' },
      slots: { meta: '<span data-testid="extra">27,577 字</span>' },
      global
    })

    const meta = wrapper.get('[data-testid="literature-detail-title"]').element.nextElementSibling as HTMLElement
    expect(meta.lastElementChild?.getAttribute('data-testid')).toBe('extra')
  })

  it('leaves out what the work does not have', () => {
    const wrapper = mount(ContentDetailHeader, { props: { testIdPrefix: 'video-detail', type: 'VIDEO', title: '新作' }, global })

    expect(wrapper.find('time').exists()).toBe(false)
    expect(wrapper.find('[data-icon="i-lucide-eye"]').exists()).toBe(false)
    expect(wrapper.find('[data-icon="i-lucide-thumbs-up"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="video-detail-summary"]').exists()).toBe(false)
  })

  it('shows a skeleton in the same place while the work loads', () => {
    const wrapper = mount(ContentDetailHeader, { props: { testIdPrefix: 'music-detail', type: 'MUSIC', loading: true }, global })

    const skeleton = wrapper.get('[data-testid="music-detail-title-skeleton"]')
    expect(skeleton.attributes('aria-hidden')).toBe('true')
    expect(skeleton.findAll('.animate-pulse')).toHaveLength(4)
    expect(wrapper.find('h1').exists()).toBe(false)
  })
})
