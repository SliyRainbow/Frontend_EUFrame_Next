import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import CommentPanel from '../../../app/components/content/detail/CommentPanel.vue'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'
import type { ArticleCommentView } from '../../../app/features/content/api/article-detail'

/**
 * 封禁作者的评论与楼层：楼层照留（别人对它的回复还要有着落），正文换成屏蔽提示、不再提供操作；
 * 论坛的版主看原文，另挂一个「已封禁」标记。屏蔽与否由服务端给出，组件只照着渲染。
 */
const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    MentionPicker: { props: ['open'], template: '<div />' }
  }
}

const MASKED = '作者被禁止，内容自动屏蔽'

function comment(overrides: Partial<ArticleCommentView> = {}): ArticleCommentView {
  return {
    id: 'c1',
    userId: 'u1',
    author: '用户',
    avatarUrl: '/a.svg',
    content: '内容',
    postedAt: '今天',
    likes: 0,
    isLiked: false,
    ...overrides
  }
}

function banned(overrides: Partial<ArticleCommentView> = {}): ArticleCommentView {
  return comment({
    userId: 'u9', author: '被封禁的人', content: '', likes: 3,
    authorBanned: true, contentMasked: true, ...overrides
  })
}

describe('CommentPanel with banned authors', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    const session = useAuthSession() as unknown as {
      authToken: { value: string | null }
      currentUser: { value: unknown }
    }
    session.authToken.value = 'test-token'
    session.currentUser.value = { id: 'me', nickname: '我', username: 'me' }
  })

  it('keeps a masked comment in place but swaps its body for the notice and drops its actions', () => {
    const wrapper = mount(CommentPanel, {
      global,
      props: { comments: [banned()], allowCreation: true, reportable: true, deletable: true }
    })
    const item = wrapper.get('[data-testid="comment-item"]')

    expect(item.text()).toContain('被封禁的人')
    expect(item.text()).toContain('今天')
    expect(item.get('[data-testid="comment-masked"]').text()).toContain(MASKED)
    expect(item.find('[data-testid="comment-banned-badge"]').exists()).toBe(true)
    for (const action of ['comment-like-button', 'comment-reply-button', 'comment-report-button', 'comment-delete-button']) {
      expect(item.find(`[data-testid="${action}"]`).exists(), action).toBe(false)
    }
  })

  it('masks only the banned author\'s own replies inside a thread', () => {
    const wrapper = mount(CommentPanel, {
      global,
      props: {
        comments: [comment({
          children: [
            comment({ id: 'c1-1', userId: 'u2', author: '路人', content: '正常回复' }),
            banned({ id: 'c1-2' })
          ]
        })],
        reportable: true
      }
    })
    const [kept, masked] = wrapper.findAll('[data-testid="comment-reply-item"]')

    expect(kept!.text()).toContain('正常回复')
    expect(kept!.find('[data-testid="comment-masked"]').exists()).toBe(false)
    expect(kept!.find('[name="i-lucide-thumbs-up"]').exists()).toBe(true)
    expect(masked!.get('[data-testid="comment-masked"]').text()).toContain(MASKED)
    expect(masked!.find('[data-testid="comment-banned-badge"]').exists()).toBe(true)
    expect(masked!.find('[name="i-lucide-thumbs-up"]').exists()).toBe(false)
    expect(masked!.text()).not.toContain('举报')
  })

  it('shows moderators the original with the banned badge and their usual actions', () => {
    const wrapper = mount(CommentPanel, {
      global,
      props: {
        comments: [comment({ userId: 'u9', content: '原文', floorNo: 2, authorBanned: true })],
        moderating: true,
        deletable: true
      }
    })

    expect(wrapper.text()).toContain('原文')
    expect(wrapper.find('[data-testid="comment-masked"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="comment-banned-badge"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="comment-delete-button"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="comment-highlight-button"]').exists()).toBe(true)
  })
})
