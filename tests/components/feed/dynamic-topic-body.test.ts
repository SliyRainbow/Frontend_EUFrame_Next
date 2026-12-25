/**
 * 动态里的帖子正文。
 *
 * 钉住：摘要与配图照实展示；受限帖子（后端未下发正文）只提示怎么看得到，
 * 而且按帖子自身的门槛给出准确说法——回复可见、VIP 可见、其余一律「进帖子查看」；
 * 没有正文配图时退回作者设的封面；版块链接指向论坛的版块流。
 */
import { mount } from '@vue/test-utils'
import DynamicTopicBody from '../../../app/components/feed/DynamicTopicBody.vue'
import type { FollowingTopicItem } from '../../../app/features/discovery/model/followingTimeline'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    NuxtLink: {
      props: ['to'],
      template: '<a :href="typeof to === \'string\' ? to : `${to.path}?board=${to.query.board}`"><slot /></a>'
    }
  }
}

function topic(overrides: Partial<FollowingTopicItem> = {}): FollowingTopicItem {
  return {
    id: '77', boardSlug: 'water', boardName: '灌水区', type: 'DISCUSSION', solved: false,
    title: '今天做了个梦', excerpt: '梦里我在写毕设', images: [], previewWithheld: false,
    coverImage: '', viewAccess: 'PUBLIC', author: { id: '7', displayName: '小明', avatarUrl: '' },
    labels: [{ id: '1', kind: 'TOPIC', name: '日常' }, { id: '2', kind: 'TAG', name: '梦' }],
    viewCount: 12, replyCount: 3, favoriteCount: 1, publishedAt: '2026-09-20T08:00:00Z',
    ...overrides
  }
}

function body(overrides: Partial<FollowingTopicItem> = {}) {
  return mount(DynamicTopicBody, { props: { topic: topic(overrides), href: '/community/topic/77' }, global })
}

describe('DynamicTopicBody', () => {
  it('shows the title, the excerpt and the labels, and links the board stream', () => {
    const wrapper = body()

    expect(wrapper.get('[data-testid="dynamic-topic-title"]').text()).toBe('今天做了个梦')
    expect(wrapper.get('[data-testid="dynamic-topic-excerpt"]').text()).toBe('梦里我在写毕设')
    expect(wrapper.get('[data-testid="dynamic-topic-board"]').attributes('href')).toBe('/community?board=water')
    expect(wrapper.text()).toContain('# 日常')
    expect(wrapper.text()).toContain('梦')
    expect(wrapper.find('[data-testid="dynamic-image-grid"]').exists()).toBe(false)
  })

  it('lays out the body images and falls back to the cover when there are none', () => {
    const withImages = body({ images: ['/1.png', '/2.png', '/3.png'], coverImage: '/cover.png' })
    expect(withImages.findAll('[data-testid="dynamic-image-grid"] img').map(img => img.attributes('src')))
      .toEqual(['/1.png', '/2.png', '/3.png'])

    const coverOnly = body({ coverImage: '/cover.png' })
    expect(coverOnly.findAll('[data-testid="dynamic-image-grid"] img').map(img => img.attributes('src')))
      .toEqual(['/cover.png'])
  })

  it('explains how to read a withheld post precisely, by the gate that applies', () => {
    expect(body({ excerpt: '', previewWithheld: true, viewAccess: 'REPLY' })
      .get('[data-testid="dynamic-topic-restricted"]').text()).toBe('正文回复后可见')
    expect(body({ excerpt: '', previewWithheld: true, viewAccess: 'VIP' })
      .get('[data-testid="dynamic-topic-restricted"]').text()).toBe('正文仅通行证持有者可见')
    // 登录可见的帖子：查看者已经登录，说「登录后可见」反而误导
    expect(body({ excerpt: '', previewWithheld: true, viewAccess: 'SIGNIN' })
      .get('[data-testid="dynamic-topic-restricted"]').text()).toBe('正文请进入帖子查看')
    // 版块受限而帖子本身公开
    expect(body({ excerpt: '', previewWithheld: true, viewAccess: 'PUBLIC' })
      .get('[data-testid="dynamic-topic-restricted"]').text()).toBe('正文请进入帖子查看')
  })

  it('does not pretend a text-less public post is restricted', () => {
    const wrapper = body({ excerpt: '' })

    expect(wrapper.find('[data-testid="dynamic-topic-excerpt"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="dynamic-topic-restricted"]').exists()).toBe(false)
  })

  it('badges questions and marks the answered ones', () => {
    expect(body({ type: 'QUESTION' }).get('[data-testid="dynamic-topic-badge"]').text()).toBe('提问')
    expect(body({ type: 'QUESTION', solved: true }).get('[data-testid="dynamic-topic-badge"]').text()).toBe('已解决')
    expect(body().find('[data-testid="dynamic-topic-badge"]').exists()).toBe(false)
  })
})
