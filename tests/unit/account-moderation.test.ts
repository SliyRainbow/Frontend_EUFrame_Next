import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import { fetchMyReports, type MyReportItem, type MyReportsPage } from '../../app/features/moderation/api/reports'
import { fetchMySanctions, submitSanctionAppeal, type MyAppealItem, type MySanctionItem } from '../../app/features/moderation/api/sanctions'
import AccountModerationReportsPanel from '../../app/components/moderation/AccountModerationReportsPanel.vue'
import AccountModerationSanctionsPanel from '../../app/components/moderation/AccountModerationSanctionsPanel.vue'
import ModerationPage from '../../app/pages/account/moderation.vue'

const apiMocks = vi.hoisted(() => ({
  fetchMyReports: vi.fn(),
  fetchMySanctions: vi.fn(),
  submitSanctionAppeal: vi.fn(),
  feedbackSuccess: vi.fn()
}))

vi.mock('../../app/features/moderation/api/reports', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../app/features/moderation/api/reports')>()
  return {
    ...actual,
    fetchMyReports: (...args: unknown[]) => apiMocks.fetchMyReports(...args)
  }
})

vi.mock('../../app/features/moderation/api/sanctions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../app/features/moderation/api/sanctions')>()
  return {
    ...actual,
    fetchMySanctions: (...args: unknown[]) => apiMocks.fetchMySanctions(...args),
    submitSanctionAppeal: (...args: unknown[]) => apiMocks.submitSanctionAppeal(...args)
  }
})

vi.mock('../../app/composables/ui/useFeedback', () => ({
  useFeedback: () => ({
    success: apiMocks.feedbackSuccess,
    error: vi.fn(),
    info: vi.fn()
  })
}))

const session = { sessionKey: ref('user-1'), isAuthenticated: ref(true) }
vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => session
}))

const REPORT_RESOLVED: MyReportItem = {
  id: '101',
  targetType: 'TOPIC',
  targetId: '42',
  targetExcerpt: '涉嫌广告引流的帖子标题',
  targetLink: '/community/topic/42',
  targetMissing: false,
  reason: 'SPAM',
  detail: '连续发了三条引流广告',
  status: 'RESOLVED',
  handleNote: '已核实违规并下架相关内容',
  createdAt: '2026-12-20T08:00:00Z',
  handledAt: '2026-12-20T10:30:00Z'
}

const REPORT_MISSING: MyReportItem = {
  id: '102',
  targetType: 'COMMENT',
  targetId: '88',
  targetExcerpt: '已被删除的违规评论片段',
  targetLink: '/literature/77',
  targetMissing: true,
  reason: 'ABUSE',
  detail: null,
  status: 'OPEN',
  handleNote: null,
  createdAt: '2026-12-21T09:00:00Z',
  handledAt: null
}

const SANCTION_ACTIVE: MySanctionItem = {
  id: '201',
  type: 'MUTE',
  reason: '多次发布引流广告',
  startsAt: '2026-12-25T00:00:00Z',
  expiresAt: '2027-01-01T00:00:00Z',
  revokedAt: null,
  active: true,
  latestAppealStatus: null,
  latestAppeal: null
}

const SANCTION_PENDING_APPEAL: MySanctionItem = {
  id: '202',
  type: 'MUTE',
  reason: '争执中使用不当言辞',
  startsAt: '2026-12-24T00:00:00Z',
  expiresAt: null,
  revokedAt: null,
  active: true,
  latestAppealStatus: 'PENDING',
  latestAppeal: {
    id: '301',
    status: 'PENDING',
    reason: '系引用对方原文并非人身攻击',
    reviewNote: null,
    createdAt: '2026-12-24T02:00:00Z',
    reviewedAt: null
  }
}

