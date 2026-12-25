/**
 * 举报中心的处置弹窗。
 *
 * 钉住：受理时能顺手处置被举报的评论、回复、帖子，处置了内容就必须写说明（它就是给作者看的原因）；
 * 先处置内容再结单——内容已经被别人处置掉也照常结单，处置失败则举报单保持打开；
 * 作品交给审核台，只给入口；驳回举报和内容已不在时不出现处置选项。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import ReportsPage from '../../app/pages/admin/reports/index.vue'
import { ApiError } from '../../app/services/http'
import type { AdminReportItem } from '../../app/features/moderation/api/reportAdmin'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'

const reports = vi.hoisted(() => ({ fetchAdminReports: vi.fn(), handleAdminReport: vi.fn() }))
vi.mock('../../app/features/moderation/api/reportAdmin', () => reports)

const targets = vi.hoisted(() => ({
  deleteModerationComment: vi.fn(),
  takeDownAdminForumTopic: vi.fn(),
  deleteAdminForumReply: vi.fn(),
  muteUser: vi.fn()
}))
vi.mock('../../app/features/content/api/commentModeration', () => ({ deleteModerationComment: targets.deleteModerationComment }))
vi.mock('../../app/features/forum/api/admin', () => ({
  takeDownAdminForumTopic: targets.takeDownAdminForumTopic,
  deleteAdminForumReply: targets.deleteAdminForumReply
}))
vi.mock('../../app/features/moderation/api/sanctionAdmin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../app/features/moderation/api/sanctionAdmin')>()),
  muteUser: targets.muteUser
}))

const badge = vi.hoisted(() => ({ refresh: vi.fn() }))
vi.mock('../../app/composables/admin/useAdminReportBadge', () => ({ useAdminReportBadge: () => badge }))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' }, Teleport: true } }

function report(overrides: Partial<AdminReportItem> = {}): AdminReportItem {
  return {
    id: '31', targetType: 'COMMENT', targetId: '501', targetExcerpt: '加群领资源', targetLink: '/literature/77',
    targetMissing: false, targetAuthorId: '9', targetAuthorName: '夜流', targetAuthorMuted: false,
    reporterId: '4', reporterName: '路人', reason: 'SPAM', detail: '', status: 'OPEN',
    handledBy: null, handledByName: null, handledNote: '', handledAt: null, createdAt: '2026-09-26T08:00:00Z',
    ...overrides
  }
}

async function mountWith(item: AdminReportItem) {
  reports.fetchAdminReports.mockResolvedValue({ content: [item], totalElements: 1, totalPages: 1, number: 0, size: 20 })
  const wrapper = mount(ReportsPage, { global })
  await flushPromises()
  return wrapper
}

async function typeNote(wrapper: ReturnType<typeof mount>, value: string) {
  const field = wrapper.get('[data-testid="admin-report-note"]')
  ;(field.element as HTMLInputElement).value = value
  await field.trigger('input')
}

describe('AdminReportsPage handling', () => {
  it('stops the content-removal, report-resolution and sanction chain after logout', async () => {
    let finish!: () => void
    targets.deleteModerationComment.mockReturnValue(new Promise<void>(resolve => { finish = resolve }))
    const wrapper = await mountWith(report())
    await wrapper.get('[data-testid="admin-report-resolve"]').trigger('click')
    await wrapper.get('[data-testid="admin-report-target-toggle"]').trigger('change')
    await typeNote(wrapper, 'audit')
    await wrapper.get('[data-testid="admin-report-confirm"]').trigger('click')
    useAuthSession().invalidateSession()
    finish()
    await flushPromises()
    expect(reports.handleAdminReport).not.toHaveBeenCalled()
    expect(targets.muteUser).not.toHaveBeenCalled()
    expect(feedback.success).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="admin-report-dialog"]').exists()).toBe(false)
    wrapper.unmount()
  })
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of [...Object.values(reports), ...Object.values(targets), badge.refresh]) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    reports.handleAdminReport.mockResolvedValue(undefined)
  })

  it('deletes the reported comment with the note as its reason, then resolves the report', async () => {
    targets.deleteModerationComment.mockResolvedValue({ articleId: '77', deletedCount: 1 })
    const wrapper = await mountWith(report())

    await wrapper.get('[data-testid="admin-report-resolve"]').trigger('click')
    await wrapper.get('[data-testid="admin-report-target-toggle"]').trigger('change')
    // 处置了内容就要写说明：作者会在通知里看到它
    expect(wrapper.get('[data-testid="admin-report-confirm"]').attributes('disabled')).toBeDefined()
    await typeNote(wrapper, '  站外引流  ')
    await wrapper.get('[data-testid="admin-report-confirm"]').trigger('click')
    await flushPromises()

    expect(targets.deleteModerationComment).toHaveBeenCalledWith('501', '站外引流', expect.anything())
    expect(reports.handleAdminReport).toHaveBeenCalledWith('31', { action: 'resolve', note: '站外引流' }, expect.anything())
    expect(targets.deleteModerationComment.mock.invocationCallOrder[0])
      .toBeLessThan(reports.handleAdminReport.mock.invocationCallOrder[0]!)
    expect(feedback.success).toHaveBeenCalledWith('举报已处理，评论已删除')
  })

  it('still resolves when someone else already removed the comment', async () => {
    targets.deleteModerationComment.mockRejectedValue(new ApiError(409, '这条评论已经删除了'))
    const wrapper = await mountWith(report())

    await wrapper.get('[data-testid="admin-report-resolve"]').trigger('click')
    await wrapper.get('[data-testid="admin-report-target-toggle"]').trigger('change')
    await typeNote(wrapper, '站外引流')
    await wrapper.get('[data-testid="admin-report-confirm"]').trigger('click')
    await flushPromises()

    expect(reports.handleAdminReport).toHaveBeenCalled()
    expect(feedback.error).not.toHaveBeenCalled()
  })

  it('keeps the report open when the content could not be handled', async () => {
    targets.deleteModerationComment.mockRejectedValue(new ApiError(500, '服务暂时不可用'))
    const wrapper = await mountWith(report())

    await wrapper.get('[data-testid="admin-report-resolve"]').trigger('click')
    await wrapper.get('[data-testid="admin-report-target-toggle"]').trigger('change')
    await typeNote(wrapper, '站外引流')
    await wrapper.get('[data-testid="admin-report-confirm"]').trigger('click')
    await flushPromises()

    expect(reports.handleAdminReport).not.toHaveBeenCalled()
    expect(feedback.error).toHaveBeenCalled()
    expect(wrapper.find('[data-testid="admin-report-target-action"]').exists()).toBe(true)
  })

  it.each([
    ['TOPIC' as const, 'takeDownAdminForumTopic' as const, '举报已处理，帖子已下架退回'],
    ['REPLY' as const, 'deleteAdminForumReply' as const, '举报已处理，回复已删除']
  ])('handles a reported %s in place', async (targetType, action, success) => {
    targets[action].mockResolvedValue(undefined)
    const wrapper = await mountWith(report({ targetType, targetId: '88' }))

    await wrapper.get('[data-testid="admin-report-resolve"]').trigger('click')
    await wrapper.get('[data-testid="admin-report-target-toggle"]').trigger('change')
    await typeNote(wrapper, '人身攻击')
    await wrapper.get('[data-testid="admin-report-confirm"]').trigger('click')
    await flushPromises()

    expect(targets[action]).toHaveBeenCalledWith('88', '人身攻击', expect.anything())
    expect(feedback.success).toHaveBeenCalledWith(success)
  })

  it('resolves without touching the content when the editor does not choose to', async () => {
    const wrapper = await mountWith(report())

    await wrapper.get('[data-testid="admin-report-resolve"]').trigger('click')
    await wrapper.get('[data-testid="admin-report-confirm"]').trigger('click')
    await flushPromises()

    expect(targets.deleteModerationComment).not.toHaveBeenCalled()
    expect(reports.handleAdminReport).toHaveBeenCalledWith('31', { action: 'resolve', note: undefined }, expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('举报已处理')
  })

  it('sends works to the review desk instead of handling them here', async () => {
    const wrapper = await mountWith(report({ targetType: 'ARTICLE', targetId: '77' }))

    await wrapper.get('[data-testid="admin-report-resolve"]').trigger('click')

    expect(wrapper.find('[data-testid="admin-report-target-action"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="admin-report-review-desk"]').attributes('href')).toBe('/admin/content?review=77')
  })

  it('offers no content action when dismissing or when the content is already gone', async () => {
    const dismissing = await mountWith(report())
    await dismissing.get('[data-testid="admin-report-dismiss"]').trigger('click')
    expect(dismissing.find('[data-testid="admin-report-target-action"]').exists()).toBe(false)

    const gone = await mountWith(report({ targetMissing: true, targetExcerpt: '', targetAuthorId: null }))
    await gone.get('[data-testid="admin-report-resolve"]').trigger('click')
    expect(gone.find('[data-testid="admin-report-target-action"]').exists()).toBe(false)
  })
})
