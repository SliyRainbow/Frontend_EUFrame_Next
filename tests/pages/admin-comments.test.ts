/**
 * 评论管理页。
 *
 * 钉住：地址栏带来的条件（只看某人 / 某部作品）会用于查询并显示成可移除的条件；删除要写原因，
 * 根评论提示会连带回复；删完重拉并提示删了几条；老站游客没有可点开的账号；已删除里看得到谁删的、为什么。
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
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

const forumRepliesApi = vi.hoisted(() => ({
  fetchAdminForumReplies: vi.fn(),
  highlightAdminForumReply: vi.fn(),
  deleteAdminForumReply: vi.fn()
}))
vi.mock('../../app/features/forum/api/admin', () => forumRepliesApi)

const commerceEvaluationsApi = vi.hoisted(() => ({
  fetchAdminEvaluations: vi.fn(),
  hideEvaluation: vi.fn(),
  unhideEvaluation: vi.fn()
}))
vi.mock('../../app/features/commerce/api/evaluationModeration', () => commerceEvaluationsApi)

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

async function settleAsyncPanel() {
  await vi.dynamicImportSettled()
  await flushPromises()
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
    for (const mock of Object.values(forumRepliesApi)) mock.mockReset()
    for (const mock of Object.values(commerceEvaluationsApi)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    navBadges.refresh.mockClear()
    forumRepliesApi.fetchAdminForumReplies.mockResolvedValue({
      content: [], totalElements: 0, totalPages: 0, number: 0, size: 20
    })
    commerceEvaluationsApi.fetchAdminEvaluations.mockResolvedValue({
      content: [], totalElements: 0, totalPages: 0, number: 1, size: 20
    })
    api.fetchModerationComments.mockResolvedValue(pageOf([
      comment(),
      comment({ id: '502', parentId: '480', replyCount: 0, likeCount: 0, authorId: '3', authorName: '老站的小明', legacyGuest: true, content: '好看' })
    ]))
  })

  it('lazy-loads all three moderation panels via defineAsyncComponent without static imports', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'app/components/admin/comments/AdminCommentsWorkspace.vue'),
      'utf8'
    )
    for (const component of [
      'AdminCommentsPanel.vue',
      'AdminForumRepliesPanel.vue',
      'AdminCommerceEvaluationsPanel.vue'
    ]) {
      expect(source, component).not.toMatch(new RegExp(`^\\s*import\\s+[^\\n]*${component.replace('.', '\\.')}`, 'm'))
      expect(source, component).toContain(`defineAsyncComponent(() => import('./${component}'))`)
    }
  })

  it('lists visible comments newest first, linking each to its place in the work', async () => {
    const wrapper = mount(CommentsPage, { global })
    await settleAsyncPanel()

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
    await settleAsyncPanel()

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
    await settleAsyncPanel()

    await wrapper.get('[data-testid="admin-comments-only-article-501"]').trigger('click')
    await flushPromises()

    expect(api.fetchModerationComments).toHaveBeenLastCalledWith(expect.objectContaining({ articleId: '77', page: 1 }), expect.objectContaining({ signal: expect.any(AbortSignal) }))
    expect(useRouter().replace).toHaveBeenLastCalledWith({ query: expect.objectContaining({ articleId: '77' }) })
  })

  it('deletes with a reason, warns that the replies go too, and reloads', async () => {
    api.deleteModerationComment.mockResolvedValue({ articleId: '77', deletedCount: 3 })
    const wrapper = mount(CommentsPage, { global })
    await settleAsyncPanel()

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
    await settleAsyncPanel()

    await wrapper.get('[data-testid="admin-comments-delete-502"]').trigger('click')

    expect(wrapper.find('[data-testid="comment-delete-replies"]').exists()).toBe(false)
  })

  it('lists pending comments and approves one with badge refresh and reload', async () => {
    api.fetchModerationComments.mockResolvedValue(pageOf([
      comment({ id: '501', status: 'PENDING', content: '期待后续章节更新' })
    ]))
    api.approveModerationComment.mockResolvedValue({ articleId: '77', commentId: '501' })
    const wrapper = mount(CommentsPage, { global })
    await settleAsyncPanel()

    await wrapper.findAll('[data-testid="admin-comments-toolbar"] [role="tab"]')[1]!.trigger('click')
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
    await settleAsyncPanel()

    await wrapper.findAll('[data-testid="admin-comments-toolbar"] [role="tab"]')[2]!.trigger('click')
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
    await settleAsyncPanel()

    const replyRow = wrapper.findAll('tbody tr')[0]!
    const quote = replyRow.get('[data-testid="comment-parent-quote"]')
    expect(quote.attributes('href')).toBe('/literature/77?comment=480#comment-480')
    expect(quote.text()).toContain('@层主晨星')
    expect(quote.text()).toContain('怎么存档啊啊啊')
    const replyBody = replyRow.get('[data-testid="comment-reply-body"]')
    expect(replyBody.text()).toContain('回复 @热心路人')
    expect(replyBody.text()).toContain('谢谢解答')

    // 切换到已删除列表：无操作人与时间的老站归档删除行显示清晰说明，而非断句
    await wrapper.findAll('[data-testid="admin-comments-toolbar"] [role="tab"]')[2]!.trigger('click')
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
    await settleAsyncPanel()

    const row = wrapper.get('tbody tr')
    const smileyImg = row.get('[data-testid="smiley-text"] img')
    expect(smileyImg.attributes('src')).toBe('/smilies/%E5%B0%8F%E9%A9%AC/flutteryay.png')
    expect(row.text()).toContain('太棒啦')
    expect(row.text()).not.toContain('[g=小马/flutteryay.png]')
  })

  it('switches between Work Comments, Topic Replies, and Product Reviews scopes and governs forum replies', async () => {
    forumRepliesApi.fetchAdminForumReplies.mockResolvedValue({
      content: [
        {
          id: '801',
          topicId: '468',
          topicTitle: '像素共绘活动总结帖',
          boardSlug: 'pony-chat',
          boardName: '小马经验杂谈',
          authorId: '19',
          authorName: '云宝画师',
          authorAvatarUrl: '',
          parentReplyId: null,
          floorNo: 2,
          parentFloorNo: null,
          parentAuthorName: null,
          parentExcerpt: null,
          parentDeleted: false,
          replyToAuthorName: null,
          content: '这张像素全景图拼得太震撼了！',
          imageUrls: [],
          status: 'PUBLISHED',
          reactionCount: 6,
          childCount: 2,
          highlighted: false,
          accepted: false,
          createdAt: '2026-12-15T10:00:00Z',
          deletedBy: null,
          deletedByName: null,
          deletedAt: null,
          deleteReason: null
        },
        {
          id: '802',
          topicId: '468',
          topicTitle: '像素共绘活动总结帖',
          boardSlug: 'pony-chat',
          boardName: '小马经验杂谈',
          authorId: '22',
          authorName: '紫悦',
          authorAvatarUrl: '',
          parentReplyId: '801',
          floorNo: null,
          parentFloorNo: 2,
          parentAuthorName: '云宝画师',
          parentExcerpt: '这张像素全景图拼得太震撼了！',
          parentDeleted: false,
          replyToAuthorName: '云宝画师',
          content: '标准最佳答案',
          imageUrls: [],
          status: 'PUBLISHED',
          reactionCount: 0,
          childCount: 0,
          highlighted: true,
          accepted: true,
          createdAt: '2026-12-15T10:05:00Z',
          deletedBy: null,
          deletedByName: null,
          deletedAt: null,
          deleteReason: null
        }
      ],
      totalElements: 2,
      totalPages: 1,
      number: 0,
      size: 20
    })
    forumRepliesApi.highlightAdminForumReply.mockResolvedValue(undefined)
    forumRepliesApi.deleteAdminForumReply.mockResolvedValue(undefined)

    const wrapper = mount(CommentsPage, { global })
    await settleAsyncPanel()

    expect(wrapper.get('[data-testid="admin-comments-scope-works"]').attributes('aria-selected')).toBe('true')
    expect(wrapper.find('[data-testid="admin-comments-toolbar"]').exists()).toBe(true)
    expect(forumRepliesApi.fetchAdminForumReplies).not.toHaveBeenCalled()
    expect(commerceEvaluationsApi.fetchAdminEvaluations).not.toHaveBeenCalled()

    // 切换到「帖子评论」分栏
    await wrapper.get('[data-testid="admin-comments-scope-forum"]').trigger('click')
    await settleAsyncPanel()

    expect(useRouter().replace).toHaveBeenLastCalledWith({ query: { scope: 'forum' } })
    expect(commerceEvaluationsApi.fetchAdminEvaluations).not.toHaveBeenCalled()
    expect(forumRepliesApi.fetchAdminForumReplies).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'PUBLISHED', page: 1, size: 20 }),
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    )
    const rows = wrapper.findAll('[data-testid="admin-forum-replies-table"] tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('#2 楼')
    expect(rows[0]!.text()).toContain('2 条楼中楼')
    expect(rows[1]!.text()).toContain('已采纳回答')
    expect(rows[1]!.text()).toContain('精彩回复')
    // 已采纳回答受保护不可直接删除
    expect(wrapper.get('[data-testid="admin-forum-replies-delete-802"]').attributes('disabled')).toBeDefined()

    // 标记精彩回复
    await wrapper.get('[data-testid="admin-forum-replies-highlight-801"]').trigger('click')
    await flushPromises()
    expect(forumRepliesApi.highlightAdminForumReply).toHaveBeenCalledWith(
      '801',
      true,
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    )

    // 删除主楼回帖：提示连带删除楼中楼并携带审计理由
    await wrapper.get('[data-testid="admin-forum-replies-delete-801"]').trigger('click')
    expect(wrapper.get('[data-testid="forum-reply-delete-children-warning"]').text()).toContain('2 条楼中楼回复将一并删除')
    await wrapper.get('[data-preset="advertising"]').trigger('click')
    await wrapper.get('[data-testid="forum-reply-delete-confirm"]').trigger('click')
    await flushPromises()
    expect(forumRepliesApi.deleteAdminForumReply).toHaveBeenCalledWith(
      '801',
      '广告或站外引流',
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    )

    // 切换到「商品评价」分栏
    await wrapper.get('[data-testid="admin-comments-scope-commerce"]').trigger('click')
    await settleAsyncPanel()
    expect(useRouter().replace).toHaveBeenLastCalledWith({ query: { scope: 'commerce' } })
    expect(wrapper.find('[data-testid="admin-evaluations-panel"]').exists()).toBe(true)
    expect(commerceEvaluationsApi.fetchAdminEvaluations).toHaveBeenCalled()

    // 切回「作品评论」分栏，验证三个标签来回切换后渲染正常
    await wrapper.get('[data-testid="admin-comments-scope-works"]').trigger('click')
    await settleAsyncPanel()
    expect(useRouter().replace).toHaveBeenLastCalledWith({ query: {} })
    expect(wrapper.find('[data-testid="admin-comments-toolbar"]').exists()).toBe(true)
    expect(api.fetchModerationComments).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })
})
