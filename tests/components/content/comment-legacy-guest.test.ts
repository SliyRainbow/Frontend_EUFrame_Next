import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import CommentPanel from '../../../app/components/content/detail/CommentPanel.vue'
import type { ArticleCommentView } from '../../../app/features/content/api/articleDetail'

/**
 * 老站游客写的评论：署名是游客当时填的昵称，他不是账号——没有头像、没有主页可去，
 * 名字旁标「游客」、不标等级；回复游客的评论里，被回复的名字同样不做成链接。
 */
const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    MentionPicker: { props: ['open'], template: '<div />' }
  }
}

function comment(overrides: Partial<ArticleCommentView> = {}): ArticleCommentView {
  return {
    id: 'c1',
    userId: 'u1',
    author: '用户',
    avatarUrl: '',
    content: '内容',
    postedAt: '今天',
    likes: 0,
    isLiked: false,
    ...overrides
  }
}

describe('CommentPanel with legacy guest comments', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('signs a guest comment with the guest name and offers no profile link', async () => {
    const wrapper = mount(CommentPanel, {
      global,
      props: { comments: [comment({ userId: '3423', author: '小马迷', authorGuest: true })] }
    })
    const item = wrapper.get('[data-testid="comment-item"]')

    expect(item.get('[data-testid="comment-guest-author"]').text()).toBe('小马迷')
    expect(item.find('[data-testid="comment-guest-badge"]').exists()).toBe(true)
    expect(item.find('[data-testid="comment-guest-avatar"]').exists()).toBe(true)
    expect(item.find('[data-testid="level-badge"]').exists()).toBe(false)
    expect(item.text()).not.toContain('Lv.')
    // 头像和名字都不是按钮：没有主页可跳
    for (const button of item.findAll('button')) await button.trigger('click')
    expect(wrapper.emitted('view-user')).toBeUndefined()
  })

  it('leaves the guest being replied to unlinked while members stay linked', async () => {
    const wrapper = mount(CommentPanel, {
      global,
      props: {
        comments: [comment({
          userId: '3423',
          author: '小马迷',
          authorGuest: true,
          children: [comment({ id: 'c2', userId: 'u2', author: '路人', replyToUser: '小马迷', replyToUserId: '3423', replyToGuest: true })]
        })]
      }
    })
    const reply = wrapper.get('[data-testid="comment-reply-item"]')

    expect(reply.get('[data-testid="comment-reply-to-guest"]').text()).toBe('小马迷')
    expect(reply.find('[data-testid="comment-guest-author"]').exists()).toBe(false)
    await reply.get('button').trigger('click')
    expect(wrapper.emitted('view-user')?.[0]).toEqual(['u2'])
  })

  it('renders the unified Lv.x badge with the author real level for member comments', () => {
    const wrapper = mount(CommentPanel, {
      global,
      props: { comments: [comment({ author: '星光熠熠', authorLevel: 5 })] }
    })
    const badge = wrapper.get('[data-testid="level-badge"]')
    expect(badge.attributes('data-level')).toBe('5')
    expect(badge.text()).toBe('Lv.5')
  })
})