const SANCTION_REVOKED_APPROVED: MySanctionItem = {
  id: '203',
  type: 'MUTE',
  reason: '误判刷屏',
  startsAt: '2026-12-10T00:00:00Z',
  expiresAt: '2026-12-17T00:00:00Z',
  revokedAt: '2026-12-11T05:00:00Z',
  active: false,
  latestAppealStatus: 'APPROVED',
  latestAppeal: {
    id: '302',
    status: 'APPROVED',
    reason: '网络抖动导致重复提交',
    reviewNote: '核实属实，已提前解除禁言',
    createdAt: '2026-12-10T01:00:00Z',
    reviewedAt: '2026-12-11T05:00:00Z'
  }
}

function makeReportsPage(items: MyReportItem[], overrides: Partial<MyReportsPage> = {}): MyReportsPage {
  return {
    content: items,
    totalElements: items.length,
    totalPages: 1,
    number: 0,
    size: 20,
    first: true,
    last: true,
    empty: items.length === 0,
    numberOfElements: items.length,
    ...overrides
  }
}

const globalStubs = {
  UIcon: { props: ['name'], template: '<span class="ui-icon-stub" />' },
  NuxtLink: { props: ['to'], template: '<a :href="typeof to === \'string\' ? to : \'\'"><slot /></a>' },
  Teleport: { template: '<div><slot /></div>' }
}

beforeEach(() => {
  resetNuxtImportMocks()
  setMockRoute({ path: '/account/moderation', query: {} })
  session.sessionKey.value = 'user-1'
  session.isAuthenticated.value = true
  apiMocks.fetchMyReports.mockReset().mockResolvedValue(makeReportsPage([REPORT_RESOLVED, REPORT_MISSING]))
  apiMocks.fetchMySanctions.mockReset().mockResolvedValue([SANCTION_ACTIVE, SANCTION_PENDING_APPEAL, SANCTION_REVOKED_APPROVED])
  apiMocks.submitSanctionAppeal.mockReset()
  apiMocks.feedbackSuccess.mockReset()
})

describe('moderation user API clients', () => {
  it('fetches my reports with status/page/size query and normalizes IDs', async () => {
    const actualReports = await vi.importActual<typeof import('../../app/features/moderation/api/reports')>(
      '../../app/features/moderation/api/reports'
    )
    const fetcher = vi.fn().mockResolvedValue({
      data: {
        content: [{
          id: 101,
          targetType: 'TOPIC',
          targetId: 42,
          targetExcerpt: '帖子摘要',
          targetLink: '/community/topic/42',
          targetMissing: false,
          reason: 'SPAM',
          detail: '说明',
          status: 'RESOLVED',
          handleNote: '已处理',
          createdAt: '2026-12-20T08:00:00Z',
          handledAt: '2026-12-20T10:30:00Z'
        }],
        totalElements: 1,
        totalPages: 1,
        number: 0,
        size: 20,
        first: true,
        last: true,
        empty: false,
        numberOfElements: 1
      }
    })

    const page = await actualReports.fetchMyReports({ status: 'RESOLVED', page: 2, size: 10 }, { fetcher })
    expect(fetcher).toHaveBeenCalledWith('/api/v1/moderation/reports/mine', expect.objectContaining({
      query: { status: 'RESOLVED', page: 2, size: 10 }
    }))
    expect(page.content[0]).toMatchObject({ id: '101', targetId: '42', status: 'RESOLVED', handleNote: '已处理' })
  })

  it('fetches my sanctions and submits a trimmed sanction appeal', async () => {
    const actualSanctions = await vi.importActual<typeof import('../../app/features/moderation/api/sanctions')>(
      '../../app/features/moderation/api/sanctions'
    )
    const fetcher = vi.fn()
      .mockResolvedValueOnce({
        data: [{
          id: 201,
          type: 'MUTE',
          reason: '广告',
          startsAt: '2026-12-25T00:00:00Z',
          expiresAt: null,
          revokedAt: null,
          active: true,
          latestAppealStatus: null,
          latestAppeal: null
        }]
      })
      .mockResolvedValueOnce({
        data: {
          id: 305,
          sanctionId: 201,
          reason: '误判说明',
          status: 'PENDING',
          reviewNote: null,
          reviewedAt: null,
          createdAt: '2026-12-26T00:00:00Z'
        }
      })

    const sanctions = await actualSanctions.fetchMySanctions({ limit: 30 }, { fetcher })
    expect(fetcher).toHaveBeenNthCalledWith(1, '/api/v1/moderation/sanctions/mine', expect.objectContaining({
      query: { limit: 30 }
    }))
    expect(sanctions[0]).toMatchObject({ id: '201', active: true, latestAppealStatus: null })

    const appeal = await actualSanctions.submitSanctionAppeal('201', { reason: '  误判说明  ' }, { fetcher })
    expect(fetcher).toHaveBeenNthCalledWith(2, '/api/v1/moderation/sanctions/201/appeal', expect.objectContaining({
      method: 'POST',
      body: { reason: '误判说明' }
    }))
    expect(appeal).toMatchObject({ id: '305', sanctionId: '201', status: 'PENDING', reason: '误判说明' })
  })
})

