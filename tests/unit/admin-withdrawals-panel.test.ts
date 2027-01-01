import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import type { AdminWithdrawal, WithdrawalPayout, WithdrawalStatus } from '../../app/features/commerce/model/settlement'

const fetchAdminWithdrawalsMock = vi.fn()
const startWithdrawalPayoutMock = vi.fn()
const fetchMerchantFundsMock = vi.fn()

const sessionState = {
  currentUser: ref<{ id: string, role: string } | null>({ id: '99', role: 'ADMIN' }),
  sessionKey: ref('admin-99')
}

vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => sessionState
}))

vi.mock('../../app/composables/admin/useAdminNavBadges', () => ({
  useAdminNavBadges: () => ({
    counts: ref({ withdrawals: 1 }),
    refresh: vi.fn(async () => {})
  })
}))

vi.mock('../../app/composables/ui/useFeedback', () => ({
  useFeedback: () => ({
    success: vi.fn(),
    error: vi.fn()
  })
}))

vi.mock('../../app/composables/admin/useAdminErrorHandler', () => ({
  useAdminErrorHandler: () => vi.fn()
}))

vi.mock('../../app/features/commerce/api/withdrawalAdmin', () => ({
  fetchAdminWithdrawals: (...args: unknown[]) => fetchAdminWithdrawalsMock(...args),
  startWithdrawalPayout: (...args: unknown[]) => startWithdrawalPayoutMock(...args),
  isAdminWithdrawalStale: () => false,
  markWithdrawalPaid: vi.fn(),
  rejectWithdrawal: vi.fn()
}))

vi.mock('../../app/features/commerce/api/merchantAdmin', () => ({
  fetchMerchantFunds: (...args: unknown[]) => fetchMerchantFundsMock(...args)
}))

function createWithdrawal(overrides: Partial<AdminWithdrawal> = {}): AdminWithdrawal {
  return {
    id: '7001',
    withdrawalNo: 'WD20261003080000abcd',
    merchantId: '11',
    merchantName: 'Test Shop',
    amount: '275.50',
    status: 'REQUESTED',
    payoutMethod: 'ALIPAY',
    accountMask: '**** 6789',
    bankName: null,
    requestedAt: '2026-10-03T08:00:00Z',
    handledBy: null,
    processingAt: null,
    closedAt: null,
    paymentReference: null,
    rejectReason: null,
    ...overrides
  }
}

const ModalDialogStub = defineComponent({
  name: 'ModalDialog',
  inheritAttrs: false,
  props: {
    open: { type: Boolean, required: true },
    title: { type: String, default: '' }
  },
  emits: ['close'],
  setup(props, { attrs, emit, slots }) {
    return () => h('div', {
      'data-testid': attrs['data-testid'],
      'data-open': String(props.open),
      'data-title': props.title
    }, [
      h('button', {
        'type': 'button',
        'data-testid': `${String(attrs['data-testid'] ?? 'dialog')}-close-trigger`,
        'onClick': () => emit('close')
      }),
      slots.default?.(),
      slots.actions?.()
    ])
  }
})

const DataTableStub = defineComponent({
  name: 'DataTable',
  props: {
    rows: { type: Array, required: true }
  },
  setup(props, { slots }) {
    return () => h('div', { 'data-testid': 'admin-withdrawals-table' },
      props.rows.map(row => h('div', { key: (row as AdminWithdrawal).id }, [
        slots['cell-actions']?.({ row })
      ]))
    )
  }
})

const panelStubs = {
  PageHeader: true,
  AdminListToolbar: true,
  LoadErrorState: true,
  PaginationBar: true,
  AdminCopyableText: true,
  UIcon: true,
  NuxtLink: true,
  DataTable: DataTableStub,
  ModalDialog: ModalDialogStub
}

