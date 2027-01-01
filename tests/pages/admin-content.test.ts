/**
 * 后台内容审核页：默认打开待审队列；从队列处理完一篇自动打开下一篇；驳回、下架、删除先填原因；
 * ?review=作品ID 直接打开那一篇，处理完回到列表并去掉这个参数。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import ContentPage from '../../app/pages/admin/content/index.vue'
import type { ContentArticleDetail } from '../../app/features/content/model/article'
import type { ContentReviewDetail, ReviewQueueItem } from '../../app/features/content/model/review'

const api = vi.hoisted(() => ({
  fetchAdminContentList: vi.fn(),
  fetchReviewQueue: vi.fn(),
  fetchReviewDetail: vi.fn(),
  fetchReviewChapter: vi.fn(),
  reviewContent: vi.fn(),
  takeDownContent: vi.fn(),
  deleteContentByModerator: vi.fn(),
  reviseContentByModerator: vi.fn()
}))
vi.mock('../../app/features/content/api/review', () => api)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    NuxtLink: { template: '<a><slot /></a>' },
    Teleport: true,
    ReviewModeratorEditor: { template: '<div />' }
  }
}

function article(id: string, title: string): ContentArticleDetail {
  return {
    id, authorId: '9', type: 'VIDEO', status: 'PUBLISHED', visibility: 'PUBLIC', title, summary: '简介',
    bodyHtml: '', rating: 'GENERAL', publishedAt: null, updatedAt: '2026-09-27T00:00:00Z', version: 3, tags: [], taxonomy: [],
    cover: null, author: null, stats: { views: 0, likes: 0, comments: 0, favorites: 0 }, content: { kind: 'VIDEO', episodes: [] }
  }
}

function detail(id: string, title: string, overrides: Partial<ContentReviewDetail> = {}): ContentReviewDetail {
  return {
    id, type: 'VIDEO', status: 'IN_REVIEW', version: 3, createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-27T00:00:00Z',
    publishedAt: null, rejectionReason: null, author: { id: '9', username: 'author', nickname: null, submissionCount: 1, rejectedCount: 0 },
    pending: 'SUBMISSION', revision: null, current: article(id, title), proposed: null, media: [], history: [], riskFlags: [],
    ...overrides
  }
}

function queueItem(id: string, title: string): ReviewQueueItem {
  return { id, subject: 'SUBMISSION', type: 'VIDEO', title, authorId: '9', authorUsername: 'author', authorNickname: null,
    coverUrl: null, submittedAt: '2026-09-27T00:00:00Z', version: 3 }
}

function page<T>(content: T[]) {
  return { content, totalElements: content.length, totalPages: 1, size: 20, number: 0, first: true, last: true }
}

async function typeReason(wrapper: ReturnType<typeof mount>, value: string) {
  const field = wrapper.get('[data-testid="review-reason-text"]')
  ;(field.element as HTMLInputElement).value = value
  await field.trigger('input')
}

describe('admin content review page', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    Object.values(api).forEach(mock => mock.mockReset())
    Object.values(feedback).forEach(mock => mock.mockReset())
    api.fetchAdminContentList.mockResolvedValue(page([]))
    api.reviewContent.mockResolvedValue(undefined)
    api.takeDownContent.mockResolvedValue(undefined)
  })

  it('works through the queue: approving one opens the next', async () => {
    api.fetchReviewQueue
      .mockResolvedValueOnce(page([queueItem('1', '第一篇'), queueItem('2', '第二篇')]))
      .mockResolvedValueOnce(page([queueItem('2', '第二篇')]))
    api.fetchReviewDetail.mockImplementation(async (id: string) => detail(id, id === '1' ? '第一篇' : '第二篇'))
    const wrapper = mount(ContentPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="admin-review-queue"]').text()).toContain('第一篇')
    await wrapper.get('[data-testid="queue-open-1"]').trigger('click')
    await flushPromises()
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(wrapper.get('[data-testid="review-workbench-title"]').text()).toBe('第一篇')

    await wrapper.get('[data-testid="review-approve"]').trigger('click')
    await flushPromises()

    expect(api.reviewContent).toHaveBeenCalledWith('1', 'approve', { note: undefined, version: 3 }, expect.any(Object))
    expect(feedback.success).toHaveBeenCalledWith('《第一篇》已通过，作品已公开')
    expect(api.fetchReviewDetail).toHaveBeenLastCalledWith('2', expect.any(Object))
    expect(wrapper.get('[data-testid="review-workbench-title"]').text()).toBe('第二篇')
  })

  it('rejects with a reason and goes back to the list when the work was opened by link', async () => {
    setMockRoute({ query: { review: '1' } })
    api.fetchReviewQueue.mockResolvedValue(page([]))
    api.fetchReviewDetail.mockResolvedValue(detail('1', '第一篇'))
    const wrapper = mount(ContentPage, { global })
    await flushPromises()
    await vi.dynamicImportSettled()
    await flushPromises()

    await wrapper.get('[data-testid="review-reject"]').trigger('click')
    await typeReason(wrapper, '画面太糊')
    await wrapper.get('[data-testid="review-reason-confirm"]').trigger('click')
    await flushPromises()

    expect(api.reviewContent).toHaveBeenCalledWith('1', 'reject', {
      reasonCode: 'CONTENT_QUALITY', reason: '画面太糊', note: undefined, version: 3
    }, expect.any(Object))
    expect(feedback.success).toHaveBeenCalledWith('《第一篇》已驳回，已通知作者')
    expect(wrapper.find('[data-testid="review-workbench"]').exists()).toBe(false)
    expect(useRouter().replace).toHaveBeenCalledWith({ query: { review: undefined } })
  })

  it('takes a published work down with a reason', async () => {
    setMockRoute({ query: { review: '1' } })
    api.fetchReviewQueue.mockResolvedValue(page([]))
    api.fetchReviewDetail.mockResolvedValue(detail('1', '第一篇', { status: 'PUBLISHED', pending: null }))
    const wrapper = mount(ContentPage, { global })
    await flushPromises()
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-testid="review-decision"]').exists()).toBe(false)
    await wrapper.get('[data-testid="review-take-down"]').trigger('click')
    expect(wrapper.get('[data-testid="review-reason-dialog"]').text()).toContain('下架《第一篇》')
    await typeReason(wrapper, '资源失效了')
    await wrapper.get('[data-testid="review-reason-confirm"]').trigger('click')
    await flushPromises()

    expect(api.takeDownContent).toHaveBeenCalledWith('1', {
      reasonCode: 'COPYRIGHT', reason: '资源失效了', note: undefined, version: 3
    }, expect.any(Object))
    expect(feedback.success).toHaveBeenCalledWith('《第一篇》已下架并退回作者')
  })

  it('shows that the queue is clear', async () => {
    api.fetchReviewQueue.mockResolvedValue(page([]))
    const wrapper = mount(ContentPage, { global })
    await flushPromises()
    expect(wrapper.text()).toContain('当前暂无待审核稿件')
  })

  it('syncs the initial content view from route query', async () => {
    setMockRoute({ query: { view: 'all' } })
    api.fetchAdminContentList.mockResolvedValue(page([]))
    const wrapper = mount(ContentPage, { global })
    await flushPromises()
    expect(api.fetchAdminContentList).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-testid="admin-content-works"]').exists()).toBe(true)
  })
})
