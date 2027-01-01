import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import CommentPanel from '../../../app/components/content/detail/CommentPanel.vue'
import CommentThreadItem from '../../../app/components/content/detail/CommentThreadItem.vue'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'
import type { ArticleCommentView } from '../../../app/features/content/api/articleDetail'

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
    content: '原始内容',
    postedAt: '2026-07-19 01:02',
    likes: 0,
    isLiked: false,
    ...overrides
  }
}

describe('CommentThreadItem pin and edit controls', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('renders pinned badge on pinned root comments only and edited indicator on edited root and child comments', () => {
    const wrapper = mount(CommentThreadItem, {
      global,
      props: {
        comment: comment({
          id: 'root',
          pinned: true,
          editedAt: '2026-07-19T02:00:00Z',
          children: [
            comment({ id: 'child', pinned: true, editedAt: '2026-07-19T02:05:00Z' })
          ]
        }),
        prefix: 'video.detail',
        targetCommentId: '',
        creationAllowed: true,
        likingIds: [],
        replyingToId: null,
        replyDraft: ''
      }
    })

    // Pinned badge appears only once (root), never on child replies
    expect(wrapper.findAll('[data-testid="comment-pinned-badge"]')).toHaveLength(1)
    expect(wrapper.findAll('[data-testid="comment-edited-indicator"]')).toHaveLength(2)
  })

  it('shows pin/unpin button only on root comments when pinnable and emits flipped state', async () => {
    const wrapper = mount(CommentThreadItem, {
      global,
      props: {
        comment: comment({
          id: 'root',
          pinned: false,
          children: [comment({ id: 'child', userId: 'u2' })]
        }),
        prefix: 'video.detail',
        targetCommentId: '',
        creationAllowed: true,
        likingIds: [],
        replyingToId: null,
        replyDraft: '',
        pinnable: true,
        currentUserId: 'creator'
      }
    })

    const pinButtons = wrapper.findAll('[data-testid="comment-pin-button"]')
    expect(pinButtons).toHaveLength(1)

    await pinButtons[0]!.trigger('click')
    expect(wrapper.emitted('comment-pin')?.[0]?.[0]).toEqual({ commentId: 'root', pinned: true })

    await wrapper.setProps({
      comment: comment({ id: 'root', pinned: true }),
      pinningIds: ['root']
    })
    expect(wrapper.get('[data-testid="comment-pin-button"]').attributes('disabled')).toBeDefined()
  })

  it('supports inline editing for own root and child comments with save, cancel, and busy state', async () => {
    const rootComment = comment({
      id: 'root',
      userId: 'me',
      content: '原根评论',
      children: [
        comment({ id: 'child-mine', userId: 'me', content: '原回复' }),
        comment({ id: 'child-other', userId: 'other', content: '他人回复' })
      ]
    })

    const wrapper = mount(CommentThreadItem, {
      global,
      props: {
        comment: rootComment,
        prefix: 'video.detail',
        targetCommentId: '',
        creationAllowed: true,
        likingIds: [],
        replyingToId: null,
        replyDraft: '',
        editable: true,
        editingIds: [],
        currentUserId: 'me'
      }
    })

    // Only own root + own child get edit buttons (not other's child)
    const editButtons = wrapper.findAll('[data-testid="comment-edit-button"]')
    expect(editButtons).toHaveLength(2)

    // Open root inline editor, cancel it
    await editButtons[0]!.trigger('click')
    expect(wrapper.find('[data-testid="comment-edit-composer"]').exists()).toBe(true)
    expect((wrapper.get('[data-testid="comment-edit-input"]').element as HTMLTextAreaElement).value).toBe('原根评论')
    await wrapper.get('[data-testid="comment-edit-cancel"]').trigger('click')
    expect(wrapper.find('[data-testid="comment-edit-composer"]').exists()).toBe(false)

    // Open child inline editor, modify text, save
    await editButtons[1]!.trigger('click')
    const input = wrapper.get('[data-testid="comment-edit-input"]')
    expect((input.element as HTMLTextAreaElement).value).toBe('原回复')
    await input.setValue('修改后的回复')
    await wrapper.get('[data-testid="comment-edit-save"]').trigger('click')

    expect(wrapper.emitted('comment-edit')?.[0]?.[0]).toEqual({
      commentId: 'child-mine',
      content: '修改后的回复'
    })

    // Busy state disables controls while saving
    await wrapper.setProps({ editingIds: ['child-mine'] })
    expect(wrapper.get('[data-testid="comment-edit-input"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="comment-edit-save"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="comment-edit-cancel"]').attributes('disabled')).toBeDefined()

    // Once parent finishes and updates the comment, inline editor closes automatically
    await wrapper.setProps({
      editingIds: [],
      comment: {
        ...rootComment,
        children: [
          comment({ id: 'child-mine', userId: 'me', content: '修改后的回复', editedAt: '2026-07-19T03:00:00Z' }),
          comment({ id: 'child-other', userId: 'other', content: '他人回复' })
        ]
      }
    })
    expect(wrapper.find('[data-testid="comment-edit-composer"]').exists()).toBe(false)
  })

  it('hides edit and pin buttons for guest, banned/masked, and pending comments', () => {
    const wrapper = mount(CommentThreadItem, {
      global,
      props: {
        comment: comment({ id: 'pending-root', userId: 'me', pending: true, children: [
          comment({ id: 'guest-child', userId: 'me', authorGuest: true }),
          comment({ id: 'banned-child', userId: 'me', authorBanned: true, contentMasked: true })
        ] }),
        prefix: 'video.detail',
        targetCommentId: '',
        creationAllowed: true,
        likingIds: [],
        replyingToId: null,
        replyDraft: '',
        pinnable: true,
        editable: true,
        currentUserId: 'me'
      }
    })

    expect(wrapper.find('[data-testid="comment-pin-button"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="comment-edit-button"]').exists()).toBe(false)
  })

  it('closes inline editor when content, contentHtml, or editedAt changes on save completion, and keeps it open on failed save', async () => {
    const baseComment = comment({
      id: 'root',
      userId: 'me',
      content: '原始内容'
    })

    const wrapper = mount(CommentThreadItem, {
      global,
      props: {
        comment: baseComment,
        prefix: 'video.detail',
        targetCommentId: '',
        creationAllowed: true,
        likingIds: [],
        replyingToId: null,
        replyDraft: '',
        editable: true,
        editingIds: [],
        currentUserId: 'me'
      }
    })

    // 1. Failed save: editingIds transitions ['root'] -> [] without changing content/contentHtml/editedAt
    await wrapper.get('[data-testid="comment-edit-button"]').trigger('click')
    await wrapper.get('[data-testid="comment-edit-input"]').setValue('未保存的草稿')
    await wrapper.get('[data-testid="comment-edit-save"]').trigger('click')
    await wrapper.setProps({ editingIds: ['root'] })
    await wrapper.setProps({ editingIds: [] })

    expect(wrapper.find('[data-testid="comment-edit-composer"]').exists()).toBe(true)
    expect((wrapper.get('[data-testid="comment-edit-input"]').element as HTMLTextAreaElement).value).toBe('未保存的草稿')

    // 2. Retry save succeeds with only contentHtml updated -> editor closes
    await wrapper.get('[data-testid="comment-edit-save"]').trigger('click')
    await wrapper.setProps({ editingIds: ['root'] })
    const htmlUpdated = comment({
      id: 'root',
      userId: 'me',
      content: '原始内容',
      contentHtml: '<p>未保存的草稿</p>'
    })
    await wrapper.setProps({ editingIds: [], comment: htmlUpdated })

    expect(wrapper.find('[data-testid="comment-edit-composer"]').exists()).toBe(false)

    // 3. Edit again and succeed with only editedAt updated -> editor closes
    await wrapper.get('[data-testid="comment-edit-button"]').trigger('click')
    await wrapper.get('[data-testid="comment-edit-input"]').setValue('再次编辑')
    await wrapper.get('[data-testid="comment-edit-save"]').trigger('click')
    await wrapper.setProps({ editingIds: ['root'] })
    await wrapper.setProps({
      editingIds: [],
      comment: {
        ...htmlUpdated,
        editedAt: '2026-07-19T04:00:00Z'
      }
    })

    expect(wrapper.find('[data-testid="comment-edit-composer"]').exists()).toBe(false)
  })
})