describe('AdminWithdrawalsPanel lazy-loaded payout dialog', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    setMockRoute({ path: '/admin/commerce/withdrawals', query: {} })
    sessionState.currentUser.value = { id: '99', role: 'ADMIN' }
    sessionState.sessionKey.value = 'admin-99'
    fetchAdminWithdrawalsMock.mockReset()
    startWithdrawalPayoutMock.mockReset()
    fetchMerchantFundsMock.mockReset()
  })

  it('avoids static import of AdminWithdrawalPayoutDialog and gates it with payoutDialogMounted', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'app/components/admin/commerce/AdminWithdrawalsPanel.vue'),
      'utf8'
    )
    expect(source).not.toMatch(/^\s*import\s+[^\n]*AdminWithdrawalPayoutDialog\.vue/m)
    expect(source).toContain('defineAsyncComponent(() => import(\'./AdminWithdrawalPayoutDialog.vue\'))')
    expect(source).toMatch(/<AdminWithdrawalPayoutDialog\b[^>]*\bv-if="payoutDialogMounted"/)
  })

  it('does not mount AdminWithdrawalPayoutDialog on initial render, mounts on start payout click, and preserves latch on close', async () => {
    const withdrawal = createWithdrawal()
    fetchAdminWithdrawalsMock.mockResolvedValue({
      content: [withdrawal],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 20
    })

    const { default: AdminWithdrawalsPanel } = await import('../../app/components/admin/commerce/AdminWithdrawalsPanel.vue')
    const wrapper = mount(AdminWithdrawalsPanel, {
      global: { stubs: panelStubs }
    })

    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-testid="admin-withdrawal-payout-dialog"]').exists()).toBe(false)

    await wrapper.get('[data-testid="admin-withdrawals-start-7001"]').trigger('click')
    await nextTick()
    await vi.dynamicImportSettled()
    await flushPromises()

    const dialog = wrapper.get('[data-testid="admin-withdrawal-payout-dialog"]')
    expect(dialog.attributes('data-open')).toBe('true')
    expect(dialog.find('[data-testid="admin-withdrawal-payout-step-confirm"]').exists()).toBe(true)
    expect(dialog.text()).toContain(withdrawal.withdrawalNo)
    expect(startWithdrawalPayoutMock).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="admin-withdrawal-payout-dialog-close-trigger"]').trigger('click')
    await nextTick()

    expect(wrapper.get('[data-testid="admin-withdrawal-payout-dialog"]').attributes('data-open')).toBe('false')

    wrapper.unmount()
  })

  it('mounts AdminWithdrawalPayoutDialog with continue mode when clicking continue on a processing withdrawal', async () => {
    const processingWithdrawal = createWithdrawal({
      id: '7002',
      withdrawalNo: 'WD20261003090000efgh',
      status: 'PROCESSING' as WithdrawalStatus,
      handledBy: '99',
      processingAt: '2026-10-03T09:00:00Z'
    })
    const payoutResult: WithdrawalPayout = {
      withdrawal: processingWithdrawal,
      holderName: 'Alice',
      accountNo: '13800006789'
    }

    setMockRoute({ path: '/admin/commerce/withdrawals', query: { status: 'PROCESSING' } })
    fetchAdminWithdrawalsMock.mockResolvedValue({
      content: [processingWithdrawal],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 20
    })
    startWithdrawalPayoutMock.mockResolvedValue(payoutResult)
    fetchMerchantFundsMock.mockResolvedValue({
      settledNetAmount: '500.00',
      settledCommissionAmount: '25.00',
      settledPoints: 0,
      settledOrders: 3,
      pendingAmount: '0.00',
      pendingPoints: 0,
      withdrawingAmount: '275.50',
      withdrawnAmount: '0.00',
      availableAmount: '224.50'
    })

    const { default: AdminWithdrawalsPanel } = await import('../../app/components/admin/commerce/AdminWithdrawalsPanel.vue')
    const wrapper = mount(AdminWithdrawalsPanel, {
      global: { stubs: panelStubs }
    })

    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-testid="admin-withdrawal-payout-dialog"]').exists()).toBe(false)

    await wrapper.get('[data-testid="admin-withdrawals-continue-7002"]').trigger('click')
    await nextTick()
    await vi.dynamicImportSettled()
    await flushPromises()

    const dialog = wrapper.get('[data-testid="admin-withdrawal-payout-dialog"]')
    expect(dialog.attributes('data-open')).toBe('true')
    expect(startWithdrawalPayoutMock).toHaveBeenCalledWith('7002', expect.objectContaining({ signal: expect.any(AbortSignal) }))

    wrapper.unmount()
  })
})
