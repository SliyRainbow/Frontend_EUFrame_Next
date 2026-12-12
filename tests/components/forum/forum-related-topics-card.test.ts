/**
 * 论坛帖子详情「相关帖子」扁平列表卡片测试。
 *
 * 验证单层卡片表面下（无内嵌子卡片背景块）的作者头像与昵称、行内状态角标（已解决 / 精华）、
 * 封面缩略图与单行正文摘要、跨年不丢年份的活跃时间，以及浏览/回复统计与骨架屏状态。
 */
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import ForumRelatedTopicsCard from '../../../app/components/forum/ForumRelatedTopicsCard.vue'
import type { ForumTopicSummary } from '../../../app/features/forum/api/forum'

function relatedItem(overrides: Partial<ForumTopicSummary> = {}): ForumTopicSummary {
  return {
    id: '416',
    boardSlug: 'bug-report',
    boardName: 'BUG提交',
    type: 'DISCUSSION',
    status: 'PUBLISHED',
    solved: false,
    title: '上传视频后播放跳转异常排查记录',
    excerpt: '复现步骤：在投稿页上传完视频后点击预览控制栏会导致外层表单跳转。',
    coverImage: '/api/v1/media/3663/content',
    author: {
      id: '1459',
      displayName: 'C.Littlepip',
      avatarUrl: '/api/v1/media/9678/content'
    },
    labels: [{ id: '12', kind: 'TOPIC', name: '编辑器反馈' }],
    pinnedScope: 'NONE',
    featured: false,
    locked: false,
    viewCount: 120,
    replyCount: 2,
    favoriteCount: 1,
    scoreTotal: 4,
    lastReplyAt: '2024-08-07T12:48:32Z',
    createdAt: '2024-05-01T02:18:41Z',
    ...overrides
  }
}

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

describe('ForumRelatedTopicsCard', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('renders shimmer skeleton while loading before items arrive', () => {
    const wrapper = mount(ForumRelatedTopicsCard, {
      props: { items: [], loading: true },
      global
    })
    expect(wrapper.find('[data-testid="forum-related-skeleton"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="forum-related-item"]')).toHaveLength(0)
  })

  it('renders flat list items with author profile, cover thumbnail, excerpt, inline badges, full cross-year date, and stats', () => {
    const items: ForumTopicSummary[] = [
      relatedItem(),
      relatedItem({
        id: '333',
        type: 'QUESTION',
        solved: true,
        title: '发布资源时提示重定向次数过多',
        excerpt: '清除浏览器 Cookie 后依旧复现，附上请求耗时截图。',
        coverImage: '',
        author: { id: '957', displayName: '片叶无存', avatarUrl: '' },
        labels: [],
        viewCount: 220,
        replyCount: 1,
        scoreTotal: 0,
        lastReplyAt: '2023-11-08T02:20:37Z'
      }),
      relatedItem({
        id: '300',
        featured: true,
        title: '同标题与摘要重复测试',
        excerpt: '同标题与摘要重复测试',
        coverImage: '',
        viewCount: 12500,
        replyCount: 206
      })
    ]

    const wrapper = mount(ForumRelatedTopicsCard, {
      props: { items },
      global
    })

    const cards = wrapper.findAll('[data-testid="forum-related-item"]')
    expect(cards).toHaveLength(3)

    const first = cards[0]!
    expect(first.attributes('href')).toBe('/community/topic/416')
    expect(first.get('[data-testid="forum-related-author"]').text()).toBe('C.Littlepip')
    expect(first.find('[data-testid="forum-related-cover"] img').attributes('src')).toBe('/api/v1/media/3663/content')
    expect(first.get('[data-testid="forum-related-excerpt"]').text()).toContain('复现步骤')
    expect(first.get('[data-testid="forum-related-time"]').text()).toBe('2024-08-07')
    expect(first.get('[data-testid="forum-related-views"]').text()).toBe('120')
    expect(first.get('[data-testid="forum-related-replies"]').text()).toBe('2')

    const second = cards[1]!
    expect(second.get('[data-testid="forum-related-badge"]').text()).toBe('已解决')
    expect(second.find('[data-testid="forum-related-cover"]').exists()).toBe(false)
    expect(second.get('[data-testid="forum-related-time"]').text()).toBe('2023-11-08')

    const third = cards[2]!
    expect(third.get('[data-testid="forum-related-badge"]').text()).toBe('精华')
    expect(third.find('[data-testid="forum-related-excerpt"]').exists()).toBe(false)
    expect(third.get('[data-testid="forum-related-views"]').text()).toBe('1.3万')
  })
})
