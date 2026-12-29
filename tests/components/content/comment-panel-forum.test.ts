import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import CommentPanel from '../../../app/components/content/detail/CommentPanel.vue'
import type { ArticleCommentSubmitPayload, CommentSubmitResult } from '../../../app/composables/content/useArticleComments'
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
    const onSubmitComment = vi.fn<(payload: ArticleCommentSubmitPayload) => Promise<CommentSubmitResult>>(async () => ({ ok: true }))
    const wrapper = mount(CommentPanel, {
      global,
      props: { comments: [comment()], allowCreation: true, multiline: true, onSubmitComment }
    })
    const input = wrapper.get('[data-testid="comment-input"]')
    await input.setValue('两行\n第二行')

    await input.trigger('keydown', { key: 'Enter' })
    expect(onSubmitComment).not.toHaveBeenCalled()

    await input.trigger('keydown', { key: 'Enter', ctrlKey: true })
    await flushPromises()
    expect(onSubmitComment).toHaveBeenCalledWith(expect.objectContaining({ content: '两行\n第二行' }))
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

  // ---------- 异步提交合同、失败保留与 pending 防重 ----------

  it('blocks duplicate root submits from clicks and keyboard shortcuts while submitting is true', async () => {
    const onSubmitComment = vi.fn<(payload: ArticleCommentSubmitPayload) => Promise<CommentSubmitResult>>(async () => ({ ok: true }))
    const multiline = mount(CommentPanel, {
      global,
      props: { comments: [comment()], allowCreation: true, multiline: true, submitting: true, onSubmitComment }
    })
    const textarea = multiline.get('[data-testid="comment-input"]')
    await textarea.setValue('正在发送')
    await textarea.trigger('keydown', { key: 'Enter', ctrlKey: true })
    await textarea.trigger('keydown', { key: 'Enter', metaKey: true })
    await multiline.get('[data-testid="comment-submit"]').trigger('click')
    expect(onSubmitComment).not.toHaveBeenCalled()

    const singleLine = mount(CommentPanel, {
      global,
      props: { comments: [comment()], allowCreation: true, submitting: true, onSubmitComment }
    })
    const input = singleLine.get('[data-testid="comment-input"]')
    await input.setValue('单行发送')
    await input.trigger('keyup', { key: 'Enter' })
    await singleLine.get('[data-testid="comment-submit"]').trigger('click')
    expect(onSubmitComment).not.toHaveBeenCalled()
  })

  it('clears inline comment-error when user edits input after a failed root submission', async () => {
    const onSubmitComment = vi.fn<(payload: ArticleCommentSubmitPayload) => Promise<CommentSubmitResult>>()
      .mockResolvedValueOnce({ ok: false, error: '网络波动，请重试' })
    const wrapper = mount(CommentPanel, {
      global,
      props: { comments: [comment()], allowCreation: true, multiline: true, onSubmitComment }
    })
    const input = wrapper.get('[data-testid="comment-input"]')
    await input.setValue('保留草稿')
    await wrapper.get('[data-testid="comment-submit"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="comment-error"]').text()).toBe('网络波动，请重试')
    expect((input.element as HTMLTextAreaElement).value).toBe('保留草稿')

    await input.setValue('保留草稿（已修改）')
    expect(wrapper.find('[data-testid="comment-error"]').exists()).toBe(false)
  })

  it('keeps inline reply composer open with draft intact on failure, disables controls while pending, and closes on success', async () => {
    let resolvePending!: (result: CommentSubmitResult) => void
    const onSubmitComment = vi.fn<(payload: ArticleCommentSubmitPayload) => Promise<CommentSubmitResult>>()
      .mockImplementationOnce(() => new Promise<CommentSubmitResult>((resolve) => { resolvePending = resolve }))
      .mockResolvedValueOnce({ ok: true })

    const wrapper = mount(CommentPanel, {
      global,
      props: {
        comments: [comment({ id: 'c1', userId: 'u1' }), comment({ id: 'c2', userId: 'u2' })],
        allowCreation: true,
        mentionable: true,
        multiline: true,
        onSubmitComment
      }
    })

    await wrapper.findAll('[data-testid="comment-reply-button"]')[0]!.trigger('click')
    const replyInput = wrapper.get('[data-testid="comment-reply-input"]')
    await replyInput.setValue('内联回复内容')
    await wrapper.get('[data-testid="comment-reply-submit"]').trigger('click')

    // 请求进行中：输入框、@ 按钮与提交按钮均禁用，键盘快捷键不触发重复请求
    expect(wrapper.get('[data-testid="comment-reply-input"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="comment-reply-mention"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="comment-reply-submit"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="comment-reply-submit"]').text()).toContain('发布中')
    await replyInput.trigger('keydown', { key: 'Enter', ctrlKey: true })
    await replyInput.trigger('keydown', { key: 'Enter', metaKey: true })
    expect(onSubmitComment).toHaveBeenCalledTimes(1)

    // 失败后保持内联回复框打开且草稿完整，并显示错误提示
    resolvePending({ ok: false, error: '回复发送失败' })
    await flushPromises()
    expect(wrapper.find('[data-testid="comment-reply-composer"]').exists()).toBe(true)
    expect((wrapper.get('[data-testid="comment-reply-input"]').element as HTMLTextAreaElement).value).toBe('内联回复内容')
    expect(wrapper.get('[data-testid="comment-error"]').text()).toBe('回复发送失败')

    // 重试成功后清空并收起回复框
    await wrapper.get('[data-testid="comment-reply-submit"]').trigger('click')
    await flushPromises()
    expect(onSubmitComment).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="comment-reply-composer"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="comment-error"]').exists()).toBe(false)
  })

  it('clears previous reply draft when switching to another reply target', async () => {
    const wrapper = mount(CommentPanel, {
      global,
      props: {
        comments: [comment({ id: 'c1', userId: 'u1' }), comment({ id: 'c2', userId: 'u2' })],
        allowCreation: true
      }
    })
    const buttons = wrapper.findAll('[data-testid="comment-reply-button"]')
    await buttons[0]!.trigger('click')
    await wrapper.get('[data-testid="comment-reply-input"]').setValue('旧回复草稿')

    await buttons[1]!.trigger('click')
    expect((wrapper.get('[data-testid="comment-reply-input"]').element as HTMLInputElement).value).toBe('')
  })

  // ---------- 论坛回复重载/分页内联重试状态 ----------

  it('renders compact LoadErrorState above replies and suppresses comment-empty when repliesError is set', async () => {
    const wrapper = mount(CommentPanel, {
      global,
      props: {
        comments: [],
        repliesError: '回复加载失败'
      }
    })

    expect(wrapper.find('[data-testid="comment-empty"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="load-error-state"]').text()).toContain('回复加载失败')
    await wrapper.get('[data-testid="comment-replies-retry"]').trigger('click')
    expect(wrapper.emitted('retry-replies')).toHaveLength(1)
  })

  it('replaces InfiniteScrollSentinel with compact LoadErrorState when loadMoreError is set', async () => {
    const wrapper = mount(CommentPanel, {
      global,
      props: {
        comments: [comment()],
        hasMore: true,
        loadMoreError: '下一页加载失败'
      }
    })

    expect(wrapper.find('[data-testid="comment-load-sentinel"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="comment-item"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="load-error-state"]').text()).toContain('下一页加载失败')
    await wrapper.get('[data-testid="comment-load-more-retry"]').trigger('click')
    expect(wrapper.emitted('retry-load-more')).toHaveLength(1)
  })
})
