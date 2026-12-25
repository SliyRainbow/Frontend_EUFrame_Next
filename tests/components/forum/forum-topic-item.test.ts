import { mount } from '@vue/test-utils'
import ForumTopicItem from '../../../app/components/forum/ForumTopicItem.vue'
import type { ForumTopicSummary } from '../../../app/features/forum/api/forum'

const topic: ForumTopicSummary = {
  id: '300', boardSlug: 'water', boardName: '聊天灌水', type: 'QUESTION', status: 'PUBLISHED',
  solved: true, title: '一个包含详细描述的问题', excerpt: '摘要内容', coverImage: 'https://example.com/cover.jpg',
  author: { id: '9', displayName: '小马', avatarUrl: 'https://example.com/avatar.jpg' },
  labels: [{ id: '1', kind: 'TOPIC', name: '小马' }], pinnedScope: 'GLOBAL', featured: true, locked: false,
  viewCount: 1200, replyCount: 206, favoriteCount: 1, scoreTotal: -2,
  lastReplyAt: '2024-08-20T10:00:00', createdAt: '2024-08-19T10:00:00'
}
const global = { stubs: {
  UIcon: { props: ['name'], template: '<span :name="name" />' },
  NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
} }

describe('ForumTopicItem', () => {
  it('keeps a single topic link with readable reply counts, moderation state and full dates', () => {
    const wrapper = mount(ForumTopicItem, { props: { topic }, global })
    expect(wrapper.get('a').attributes('href')).toBe('/community/topic/300')
    expect(wrapper.findAll('a')).toHaveLength(1)
    expect(wrapper.get('h3').text()).toBe(topic.title)
    expect(wrapper.get('[data-testid="topic-reply-bubble"]').attributes('aria-label')).toContain('206')
    expect(wrapper.get('time').text()).toBe('2024/08/20')
    expect(wrapper.get('[data-testid="forum-topic-score"]').text()).toContain('-2')
    expect(wrapper.get('[data-testid="forum-topic-score"]').find('[name="i-mdi-triangle-down-outline"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('已解决')
    wrapper.unmount()
  })

  it('replaces failed cover and avatar images without broken-image placeholders', async () => {
    const wrapper = mount(ForumTopicItem, { props: { topic }, global })
    const avatar = wrapper.get('img[src="https://example.com/avatar.jpg"]')
    const cover = wrapper.get('img[src="https://example.com/cover.jpg"]')
    await Promise.all([avatar.trigger('error'), cover.trigger('error')])
    expect(wrapper.findAll('img')).toHaveLength(0)
    expect(wrapper.find('[data-testid="content-publisher-avatar-fallback"]').exists()).toBe(true)
    expect(wrapper.find('[name="i-lucide-image"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('omits unsafe image URLs', () => {
    const wrapper = mount(ForumTopicItem, { props: { topic: { ...topic, coverImage: 'javascript:alert(1)', author: { ...topic.author, avatarUrl: 'javascript:alert(1)' } } }, global })
    expect(wrapper.findAll('img')).toHaveLength(0)
    wrapper.unmount()
  })

  it('keeps compact announcements focused on the title, board, state and reply count', () => {
    const wrapper = mount(ForumTopicItem, { props: { topic, compact: true }, global })
    expect(wrapper.get('h3').text()).toBe(topic.title)
    expect(wrapper.text()).toContain(topic.boardName)
    expect(wrapper.text()).not.toContain(topic.excerpt)
    expect(wrapper.findAll('img')).toHaveLength(0)
    expect(wrapper.get('[data-testid="topic-reply-bubble"]').text()).toContain('206')
    wrapper.unmount()
  })
})
