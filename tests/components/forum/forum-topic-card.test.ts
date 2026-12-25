import { mount } from '@vue/test-utils'
import ForumTopicCard from '../../../app/components/forum/ForumTopicCard.vue'
import type { ForumTopicSummary } from '../../../app/features/forum/api/forum'

const topic: ForumTopicSummary = {
  id: '300', boardSlug: 'water', boardName: '聊天灌水', type: 'QUESTION', status: 'PUBLISHED',
  solved: true, title: '分享一张新作品', excerpt: '关于这次创作的想法与过程。', coverImage: 'https://example.com/cover.jpg',
  author: { id: '9', displayName: '小马', avatarUrl: '' },
  labels: [{ id: '1', kind: 'TOPIC', name: '创作' }], pinnedScope: 'NONE', featured: true, locked: false,
  viewCount: 1200, replyCount: 206, favoriteCount: 1, scoreTotal: -2,
  lastReplyAt: '2024-08-20T10:00:00', createdAt: '2024-08-19T10:00:00'
}
const global = { stubs: {
  UIcon: { props: ['name'], template: '<span :name="name" />' },
  NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
} }

describe('ForumTopicCard', () => {
  beforeEach(() => { vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false) })
  afterEach(() => vi.restoreAllMocks())

  it('keeps the post link and subject navigation separate without nested anchors', () => {
    const wrapper = mount(ForumTopicCard, { props: { topic }, global })
    expect(wrapper.findAll('a')).toHaveLength(2)
    expect(wrapper.find('a a').exists()).toBe(false)
    expect(wrapper.get('[data-testid="forum-subject-link"]').attributes('href')).toBe('/community?subject=1')
    expect(wrapper.get('a').attributes('href')).toBe('/community/topic/300')
    expect(wrapper.get('[data-testid="forum-topic-excerpt"]').text()).toBe(topic.excerpt)
    expect(wrapper.get('[data-testid="forum-topic-preview"]').attributes('src')).toBe(topic.coverImage)
    expect(wrapper.get('[data-testid="topic-reply-bubble"]').attributes('aria-label')).toContain('206')
    expect(wrapper.text()).toContain('已解决')
  })

  it('keeps unsafe or failed covers out of the preview without hiding text', async () => {
    const wrapper = mount(ForumTopicCard, { props: { topic }, global })
    await wrapper.get('[data-testid="forum-topic-preview"]').trigger('error')
    expect(wrapper.find('[data-testid="forum-topic-preview"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="forum-topic-excerpt"]').text()).toBe(topic.excerpt)
    await wrapper.setProps({ topic: { ...topic, coverImage: 'https://example.com/replacement.jpg' } })
    expect(wrapper.get('[data-testid="forum-topic-preview"]').attributes('src')).toContain('replacement.jpg')
    await wrapper.setProps({ topic: { ...topic, coverImage: 'javascript:alert(1)' } })
    expect(wrapper.find('[data-testid="forum-topic-preview"]').exists()).toBe(false)
  })

  it('does not repeat the title as an excerpt or the selected board as a label', () => {
    const wrapper = mount(ForumTopicCard, { props: { topic: { ...topic, excerpt: ' 分享一张新作品 ' }, showBoard: false }, global })
    expect(wrapper.find('[data-testid="forum-topic-excerpt"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="forum-topic-board"]').exists()).toBe(false)
    expect(wrapper.get('h3').text()).toBe(topic.title)
  })

  it('renders the excerpt as text and does not interpret stored markup', () => {
    const wrapper = mount(ForumTopicCard, { props: { topic: { ...topic, excerpt: '<img src=x onerror=alert(1)>' } }, global })
    expect(wrapper.get('[data-testid="forum-topic-excerpt"]').text()).toBe('<img src=x onerror=alert(1)>')
    expect(wrapper.get('[data-testid="forum-topic-excerpt"]').find('img').exists()).toBe(false)
  })

  it('switches the score icon dynamically between upvote and downvote action triangles', async () => {
    const wrapper = mount(ForumTopicCard, { props: { topic: { ...topic, scoreTotal: 13 } }, global })
    const positive = wrapper.get('[data-testid="forum-topic-score"]')
    expect(positive.text()).toContain('+13')
    expect(positive.find('[name="i-mdi-triangle-outline"]').exists()).toBe(true)

    await wrapper.setProps({ topic: { ...topic, scoreTotal: -2 } })
    const negative = wrapper.get('[data-testid="forum-topic-score"]')
    expect(negative.text()).toContain('-2')
    expect(negative.find('[name="i-mdi-triangle-down-outline"]').exists()).toBe(true)
  })
})
