/**
 * 评论管理页。
 *
 * 钉住：地址栏带来的条件（只看某人 / 某部作品）会用于查询并显示成可移除的条件；删除要写原因，
 * 根评论提示会连带回复；删完重拉并提示删了几条；老站游客没有可点开的账号；已删除里看得到谁删的、为什么。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import CommentsPage from '../../app/pages/admin/comments/index.vue'
import type { ModerationComment } from '../../app/features/content/model/commentModeration'

const api = vi.hoisted(() => ({
  fetchModerationComments: vi.fn(),
  deleteModerationComment: vi.fn(),
  approveModerationComment: vi.fn()
}))
vi.mock('../../app/features/content/api/commentModeration', () => api)

const navBadges = vi.hoisted(() => ({ refresh: vi.fn() }))
vi.mock('../../app/composables/admin/useAdminNavBadges', () => ({ useAdminNavBadges: () => navBadges }))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

function comment(overrides: Partial<ModerationComment> = {}): ModerationComment {
  return {
    id: '501',
    articleId: '77',
    articleTitle: '小马的故事',
    articleType: 'LITERATURE',
    authorId: '9',
    authorName: '夜流',
    authorAvatarUrl: '',
    legacyGuest: false,
    parentId: null,
    replyCount: 2,
    content: '加群领资源 12345',
    status: 'VISIBLE',
    likeCount: 3,
    createdAt: '2026-09-26T08:00:00Z',
    deletedBy: null,
    deletedByName: null,
    deletedAt: null,
    deleteReason: null,
    ...overrides
  }
}

function pageOf(content: ModerationComment[]) {
  return { content, totalElements: content.length, totalPages: content.length ? 1 : 0, number: 0, size: 20 }
}

async function typeInto(wrapper: ReturnType<typeof mount>, testid: string, value: string) {
  const field = wrapper.get(`[data-testid="${testid}"]`)
  ;(field.element as HTMLInputElement).value = value
  await field.trigger('input')
}

describe('AdminCommentsPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of Object.values(api)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    navBadges.refresh.mockClear()
    api.fetchModerationComments.mockResolvedValue(pageOf([
      comment(),
      comment({ id: '502', parentId: '480', replyCount: 0, likeCount: 0, authorId: '3', authorName: '老站的小明', legacyGuest: true, content: '好看' })
    ]))
  })

  it('lists visible comments newest first, linking each to its place in the work', async () => {
    const wrapper = mount(CommentsPage, { global })
    await flushPromises()

    expect(api.fetchModerationComments).toHaveBeenCalledWith({
      status: 'visible', keyword: '', articleId: '', userId: '', page: 1, size: 20
    }, expect.objectContaining({ signal: expect.any(AbortSignal) }))
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('2 条回复')
    expect(rows[0]!.text()).toContain('3 赞')
    expect(rows[0]!.get('a[href="/admin/users/9"]').text()).toBe('夜流')
    expect(rows[0]!.get('a[href="/literature/77?comment=501#comment-501"]').text()).toBe('小马的故事')
    // 0 赞时不喧宾夺主渲染噪音文案；老站游客的作者只是占位账号：显示署名、打标记，不链到账号
    expect(rows[1]!.text()).not.toContain('0 赞')
    expect(rows[1]!.text()).toContain('老站游客')
    expect(rows[1]!.find('a[href="/admin/users/3"]').exists()).toBe(false)
    expect(rows[1]!.find('[data-testid="admin-comments-only-user-502"]').exists()).toBe(false)
  })

  it('reads the author and work filters from the address bar and lets them be removed', async () => {
    setMockRoute({ path: '/admin/comments', query: { userId: '9', articleId: 'abc' } })
    const wrapper = mount(CommentsPage, { global })
    await flushPromises()

    // 不是合法编号的条件直接忽略，不拿去查
    expect(api.fetchModerationComments).toHaveBeenCalledWith(expect.objectContaining({ userId: '9', articleId: '' }), expect.objectContaining({ signal: expect.any(AbortSignal) }))
    expect(wrapper.get('[data-testid="admin-comments-filter-user"]').attributes('label')).toBe('作者：夜流')
    expect(wrapper.find('[data-testid="admin-comments-filter-article"]').exists()).toBe(false)

    await wrapper.get('[data-testid="admin-comments-filter-user"]').trigger('remove')
    await flushPromises()

    expect(api.fetchModerationComments).toHaveBeenLastCalledWith(expect.objectContaining({ userId: '', page: 1 }), expect.objectContaining({ signal: expect.any(AbortSignal) }))
    expect(useRouter().replace).toHaveBeenLastCalledWith({ query: expect.objectContaining({ userId: undefined }) })
  })

  it('narrows to one work from a row', async () => {
    const wrapper = mount(CommentsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-comments-only-article-501"]').trigger('click')
    await flushPromises()

    expect(api.fetchModerationComments).toHaveBeenLastCalledWith(expect.objectContaining({ articleId: '77', page: 1 }), expect.objectContaining({ signal: expect.any(AbortSignal) }))
    expect(useRouter().replace).toHaveBeenLastCalledWith({ query: expect.objectContaining({ articleId: '77' }) })
  })

  it('deletes with a reason, warns that the replies go too, and reloads', async () => {
    api.deleteModerationComment.mockResolvedValue({ articleId: '77', deletedCount: 3 })
    const wrapper = mount(CommentsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-comments-delete-501"]').trigger('click')
    expect(wrapper.get('[data-testid="comment-delete-replies"]').text()).toContain('2 条回复将一并删除')
    expect(wrapper.get('[data-testid="comment-delete-confirm"]').attributes('disabled')).toBeDefined()

    await wrapper.get('[data-preset="advertising"]').trigger('click')
    expect((wrapper.get('[data-testid="comment-delete-reason"]').element as HTMLTextAreaElement).value).toBe('广告或引流')
    await typeInto(wrapper, 'comment-delete-reason', '  广告引流到站外群  ')
    await wrapper.get('[data-testid="comment-delete-confirm"]').trigger('click')
    await flushPromises()

    expect(api.deleteModerationComment).toHaveBeenCalledWith('501', '广告引流到站外群', expect.objectContaining({ signal: expect.any(AbortSignal) }))
    expect(feedback.success).toHaveBeenCalledWith('已删除 3 条评论')
    expect(api.fetchModerationComments).toHaveBeenCalledTimes(2)
  })

  it('does not warn about replies when deleting a reply', async () => {
    const wrapper = mount(CommentsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-comments-delete-502"]').trigger('click')

    expect(wrapper.find('[data-testid="comment-delete-replies"]').exists()).toBe(false)
  })

  it('lists pending comments and approves one with badge refresh and reload', async () => {
    api.fetchModerationComments.mockResolvedValue(pageOf([
      comment({ id: '501', status: 'PENDING', content: '期待后续章节更新' })
    ]))
    api.approveModerationComment.mockResolvedValue({ articleId: '77', commentId: '501' })
    const wrapper = mount(CommentsPage, { global })
    await flushPromises()

    const tabs = wrapper.get('[data-testid="admin-comments-toolbar"] md-tabs')
    ;(tabs.element as HTMLElement & { activeTabIndex: number }).activeTabIndex = 1
    await tabs.trigger('change')
    await flushPromises()

    expect(api.fetchModerationComments).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'pending', page: 1 }),
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    )
    const row = wrapper.get('tbody tr')
    expect(row.find('a[href="/literature/77"]').exists()).toBe(true)

    await wrapper.get('[data-testid="admin-comments-approve-501"]').trigger('click')
    await flushPromises()

    expect(api.approveModerationComment).toHaveBeenCalledWith('501', expect.objectContaining({ signal: expect.any(AbortSignal) }))
    expect(feedback.success).toHaveBeenCalledWith('评论已通过审核并公开显示')
    expect(navBadges.refresh).toHaveBeenCalledTimes(1)
  })

  it('shows who deleted a comment and why, without delete buttons', async () => {
    api.fetchModerationComments.mockResolvedValue(pageOf([comment({
      status: 'DELETED', deletedBy: '1', deletedByName: '审核员乙', deletedAt: '2026-09-27T01:00:00Z', deleteReason: '广告引流'
    })]))
    const wrapper = mount(CommentsPage, { global })
    await flushPromises()

    // md-tabs 只在 change 事件的 target 上给出新下标
    const tabs = wrapper.get('[data-testid="admin-comments-toolbar"] md-tabs')
    ;(tabs.element as HTMLElement & { activeTabIndex: number }).activeTabIndex = 2
    await tabs.trigger('change')
    await flushPromises()

    expect(api.fetchModerationComments).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'deleted', page: 1 }), expect.objectContaining({ signal: expect.any(AbortSignal) }))
    const row = wrapper.get('tbody tr')
    expect(row.text()).toContain('审核员乙 删除于')
    expect(row.text()).toContain('广告引流')
    expect(wrapper.find('[data-testid="admin-comments-delete-501"]').exists()).toBe(false)
    // 删掉的评论已经定位不到了，只链回作品
    expect(row.find('a[href="/literature/77"]').exists()).toBe(true)
  })

  it('renders parent floor quote and reply target hierarchy for second-level replies, and handles legacy archived deletions cleanly', async () => {
    api.fetchModerationComments.mockResolvedValue(pageOf([
      comment({
        id: '510',
        parentId: '480',
        replyContext: {
          parentId: '480',
          parentAuthorName: '层主晨星',
          parentExcerpt: '怎么存档啊啊啊',
          parentDeleted: false,
          replyToAuthorName: '热心路人'
        },
        replyCount: 0,
        likeCount: 0,
        content: '谢谢解答'
      }),
      comment({
        id: '511',
        status: 'DELETED',
        deletedBy: null,
        deletedByName: null,
        deletedAt: null,
        deleteReason: null,
        content: '历史迁移已删除评论'
      })
    ]))
    const wrapper = mount(CommentsPage, { global })
    await flushPromises()

    const replyRow = wrapper.findAll('tbody tr')[0]!
    const quote = replyRow.get('[data-testid="comment-parent-quote"]')
    expect(quote.attributes('href')).toBe('/literature/77?comment=480#comment-480')
    expect(quote.text()).toContain('@层主晨星')
    expect(quote.text()).toContain('怎么存档啊啊啊')
    const replyBody = replyRow.get('[data-testid="comment-reply-body"]')
    expect(replyBody.text()).toContain('回复 @热心路人')
    expect(replyBody.text()).toContain('谢谢解答')

    // 切换到已删除列表：无操作人与时间的老站归档删除行显示清晰说明，而非断句
    const tabs = wrapper.get('[data-testid="admin-comments-toolbar"] md-tabs')
    ;(tabs.element as HTMLElement & { activeTabIndex: number }).activeTabIndex = 2
    await tabs.trigger('change')
    await flushPromises()

    const archivedRow = wrapper.findAll('tbody tr')[1]!
    expect(archivedRow.text()).toContain('历史归档删除')
    expect(archivedRow.text()).not.toContain('删除于')
  })

  it('renders station smiley shortcodes as inline images instead of raw bracket text', async () => {
    api.fetchModerationComments.mockResolvedValue(pageOf([
      comment({ id: '601', content: '太棒啦 [g=小马/flutteryay.png]' })
    ]))
    const wrapper = mount(CommentsPage, { global })
    await flushPromises()

    const row = wrapper.get('tbody tr')
    const smileyImg = row.get('[data-testid="smiley-text"] img')
    expect(smileyImg.attributes('src')).toBe('/smilies/%E5%B0%8F%E9%A9%AC/flutteryay.png')
    expect(row.text()).toContain('太棒啦')
    expect(row.text()).not.toContain('[g=小马/flutteryay.png]')
  })
})