describe('CommentPanel pin and edit forwarding', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    const session = useAuthSession() as unknown as {
      authToken: { value: string | null }
      currentUser: { value: unknown }
    }
    session.authToken.value = 'test-token'
    session.currentUser.value = { id: 'me', nickname: '我', username: 'me' }
  })

  it('forwards comment-pin and comment-edit events when pinnable and editable are enabled', async () => {
    const wrapper = mount(CommentPanel, {
      global,
      props: {
        comments: [
          comment({ id: 'c1', userId: 'other', content: '别人评论', pinned: false }),
          comment({ id: 'c2', userId: 'me', content: '我的评论', editedAt: '2026-07-19T02:00:00Z' })
        ],
        pinnable: true,
        editable: true
      }
    })

    // Creator can pin another user's root comment
    await wrapper.findAll('[data-testid="comment-pin-button"]')[0]!.trigger('click')
    expect(wrapper.emitted('comment-pin')?.[0]?.[0]).toEqual({ commentId: 'c1', pinned: true })

    // Logged-in user can edit their own comment (and only theirs)
    const editButtons = wrapper.findAll('[data-testid="comment-edit-button"]')
    expect(editButtons).toHaveLength(1)
    await editButtons[0]!.trigger('click')
    await wrapper.get('[data-testid="comment-edit-input"]').setValue('改后的评论')
    await wrapper.get('[data-testid="comment-edit-save"]').trigger('click')
    expect(wrapper.emitted('comment-edit')?.[0]?.[0]).toEqual({ commentId: 'c2', content: '改后的评论' })
  })

  it('hides pin and edit actions when pinnable and editable props are omitted', () => {
    const wrapper = mount(CommentPanel, {
      global,
      props: {
        comments: [comment({ id: 'c1', userId: 'me' })]
      }
    })

    expect(wrapper.find('[data-testid="comment-pin-button"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="comment-edit-button"]').exists()).toBe(false)
  })
})
