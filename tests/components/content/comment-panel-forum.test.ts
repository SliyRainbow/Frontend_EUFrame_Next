import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import CommentPanel from '../../../app/components/content/detail/CommentPanel.vue'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'
import type { ArticleCommentView } from '../../../app/features/content/api/articleDetail'

/**
 * 回复区的论坛专属能力：精彩回复、版主标记、楼中楼展开、多行编辑框。
 *
 * 这些都由 props 开关，文章评论一律不传——所以每条都要同时验证"论坛开了有""文章没传就没有"，
 * 否则同一个组件很容易在给论坛加功能时把文章那边一起改了。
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
    avatarUrl: '/a.svg',
    content: '内容',
    postedAt: '今天',
    likes: 0,
    isLiked: false,
    floorNo: 1,
    ...overrides
  }
}

describe('CommentPanel forum extensions', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    const session = useAuthSession() as unknown as {
      authToken: { value: string | null }
      currentUser: { value: unknown }
    }
    session.authToken.value = 'test-token'
    session.currentUser.value = { id: 'me', nickname: '我', username: 'me' }
  })

  // ---------- 精彩回复 ----------

  it('renders the featured block only when the host passes highlighted replies', () => {
    const plain = mount(CommentPanel, { global, props: { comments: [comment()] } })
    expect(plain.find('[data-testid="comment-highlighted"]').exists()).toBe(false)

    const forum = mount(CommentPanel, {
      global,
      props: { comments: [comment()], highlightedComments: [comment({ id: 'c9', highlighted: true })] }
    })
    expect(forum.find('[data-testid="comment-highlighted"]').exists()).toBe(true)
    expect(forum.findAll('[data-testid="comment-highlighted-badge"]').length).toBe(1)
  })

  // ---------- 版主标记 ----------

  it('offers the feature toggle to moderators only, and only on floors', () => {
    const member = mount(CommentPanel, { global, props: { comments: [comment()] } })
    expect(member.find('[data-testid="comment-highlight-button"]').exists()).toBe(false)

    const moderator = mount(CommentPanel, { global, props: { comments: [comment()], moderating: true } })
    expect(moderator.find('[data-testid="comment-highlight-button"]').exists()).toBe(true)
  })

  it('emits the flipped highlight state so the host does not have to invert it', async () => {
    const wrapper = mount(CommentPanel, {
      global,
      props: { comments: [comment({ highlighted: true })], moderating: true }
    })

    await wrapper.get('[data-testid="comment-highlight-button"]').trigger('click')

    expect(wrapper.emitted('comment-highlight')?.[0]?.[0]).toEqual({ commentId: 'c1', highlighted: false })
  })

  // ---------- 楼中楼展开 ----------

  it('offers the expand entry while children are still missing and asks the host for them', async () => {
    const wrapper = mount(CommentPanel, {
      global,
      props: {
        comments: [comment({ childCount: 12, children: [comment({ id: 'c1-1', floorNo: undefined })] })]
      }
    })

    await wrapper.get('[data-testid="comment-expand-children"]').trigger('click')
    expect(wrapper.emitted('comment-expand-children')?.[0]?.[0]).toEqual({ commentId: 'c1' })
  })

  it('hides the expand entry once every child is loaded', () => {
    const wrapper = mount(CommentPanel, {
      global,
      props: {
        comments: [comment({ childCount: 1, children: [comment({ id: 'c1-1', floorNo: undefined })] })]
      }
    })
    expect(wrapper.find('[data-testid="comment-expand-children"]').exists()).toBe(false)
  })

  it('disables the expand entry while that floor is loading', () => {
    const wrapper = mount(CommentPanel, {
      global,
      props: {
        comments: [comment({ childCount: 12, children: [comment({ id: 'c1-1', floorNo: undefined })] })],
        expandingIds: ['c1']
      }
    })
    expect(wrapper.get('[data-testid="comment-expand-children"]').attributes('disabled')).toBeDefined()
  })

  // ---------- 多行编辑框 ----------

  it('keeps a single-line input for article comments and a textarea for the forum', () => {
    const article = mount(CommentPanel, { global, props: { comments: [comment()], allowCreation: true } })
    expect(article.get('[data-testid="comment-input"]').element.tagName).toBe('INPUT')
    expect(article.find('[data-testid="comment-attach-image"]').exists()).toBe(false)
    expect(article.find('[data-testid="comment-insert-code"]').exists()).toBe(false)

    const forum = mount(CommentPanel, {
      global,
      props: { comments: [comment()], allowCreation: true, multiline: true }
    })
    expect(forum.get('[data-testid="comment-input"]').element.tagName).toBe('TEXTAREA')
    expect(forum.find('[data-testid="comment-attach-image"]').exists()).toBe(true)
    expect(forum.find('[data-testid="comment-insert-code"]').exists()).toBe(true)
  })

  it('submits on ctrl+enter in the multiline box (plain enter must stay a newline)', async () => {
    const wrapper = mount(CommentPanel, {
      global,
      props: { comments: [comment()], allowCreation: true, multiline: true }
    })
    const input = wrapper.get('[data-testid="comment-input"]')
    await input.setValue('两行\n第二行')

    await input.trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('comment-submit')).toBeUndefined()

    await input.trigger('keydown', { key: 'Enter', ctrlKey: true })
    expect(wrapper.emitted('comment-submit')?.[0]?.[0]).toMatchObject({ content: '两行\n第二行' })
  })

  it('inserts a code fence pair at the caret', async () => {
    const wrapper = mount(CommentPanel, {
      global,
      props: { comments: [comment()], allowCreation: true, multiline: true }
    })
    await wrapper.get('[data-testid="comment-input"]').setValue('看这段')
    await wrapper.get('[data-testid="comment-insert-code"]').trigger('click')

    const input = wrapper.get('[data-testid="comment-input"]').element as HTMLTextAreaElement
    expect(input.value).toBe('看这段\n```\n\n```\n')
  })

  it('prevents date splitting and vertical CJK button wrapping on narrow screens', () => {
    const wrapper = mount(CommentPanel, {
      global,
      props: {
        comments: [comment({
          postedAt: '2025-08-30 06:35',
          children: [comment({ id: 'c1-1', userId: 'u2', floorNo: undefined, postedAt: '2025-08-30 07:10' })]
        })],
        allowCreation: true,
        reportable: true
      }
    })

    const metaBar = wrapper.get('[data-testid="comment-meta-bar"]')
    expect(metaBar.classes()).toContain('flex-wrap')
    expect(wrapper.get('[data-testid="comment-posted-at"]').classes()).toEqual(
      expect.arrayContaining(['shrink-0', 'whitespace-nowrap'])
    )
    for (const testId of ['comment-like-button', 'comment-reply-button', 'comment-report-button']) {
      expect(wrapper.get(`[data-testid="${testId}"]`).classes()).toEqual(
        expect.arrayContaining(['shrink-0', 'whitespace-nowrap'])
      )
    }
  })
})