describe('AccountModerationReportsPanel', () => {
  it('renders report items with status badges, safe target links, targetMissing state, and disposition notes', () => {
    const wrapper = mount(AccountModerationReportsPanel, {
      props: {
        reports: [REPORT_RESOLVED, REPORT_MISSING],
        statusFilter: '',
        page: 1,
        totalPages: 2,
        totalElements: 25,
        loaded: true,
        pending: false,
        error: null
      },
      global: { stubs: globalStubs }
    })

    expect(wrapper.find('[data-testid="moderation-report-item-101"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="moderation-report-status-101"]').text()).toBe('已受理')
    expect(wrapper.find('[data-testid="moderation-report-link-101"]').attributes('href')).toBe('/community/topic/42')
    expect(wrapper.find('[data-testid="moderation-report-disposition-101"]').text()).toContain('已核实违规并下架相关内容')

    expect(wrapper.find('[data-testid="moderation-report-item-102"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="moderation-report-missing-102"]').text()).toContain('被举报内容已删除或不可访问')
    expect(wrapper.find('[data-testid="moderation-report-link-102"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="moderation-reports-pagination"]').exists()).toBe(true)
  })

  it('emits filter and page events when status pills or pagination buttons are clicked', async () => {
    const wrapper = mount(AccountModerationReportsPanel, {
      props: {
        reports: [REPORT_RESOLVED],
        statusFilter: '',
        page: 1,
        totalPages: 2,
        totalElements: 25,
        loaded: true,
        pending: false,
        error: null
      },
      global: { stubs: globalStubs }
    })

    await wrapper.find('[data-testid="moderation-reports-filter-RESOLVED"]').trigger('click')
    expect(wrapper.emitted('filter')).toEqual([['RESOLVED']])

    await wrapper.find('[data-testid="moderation-reports-next"]').trigger('click')
    expect(wrapper.emitted('page')).toEqual([[2]])
  })
})

