/**
 * 动态里内嵌的作品横卡。
 *
 * 钉住：封面比例随作品类型（音乐方形、文学书封、其余 16:9）；视频显示时长角标；
 * 没有封面或封面加载失败时换成统一的分区占位图，而不是留一块破图。
 */
import { mount } from '@vue/test-utils'
import DynamicWorkAttachment from '../../../app/components/feed/DynamicWorkAttachment.vue'
import type { ContentFeedItem } from '../../../app/features/content/model/content-feed'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

function work(overrides: Partial<ContentFeedItem> = {}): ContentFeedItem {
  return {
    id: '42', authorId: '7', title: '深夜放送', coverUrl: 'https://cdn.example/c.png', summary: '简介',
    type: 'VIDEO', viewCount: 23140, likeCount: 0, commentCount: 0, favoriteCount: 0,
    createdAt: '2026-09-24T09:40:00Z', authorNickname: '柚子茶', authorAvatar: null, tags: [],
    preview: { kind: 'VIDEO', durationMs: 754000 },
    ...overrides
  }
}

function attachment(overrides: Partial<ContentFeedItem> = {}) {
  return mount(DynamicWorkAttachment, { props: { work: work(overrides), href: '/video/42' }, global })
}

describe('DynamicWorkAttachment', () => {
  it('links the work and shows cover, duration, title, summary and views', () => {
    const wrapper = attachment()

    expect(wrapper.get('a').attributes('href')).toBe('/video/42')
    expect(wrapper.get('img').attributes('src')).toBe('https://cdn.example/c.png')
    expect(wrapper.get('[data-testid="dynamic-work-duration"]').text()).toBe('12:34')
    expect(wrapper.get('[data-testid="dynamic-work-title"]').text()).toBe('深夜放送')
    expect(wrapper.text()).toContain('简介')
    expect(wrapper.text()).toContain('2.3万')
  })

  it('shapes the cover by the kind of work', () => {
    expect(attachment({ type: 'MUSIC', preview: { kind: 'MUSIC', artist: '夜航船', album: '', durationMs: 215000 } })
      .get('[data-testid="dynamic-work-attachment"]').attributes('data-kind')).toBe('music')
    const literature = attachment({ type: 'LITERATURE', preview: { kind: 'LITERATURE', wordCount: 4200, readingMinutes: 21 } })
    expect(literature.get('[data-testid="dynamic-work-attachment"]').attributes('data-kind')).toBe('literature')
    expect(literature.text()).toContain('21 分钟')
    expect(literature.find('[data-testid="dynamic-work-duration"]').exists()).toBe(false)
  })

  it('shows the section placeholder when the cover is missing or fails to load', async () => {
    expect(attachment({ coverUrl: null }).find('[data-testid="content-cover-placeholder"]').exists()).toBe(true)

    const broken = attachment()
    await broken.get('img').trigger('error')
    expect(broken.find('[data-testid="content-cover-placeholder"]').exists()).toBe(true)
  })
})
