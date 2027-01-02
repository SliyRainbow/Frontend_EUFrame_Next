/**
 * 用户治理中心页（/account/moderation）测试。
 *
 * 覆盖：举报/处罚页签面板按需异步加载与未激活页签延迟挂载、深链 `?tab=sanctions` 初始化、
 * 以及处罚申诉弹窗 `SanctionAppealDialog` 按需异步加载与 `v-if` 首次打开锁存挂载。
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import type { MyReportItem, MyReportsPage } from '../../app/features/moderation/api/reports'
import type { MyAppealItem, MySanctionItem } from '../../app/features/moderation/api/sanctions'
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
    warning: vi.fn(),
    info: vi.fn()
  })
}))

const session = { sessionKey: ref('user-1'), isAuthenticated: ref(true) }
vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => session
}))

const REPORT_ITEM: MyReportItem = {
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

function makeReportsPage(items: MyReportItem[]): MyReportsPage {
  return {
    content: items,
    totalElements: items.length,
    totalPages: 1,
    number: 0,
    size: 20,
    first: true,
    last: true,
    empty: items.length === 0,
    numberOfElements: items.length
  }
}

const globalStubs = {
  UIcon: { props: ['name'], template: '<span class="ui-icon-stub" />' },
  NuxtLink: { props: ['to'], template: '<a :href="typeof to === \'string\' ? to : \'\'"><slot /></a>' },
  Teleport: { template: '<div><slot /></div>' }
}

describe('AccountModerationPage lazy loading', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    setMockRoute({ path: '/account/moderation', query: {} })
    session.sessionKey.value = 'user-1'
    session.isAuthenticated.value = true
    apiMocks.fetchMyReports.mockReset().mockResolvedValue(makeReportsPage([REPORT_ITEM]))
    apiMocks.fetchMySanctions.mockReset().mockResolvedValue([SANCTION_ACTIVE])
    apiMocks.submitSanctionAppeal.mockReset()
    apiMocks.feedbackSuccess.mockReset()
  })

  it('declares moderation panels and SanctionAppealDialog with defineAsyncComponent and v-if latch', () => {
    const pageSource = readFileSync(resolve(process.cwd(), 'app/pages/account/moderation.vue'), 'utf8')
    expect(pageSource).not.toMatch(/^\s*import\s+[^\n]*AccountModerationReportsPanel\.vue/m)
    expect(pageSource).not.toMatch(/^\s*import\s+[^\n]*AccountModerationSanctionsPanel\.vue/m)
    expect(pageSource).toContain('defineAsyncComponent(() => import(\'../../components/moderation/AccountModerationReportsPanel.vue\'))')
    expect(pageSource).toContain('defineAsyncComponent(() => import(\'../../components/moderation/AccountModerationSanctionsPanel.vue\'))')
    expect(pageSource).toContain('v-if="activatedTabs.reports"')
    expect(pageSource).toContain('v-if="activatedTabs.sanctions"')

    const panelSource = readFileSync(resolve(process.cwd(), 'app/components/moderation/AccountModerationSanctionsPanel.vue'), 'utf8')
    expect(panelSource).not.toMatch(/^\s*import\s+[^\n]*SanctionAppealDialog\.vue/m)
    expect(panelSource).toContain('defineAsyncComponent(() => import(\'./SanctionAppealDialog.vue\'))')
    expect(panelSource).toContain('v-if="appealDialogMounted || appealingSanction !== null"')
  })

  it('defers mounting the inactive sanctions panel until the sanctions tab is activated', async () => {
    const wrapper = mount(ModerationPage, {
      global: { stubs: globalStubs }
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(apiMocks.fetchMyReports).toHaveBeenCalledTimes(1)
    expect(apiMocks.fetchMySanctions).not.toHaveBeenCalled()
    expect(wrapper.find('#moderation-panel-reports').exists()).toBe(true)
    expect(wrapper.find('[data-testid="moderation-report-item-101"]').exists()).toBe(true)
    expect(wrapper.find('#moderation-panel-sanctions').exists()).toBe(false)
    expect(wrapper.find('[data-testid="moderation-sanctions-panel"]').exists()).toBe(false)

    await wrapper.get('[data-testid="moderation-tab-sanctions"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(apiMocks.fetchMySanctions).toHaveBeenCalledTimes(1)
    expect(wrapper.find('#moderation-panel-sanctions').exists()).toBe(true)
    expect(wrapper.find('[data-testid="moderation-sanction-item-201"]').exists()).toBe(true)

    // Switch back to reports: both panels remain mounted and neither refetches
    await wrapper.get('[data-testid="moderation-tab-reports"]').trigger('click')
    await flushPromises()
    expect(apiMocks.fetchMyReports).toHaveBeenCalledTimes(1)
    expect(apiMocks.fetchMySanctions).toHaveBeenCalledTimes(1)
    expect(wrapper.find('#moderation-panel-sanctions').exists()).toBe(true)

    wrapper.unmount()
  })

  it('defers mounting the inactive reports panel when deep-linked to ?tab=sanctions', async () => {
    setMockRoute({ path: '/account/moderation', query: { tab: 'sanctions' } })

    const wrapper = mount(ModerationPage, {
      global: { stubs: globalStubs }
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(apiMocks.fetchMySanctions).toHaveBeenCalledTimes(1)
    expect(apiMocks.fetchMyReports).not.toHaveBeenCalled()
    expect(wrapper.find('#moderation-panel-sanctions').exists()).toBe(true)
    expect(wrapper.find('[data-testid="moderation-sanction-item-201"]').exists()).toBe(true)
    expect(wrapper.find('#moderation-panel-reports').exists()).toBe(false)

    await wrapper.get('[data-testid="moderation-tab-reports"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(apiMocks.fetchMyReports).toHaveBeenCalledTimes(1)
    expect(wrapper.find('#moderation-panel-reports').exists()).toBe(true)
    expect(wrapper.find('[data-testid="moderation-report-item-101"]').exists()).toBe(true)

    wrapper.unmount()
  })

  it('defers mounting SanctionAppealDialog until appeal is clicked and latches it mounted after close', async () => {
    const appealDialogStub = {
      name: 'SanctionAppealDialog',
      props: ['open', 'submitting', 'sanctionSummary', 'errorMessage'],
      emits: ['close', 'submit'],
      template: '<div data-testid="sanction-appeal-dialog-stub" :data-open="String(open)" />'
    }

    const wrapper = mount(AccountModerationSanctionsPanel, {
      props: {
        sanctions: [SANCTION_ACTIVE],
        loaded: true,
        pending: false,
        error: null,
        submittingAppeal: false,
        submitAppealHandler: vi.fn<(_sanctionId: string, _reason: string) => Promise<boolean>>().mockResolvedValue(true)
      },
      global: {
        stubs: {
          ...globalStubs,
          SanctionAppealDialog: appealDialogStub
        }
      }
    })

    // Initially unmounted
    expect(wrapper.find('[data-testid="sanction-appeal-dialog-stub"]').exists()).toBe(false)

    // Clicking appeal mounts and opens the dialog
    await wrapper.get('[data-testid="sanction-appeal-btn-201"]').trigger('click')
    expect(wrapper.get('[data-testid="sanction-appeal-dialog-stub"]').attributes('data-open')).toBe('true')

    // Closing keeps the latched dialog mounted with open=false
    wrapper.findComponent(appealDialogStub).vm.$emit('close')
    await flushPromises()
    expect(wrapper.get('[data-testid="sanction-appeal-dialog-stub"]').attributes('data-open')).toBe('false')

    wrapper.unmount()
  })

  it('resolves the real async SanctionAppealDialog on appeal click and submits an appeal', async () => {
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
    setMockRoute({ path: '/account/moderation', query: { tab: 'sanctions' } })

    const wrapper = mount(ModerationPage, {
      global: { stubs: globalStubs }
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-testid="sanction-appeal-dialog"]').exists()).toBe(false)

    await wrapper.get('[data-testid="sanction-appeal-btn-201"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-testid="sanction-appeal-dialog"]').exists()).toBe(true)
    await wrapper.get('[data-testid="sanction-appeal-reason"]').setValue('请求复核')
    await wrapper.get('[data-testid="sanction-appeal-submit"]').trigger('click')
    await flushPromises()

    expect(apiMocks.submitSanctionAppeal).toHaveBeenCalledWith(
      '201',
      { reason: '请求复核' },
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    )
    expect(apiMocks.feedbackSuccess).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-testid="sanction-appeal-dialog"]').exists()).toBe(false)

    wrapper.unmount()
  })
})