describe('AccountModerationSanctionsPanel', () => {
  it('renders active/revoked sanctions, review notes, and disables appeal when a PENDING appeal exists', () => {
    const wrapper = mount(AccountModerationSanctionsPanel, {
      props: {
        sanctions: [SANCTION_ACTIVE, SANCTION_PENDING_APPEAL, SANCTION_REVOKED_APPROVED],
        loaded: true,
        pending: false,
        error: null,
        submittingAppeal: false,
        submitAppealHandler: vi.fn().mockResolvedValue(true)
      },
      global: { stubs: globalStubs }
    })

    expect(wrapper.find('[data-testid="moderation-sanction-state-201"]').text()).toBe('生效中')
    expect(wrapper.find('[data-testid="sanction-appeal-btn-201"]').attributes('disabled')).toBeUndefined()

    expect(wrapper.find('[data-testid="moderation-sanction-appeal-status-202"]').text()).toBe('申诉审核中')
    expect(wrapper.find('[data-testid="sanction-appeal-btn-202"]').attributes('disabled')).toBeDefined()

    expect(wrapper.find('[data-testid="moderation-sanction-state-203"]').text()).toBe('已解除')
    expect(wrapper.find('[data-testid="moderation-sanction-appeal-detail-203"]').text()).toContain('核实属实，已提前解除禁言')
  })

  it('opens the appeal dialog and submits a non-blank appeal reason', async () => {
    const submitAppealHandler = vi.fn().mockResolvedValue(true)
    const wrapper = mount(AccountModerationSanctionsPanel, {
      props: {
        sanctions: [SANCTION_ACTIVE],
        loaded: true,
        pending: false,
        error: null,
        submittingAppeal: false,
        submitAppealHandler
      },
      global: { stubs: globalStubs }
    })

    await wrapper.find('[data-testid="sanction-appeal-btn-201"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(wrapper.find('[data-testid="sanction-appeal-dialog"]').exists()).toBe(true)

    const submitBtn = wrapper.find('[data-testid="sanction-appeal-submit"]')
    expect(submitBtn.attributes('disabled')).toBeDefined()

    await wrapper.find('[data-testid="sanction-appeal-reason"]').setValue('  这是误判，并未发布广告  ')
    expect(submitBtn.attributes('disabled')).toBeUndefined()

    await submitBtn.trigger('click')
    await flushPromises()
    expect(submitAppealHandler).toHaveBeenCalledWith('201', '这是误判，并未发布广告')
  })
})

describe('/account/moderation page integration', () => {
  it('loads reports by default, filters by status, switches to sanctions tab, and updates sanction after appeal', async () => {
    const createdAppeal: MyAppealItem = {
      id: '310',
      sanctionId: '201',
      reason: '请求复核',
      status: 'PENDING',
      reviewNote: null,
      reviewedAt: null,
      createdAt: '2026-12-26T12:00:00Z'
    }
    apiMocks.submitSanctionAppeal.mockResolvedValue(createdAppeal)

    const wrapper = mount(ModerationPage, {
      global: { stubs: globalStubs }
    })
    await flushPromises()

    expect(apiMocks.fetchMyReports).toHaveBeenCalledWith(
      { status: undefined, page: 1, size: 20 },
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    )
    expect(wrapper.find('[data-testid="moderation-report-item-101"]').exists()).toBe(true)

    // Filter reports by OPEN
    apiMocks.fetchMyReports.mockResolvedValueOnce(makeReportsPage([REPORT_MISSING]))
    await wrapper.find('[data-testid="moderation-reports-filter-OPEN"]').trigger('click')
    await flushPromises()
    expect(apiMocks.fetchMyReports).toHaveBeenLastCalledWith(
      { status: 'OPEN', page: 1, size: 20 },
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    )
    expect(wrapper.find('[data-testid="moderation-report-item-101"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="moderation-report-item-102"]').exists()).toBe(true)

    // Switch to sanctions tab
    await wrapper.find('[data-testid="moderation-tab-sanctions"]').trigger('click')
    await flushPromises()
    expect(apiMocks.fetchMySanctions).toHaveBeenCalledWith(
      { limit: 50 },
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    )
    expect(wrapper.find('[data-testid="moderation-sanction-item-201"]').exists()).toBe(true)

    // Submit appeal for sanction 201 -> button becomes disabled with PENDING badge
    await wrapper.find('[data-testid="sanction-appeal-btn-201"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    await wrapper.find('[data-testid="sanction-appeal-reason"]').setValue('请求复核')
    await wrapper.find('[data-testid="sanction-appeal-submit"]').trigger('click')
    await flushPromises()

    expect(apiMocks.submitSanctionAppeal).toHaveBeenCalledWith(
      '201',
      { reason: '请求复核' },
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    )
    expect(apiMocks.feedbackSuccess).toHaveBeenCalled()
    expect(wrapper.find('[data-testid="moderation-sanction-appeal-status-201"]').text()).toBe('申诉审核中')
    expect(wrapper.find('[data-testid="sanction-appeal-btn-201"]').attributes('disabled')).toBeDefined()
    wrapper.unmount()
  })
})

// Keep direct imports referenced for type-check completeness
void fetchMyReports
void fetchMySanctions
void submitSanctionAppeal
