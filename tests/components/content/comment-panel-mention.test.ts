import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import CommentPanel from '../../../app/components/content/detail/CommentPanel.vue'
import type { ArticleCommentSubmitPayload, CommentSubmitResult } from '../../../app/composables/content/useArticleComments'
import { useAuthDialog } from '../../../app/composables/auth/useAuthDialog'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'

/**
 * 回复框的 @ 入口。
 *
 * 只有论坛传 `mentionable` 才出现——content 域后端白名单不放行 span[data-mention]，
 * 文章评论开了也是白开。提交时必须把点选的 { id, label } 名单一起抛出去，
 * 由页面层还原成 span；组件本身不做任何"扫描 @昵称 反查用户"。
 */
const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    // 真正的选人面板会去打搜索接口，这里换成一个直接吐出固定用户的桩
    MentionPicker: {
      props: ['open'],
      emits: ['select', 'close'],
      template: '<button data-testid="stub-pick" @click="$emit(\'select\', { id: \'42\', label: \'圣刃\' })" />'
    }
  }
}

const comments = [{ id: 'c1', userId: 'u1', author: '用户', avatarUrl: '/a.svg', content: '内容', postedAt: '今天', likes: 0, isLiked: false }]

describe('CommentPanel @ mentions', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    // 未登录时输入框是只读的，@ 也不该能点；这里直接把会话置为已登录
    const session = useAuthSession() as unknown as {
      authToken: { value: string | null }
      currentUser: { value: unknown }
    }
    session.authToken.value = 'test-token'
    session.currentUser.value = { id: 'me', nickname: '我', username: 'me' }
  })

  it('hides the mention button unless the host opts in', () => {
    const wrapper = mount(CommentPanel, { global, props: { comments, allowCreation: true } })
    expect(wrapper.find('[data-testid="comment-mention"]').exists()).toBe(false)
  })

  it('shows the mention button for forum replies', () => {
    const wrapper = mount(CommentPanel, { global, props: { comments, mentionable: true, allowCreation: true } })
    expect(wrapper.find('[data-testid="comment-mention"]').exists()).toBe(true)
  })

  it('replaces the composer toolbar with a unified login prompt for guests and restores the composer once signed in', async () => {
    const session = useAuthSession() as unknown as {
      authToken: { value: string | null }
      currentUser: { value: unknown }
    }
    session.authToken.value = null
    session.currentUser.value = null
    const { authDialog } = useAuthDialog()

    const wrapper = mount(CommentPanel, { global, props: { comments, mentionable: true, allowCreation: true } })
    const guestPrompt = wrapper.get('[data-testid="comment-guest-prompt"]')
    expect(guestPrompt.text()).toContain('请先')
    expect(guestPrompt.text()).toContain('登录')
    expect(guestPrompt.text()).toContain('后发表评论')
    expect(wrapper.find('[data-testid="comment-input"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="comment-submit"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="comment-mention"]').exists()).toBe(false)

    await wrapper.get('[data-testid="comment-guest-login"]').trigger('click')
    expect(authDialog.value.open).toBe(true)

    session.authToken.value = 'test-token'
    session.currentUser.value = { id: 'me', nickname: '我', username: 'me' }
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="comment-guest-prompt"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="comment-input"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="comment-submit"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="comment-mention"]').exists()).toBe(true)
  })

  it('inserts the readable token and submits the picked user via onSubmitComment', async () => {
    const onSubmitComment = vi.fn<(payload: ArticleCommentSubmitPayload) => Promise<CommentSubmitResult>>(async () => ({ ok: true }))
    const wrapper = mount(CommentPanel, { global, props: { comments, mentionable: true, allowCreation: true, onSubmitComment } })

    await wrapper.get('[data-testid="comment-mention"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="stub-pick"]').trigger('click')

    const input = wrapper.get('[data-testid="comment-input"]').element as HTMLInputElement
    expect(input.value).toBe('@圣刃 ')

    await wrapper.get('[data-testid="comment-input"]').setValue('@圣刃 在吗')
    await wrapper.get('[data-testid="comment-submit"]').trigger('click')
    await flushPromises()

    expect(onSubmitComment).toHaveBeenCalledTimes(1)
    expect(onSubmitComment).toHaveBeenCalledWith({
      content: '@圣刃 在吗',
      mentions: [{ id: '42', label: '圣刃' }]
    })
    expect(input.value).toBe('')
  })

  it('clears the mention list after confirmed success so the next reply starts clean', async () => {
    const onSubmitComment = vi.fn<(payload: ArticleCommentSubmitPayload) => Promise<CommentSubmitResult>>(async () => ({ ok: true }))
    const wrapper = mount(CommentPanel, { global, props: { comments, mentionable: true, allowCreation: true, onSubmitComment } })

    await wrapper.get('[data-testid="comment-mention"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="stub-pick"]').trigger('click')
    await wrapper.get('[data-testid="comment-submit"]').trigger('click')
    await flushPromises()

    await wrapper.get('[data-testid="comment-input"]').setValue('第二条')
    await wrapper.get('[data-testid="comment-submit"]').trigger('click')
    await flushPromises()

    expect(onSubmitComment).toHaveBeenNthCalledWith(2, { content: '第二条', mentions: [] })
  })

  it('preserves draft and mentions when submission fails and retries cleanly', async () => {
    const onSubmitComment = vi.fn<(payload: ArticleCommentSubmitPayload) => Promise<CommentSubmitResult>>()
      .mockResolvedValueOnce({ ok: false, error: '提交失败' })
      .mockResolvedValueOnce({ ok: true })
    const wrapper = mount(CommentPanel, { global, props: { comments, mentionable: true, allowCreation: true, onSubmitComment } })

    await wrapper.get('[data-testid="comment-mention"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="stub-pick"]').trigger('click')
    await wrapper.get('[data-testid="comment-input"]').setValue('@圣刃 重试测试')
    await wrapper.get('[data-testid="comment-submit"]').trigger('click')
    await flushPromises()

    const input = wrapper.get('[data-testid="comment-input"]').element as HTMLInputElement
    expect(input.value).toBe('@圣刃 重试测试')
    expect(wrapper.get('[data-testid="comment-error"]').text()).toBe('提交失败')

    await wrapper.get('[data-testid="comment-submit"]').trigger('click')
    await flushPromises()

    expect(onSubmitComment).toHaveBeenNthCalledWith(2, {
      content: '@圣刃 重试测试',
      mentions: [{ id: '42', label: '圣刃' }]
    })
    expect(input.value).toBe('')
    expect(wrapper.find('[data-testid="comment-error"]').exists()).toBe(false)
  })

  it('lazy-loads MentionPicker via defineAsyncComponent without static imports in CommentPanel and CommentThreadItem', () => {
    const cases = [
      {
        file: 'app/components/content/detail/CommentPanel.vue',
        guard: 'v-if="mentionPickerMounted || (mentionPickerOpen && !isSubmitting)"'
      },
      {
        file: 'app/components/content/detail/CommentThreadItem.vue',
        guard: 'v-if="mentionPickerMounted || (mentionPickerOpen && !submitting)"'
      }
    ]

    for (const { file, guard } of cases) {
      const source = readFileSync(resolve(process.cwd(), file), 'utf8')
      expect(source, file).not.toMatch(/^\s*import\s+[^\n]*MentionPicker\.vue/m)
      expect(source, file).toContain('defineAsyncComponent(() => import(\'../editor/MentionPicker.vue\'))')
      expect(source, file).toContain(guard)
    }
  })

  it('defers mounting MentionPicker until the @ button is clicked and latches it once opened', async () => {
    const wrapper = mount(CommentPanel, { global, props: { comments, mentionable: true, allowCreation: true } })
    await flushPromises()

    expect(wrapper.find('[data-testid="stub-pick"]').exists()).toBe(false)

    await wrapper.get('[data-testid="comment-mention"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="stub-pick"]').exists()).toBe(true)

    // 关闭后保持挂载（锁存），避免重复挂载开销
    await wrapper.get('[data-testid="comment-mention"]').trigger('click')
    expect(wrapper.find('[data-testid="stub-pick"]').exists()).toBe(true)
  })

  it('defers mounting the inline reply MentionPicker until the reply @ button is clicked', async () => {
    const wrapper = mount(CommentPanel, { global, props: { comments, mentionable: true, allowCreation: true } })
    await wrapper.get('[data-testid="comment-reply-button"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="comment-reply-mention"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="stub-pick"]').exists()).toBe(false)

    await wrapper.get('[data-testid="comment-reply-mention"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="stub-pick"]').exists()).toBe(true)

    await wrapper.get('[data-testid="comment-reply-mention"]').trigger('click')
    expect(wrapper.find('[data-testid="stub-pick"]').exists()).toBe(true)
  })
})
