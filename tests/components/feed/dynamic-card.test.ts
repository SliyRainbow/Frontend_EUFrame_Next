/**
 * 动态卡片。
 *
 * 钉住 B 站动态的三段结构：头部说清「谁、什么时候、做了什么」；正文按来源分派
 * （作品是内嵌横卡、帖子是图文）；底栏的第三个按钮对作品是点赞、对帖子是收藏——
 * 论坛没有点赞，不能给帖子造一个。卡片只发出意图，不自己调接口。
 */
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import DynamicCard from '../../../app/components/feed/DynamicCard.vue'
import type { FollowingEntry } from '../../../app/features/discovery/model/followingTimeline'

/** 菜单桩：直接把条目渲染成按钮，点了就发 select——菜单自身的键盘/定位行为有它自己的测试 */
const MenuStub = defineComponent({
  name: 'UMdMenu',
  props: ['items'],
  emits: ['select'],
  setup(props, { emit }) {
    return () => h('div', { 'data-testid': 'menu' }, (props.items as Array<{ key: string, label: string }>)
      .map(item => h('button', { 'data-menu-key': item.key, 'onClick': () => emit('select', item) }, item.label)))
  }
})

/** 北京时间 14:00；时间相关的断言都以它为准，避免跨午夜运行时「3 小时前」变成「昨天」 */
const NOW = new Date('2026-09-25T06:00:00Z')

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="typeof to === \'string\' ? to : to.path"><slot /></a>' },
    UMdMenu: MenuStub
  }
}

function work(overrides: Partial<Extract<FollowingEntry, { kind: 'CONTENT' }>['content']> = {}, liked = false): FollowingEntry {
  return {
    kind: 'CONTENT',
    publishedAt: new Date(NOW.getTime() - 16 * 60_000).toISOString(),
    content: {
      id: '42', authorId: '7', title: '深夜放送', coverUrl: 'https://cdn.example/c.png', summary: '简介',
      type: 'VIDEO', viewCount: 23140, likeCount: 186, commentCount: 3, favoriteCount: 2,
      createdAt: '2026-09-24T09:40:00Z', authorNickname: '柚子茶', authorAvatar: null, tags: [],
      preview: { kind: 'VIDEO', durationMs: 754000 },
      ...overrides
    },
    liked
  }
}

function topic(favorited = false): FollowingEntry {
  return {
    kind: 'FORUM_TOPIC',
    publishedAt: new Date(NOW.getTime() - 3 * 3_600_000).toISOString(),
    topic: {
      id: '77', boardSlug: 'tech', boardName: '技术讨论', type: 'DISCUSSION', solved: false,
      title: '有人用过 Testcontainers 吗', excerpt: '想问问大家', images: [], previewWithheld: false,
      coverImage: '', viewAccess: 'PUBLIC', author: { id: '8', displayName: '夜航船', avatarUrl: '' },
      labels: [], viewCount: 431, replyCount: 12, favoriteCount: 5, publishedAt: '2026-09-24T09:10:00Z'
    },
    favorited
  }
}

describe('DynamicCard', () => {
  beforeEach(() => { vi.setSystemTime(NOW) })
  afterEach(() => { vi.useRealTimers() })

  it('says who did what and when for a work', () => {
    const wrapper = mount(DynamicCard, { props: { entry: work() }, global })

    expect(wrapper.get('[data-testid="dynamic-card-author"]').text()).toBe('柚子茶')
    expect(wrapper.get('[data-testid="dynamic-card-author"]').attributes('href')).toBe('/user/7')
    expect(wrapper.get('[data-testid="dynamic-card-meta"]').text()).toBe('16分钟前 · 投稿了视频')
    expect(wrapper.find('[data-testid="dynamic-work-attachment"]').attributes('href')).toBe('/video/42')
    expect(wrapper.find('[data-testid="dynamic-topic-body"]').exists()).toBe(false)
  })

  it('renders a topic as a text post and names the action accordingly', () => {
    const wrapper = mount(DynamicCard, { props: { entry: topic() }, global })

    expect(wrapper.get('[data-testid="dynamic-card-meta"]').text()).toBe('3小时前 · 发布了帖子')
    expect(wrapper.find('[data-testid="dynamic-topic-body"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="dynamic-work-attachment"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="dynamic-card-comment"]').attributes('href')).toBe('/community/topic/77')
  })

  it('offers a like on works and a favorite on topics, reflecting the viewer state', () => {
    const liked = mount(DynamicCard, { props: { entry: work({}, true) }, global })
    const likeButton = liked.get('[data-testid="dynamic-card-react"]')
    expect(likeButton.attributes('aria-pressed')).toBe('true')
    expect(likeButton.get('i').attributes('data-icon')).toBe('i-lucide-thumbs-up')
    expect(likeButton.text()).toBe('186')

    const saved = mount(DynamicCard, { props: { entry: topic(false) }, global })
    const favoriteButton = saved.get('[data-testid="dynamic-card-react"]')
    expect(favoriteButton.attributes('aria-pressed')).toBe('false')
    expect(favoriteButton.get('i').attributes('data-icon')).toBe('i-lucide-star')
  })

  it('shows compact counts and falls back to the label when there are none yet', () => {
    const wrapper = mount(DynamicCard, { props: { entry: work({ likeCount: 0, commentCount: 23456 }) }, global })

    expect(wrapper.get('[data-testid="dynamic-card-react"]').text()).toBe('点赞')
    expect(wrapper.get('[data-testid="dynamic-card-comment"]').text()).toBe('2.3万')
  })

  it('emits intents instead of calling the backend itself', async () => {
    const entry = work()
    const wrapper = mount(DynamicCard, { props: { entry }, global })

    await wrapper.get('[data-testid="dynamic-card-react"]').trigger('click')
    await wrapper.get('[data-testid="dynamic-card-share"]').trigger('click')
    await wrapper.get('[data-menu-key="copy"]').trigger('click')
    await wrapper.get('[data-menu-key="unfollow"]').trigger('click')

    expect(wrapper.emitted('react')).toEqual([[entry]])
    expect(wrapper.emitted('share')).toEqual([['/video/42'], ['/video/42']])
    expect(wrapper.emitted('unfollow')).toEqual([[{ id: '7', name: '柚子茶' }]])
  })

  it('locks the reaction button while its request is in flight', () => {
    const wrapper = mount(DynamicCard, { props: { entry: work(), reacting: true }, global })

    expect(wrapper.get('[data-testid="dynamic-card-react"]').attributes('disabled')).toBeDefined()
  })

  it('falls back to a placeholder name when the author has no nickname', () => {
    const wrapper = mount(DynamicCard, { props: { entry: work({ authorNickname: null }) }, global })

    expect(wrapper.get('[data-testid="dynamic-card-author"]').text()).toBe('用户 7')
  })
})
