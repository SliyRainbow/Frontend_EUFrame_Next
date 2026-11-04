/**
 * 评论区里的装扮：一页的作者一次批量取（主楼、楼中楼、精彩回复都算，老站游客不算），
 * 头像外圈画头像框、昵称旁挂头衔；没穿的、取不到的什么都不画。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, useState } from '#imports'
import CommentPanel from '../../../app/components/content/detail/CommentPanel.vue'
import type { ArticleCommentView } from '../../../app/features/content/api/article-detail'

const api = vi.hoisted(() => ({ fetchAppearances: vi.fn() }))
vi.mock('../../../app/features/decoration/api/decoration', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../app/features/decoration/api/decoration')>()),
  ...api
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    MentionPicker: { props: ['open'], template: '<div />' }
  }
}

function comment(overrides: Partial<ArticleCommentView> = {}): ArticleCommentView {
  return {
    id: 'c1', userId: 'u1', author: '用户', avatarUrl: '', content: '内容', postedAt: '今天', likes: 0, isLiked: false,
    ...overrides
  }
}

describe('CommentPanel decorations', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useState('decoration-public-appearances').value = {}
    api.fetchAppearances.mockReset()
  })

  it('fetches everyone on the page at once and dresses their avatars and names', async () => {
    api.fetchAppearances.mockResolvedValue({
      u1: { avatarFrame: { itemId: '3', name: '樱花', imageUrl: '/api/uploads/frames/sakura.png' }, title: null },
      u2: { avatarFrame: null, title: { itemId: '5', name: '元老', text: '元老', color: '#c27c00' } }
    })
    const wrapper = mount(CommentPanel, {
      global,
      props: {
        comments: [
          comment({ children: [comment({ id: 'c2', userId: 'u2', author: '回复者' })] }),
          comment({ id: 'c3', userId: '3423', author: '小马迷', authorGuest: true })
        ],
        highlightedComments: [comment({ id: 'c4', userId: 'u3' })]
      }
    })
    await flushPromises()

    expect(api.fetchAppearances).toHaveBeenCalledTimes(1)
    expect([...api.fetchAppearances.mock.calls[0]![0]].sort()).toEqual(['u1', 'u2', 'u3'])
    const root = wrapper.findAll('[data-testid="comment-item"]').find(item => item.attributes('data-comment-id') === 'c1')!
    expect(root.get('[data-testid="avatar-frame"]').attributes('src')).toBe('/api/uploads/frames/sakura.png')
    const reply = root.get('[data-testid="comment-reply-item"]')
    expect(reply.get('[data-testid="user-title-badge"]').text()).toBe('元老')
    expect(reply.find('[data-testid="avatar-frame"]').exists()).toBe(false)
  })

  it('draws nothing when the decorations cannot be fetched', async () => {
    api.fetchAppearances.mockRejectedValue(new Error('offline'))
    const wrapper = mount(CommentPanel, { global, props: { comments: [comment()] } })
    await flushPromises()

    expect(wrapper.find('[data-testid="avatar-frame"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="user-title-badge"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="comment-item"]').text()).toContain('内容')
  })
})
