import { apiProblem } from '../../fixtures/api-problem'
/**
 * 申请提现对话框。
 *
 * 钉住：说清钱打到哪（只露打码后的账号与户名）、可提现与单笔下限；金额按 model 的
 * withdrawalAmountProblem 就地提示（没填时不报错）、不合规时不能提交；「全部提现」填满可提现；
 * 交上去的是去掉首尾空白的十进制字符串，成功后清空并交回那一笔；后端说页面过时（409，或下限刚被调高）
 * 时通知页面重拉，格式问题不算；误关后再打开金额还在。
 */
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import MerchantWithdrawalDialog from '../../../app/components/merchant/MerchantWithdrawalDialog.vue'
import { ApiError } from '../../../app/services/http'
import type { PayoutAccount } from '../../../app/features/commerce/model/settlement'

const api = vi.hoisted(() => ({ requestWithdrawal: vi.fn() }))
vi.mock('../../../app/features/commerce/api/merchant-finance', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../app/features/commerce/api/merchant-finance')>()),
  ...api
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' }, Teleport: true } }

const BANK_ACCOUNT: PayoutAccount = { method: 'BANK_CARD', holderName: '张*', accountMask: '**** 1234', bankName: '招商银行' }

function mountDialog(options: { available?: string; minimum?: string; open?: boolean } = {}) {
  return mount(MerchantWithdrawalDialog, {
    props: {
      open: options.open ?? true,
      account: BANK_ACCOUNT,
      funds: { availableAmount: options.available ?? '275' },
      policy: { minAmount: options.minimum ?? '100' }
    },
    global
  })
}

async function typeAmount(wrapper: VueWrapper, value: string) {
  const field = wrapper.get('[data-testid="merchant-withdrawal-amount"]')
  ;(field.element as HTMLElement & { value: string }).value = value
  await field.trigger('input')
}

/**
 * 文本框当前的值：测试往元素上写过 value 之后，Vue 改的是 DOM 属性而不是 HTML 特性，
 * 只读 attributes('value') 会读到旧值；没写过时退回特性（新建的元素上 Vue 写的是特性）。
 */
function fieldValue(wrapper: VueWrapper, testId: string): string | null {
  const element = wrapper.get(`[data-testid="${testId}"]`).element as HTMLElement & { value?: string }
  return element.value ?? element.getAttribute('value')
}

function problem(wrapper: VueWrapper): string | null {
  const element = wrapper.find('[data-testid="merchant-withdrawal-problem"]')
  return element.exists() ? element.text() : null
}

function submitButton(wrapper: VueWrapper) {
  return wrapper.get('[data-testid="merchant-withdrawal-submit"]')
}

function serverError(code: number, messageKey: string, message: string) {
  return new ApiError(code, message, messageKey, apiProblem(code, messageKey, message))
}

describe('MerchantWithdrawalDialog', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    api.requestWithdrawal.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
  })

  it('says where the money goes, how much is available and the minimum', () => {
    const wrapper = mountDialog()

    const account = wrapper.get('[data-testid="merchant-withdrawal-account"]').text()
    expect(account).toContain('银行卡 · 招商银行 **** 1234')
    expect(account).toContain('户名 张*')
    expect(wrapper.get('[data-testid="merchant-withdrawal-available"]').text()).toContain('¥275.00')
    expect(wrapper.get('[data-testid="merchant-withdrawal-minimum"]').text()).toContain('¥100.00')
    expect(wrapper.text()).toContain('平台开始打款之前，你可以撤回这笔提现')
  })

  it('checks the amount like the model does, only once something has been typed', async () => {
    const wrapper = mountDialog()
    expect(problem(wrapper)).toBeNull()
    expect(submitButton(wrapper).attributes('disabled')).toBeDefined()

    for (const invalid of ['abc', '0', '-5', '1e3', '10.005']) {
      await typeAmount(wrapper, invalid)
      expect(problem(wrapper)).toBe('请输入大于 0、最多两位小数的金额。')
      expect(submitButton(wrapper).attributes('disabled')).toBeDefined()
    }
    await typeAmount(wrapper, '99.99')
    expect(problem(wrapper)).toBe('单笔提现不能少于 ¥100.00。')
    await typeAmount(wrapper, '300')
    expect(problem(wrapper)).toBe('不能超过可提现金额 ¥275.00。')

    await typeAmount(wrapper, '100')
    expect(problem(wrapper)).toBeNull()
    expect(submitButton(wrapper).attributes('disabled')).toBeUndefined()
    // 清空了就回到「没填」：不报错，也不能提交
    await typeAmount(wrapper, '  ')
    expect(problem(wrapper)).toBeNull()
    expect(submitButton(wrapper).attributes('disabled')).toBeDefined()
  })

  it('"withdraw all" fills in everything that is available', async () => {
    const wrapper = mountDialog({ available: '1234.5' })

    await wrapper.get('[data-testid="merchant-withdrawal-all"]').trigger('click')

    expect(fieldValue(wrapper, 'merchant-withdrawal-amount')).toBe('1234.50')
    expect(problem(wrapper)).toBeNull()
  })

  it('sends the trimmed decimal string, then clears the amount and hands back the withdrawal', async () => {
    api.requestWithdrawal.mockResolvedValue({ id: '6', amount: '120.5' })
    const wrapper = mountDialog()

    await typeAmount(wrapper, ' 120.50 ')
    await submitButton(wrapper).trigger('click')
    await flushPromises()

    expect(api.requestWithdrawal).toHaveBeenCalledWith('120.50', expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('提现申请已提交，等平台打款')
    expect(wrapper.emitted('submitted')).toEqual([[{ id: '6', amount: '120.5' }]])
    expect(fieldValue(wrapper, 'merchant-withdrawal-amount')).toBe('')
  })

  it('asks the page to reload when the server says the numbers changed, but not for a format problem', async () => {
    const wrapper = mountDialog()
    await typeAmount(wrapper, '150')

    api.requestWithdrawal.mockRejectedValueOnce(serverError(409, 'commerce.withdrawal.insufficient', '可提现金额不足'))
    await submitButton(wrapper).trigger('click')
    await flushPromises()
    expect(wrapper.emitted('stale')).toHaveLength(1)

    // 下限刚被平台调高：页面按旧下限放行了，同样要重拉
    api.requestWithdrawal.mockRejectedValueOnce(serverError(400, 'commerce.withdrawal.below_minimum', '单笔提现不能少于 200 元'))
    await submitButton(wrapper).trigger('click')
    await flushPromises()
    expect(wrapper.emitted('stale')).toHaveLength(2)

    api.requestWithdrawal.mockRejectedValueOnce(serverError(400, 'commerce.withdrawal.amount_invalid', '提现金额最多两位小数'))
    await submitButton(wrapper).trigger('click')
    await flushPromises()
    expect(wrapper.emitted('stale')).toHaveLength(2)
    expect(wrapper.emitted('submitted')).toBeUndefined()
    // 金额留着好改
    expect(fieldValue(wrapper, 'merchant-withdrawal-amount')).toBe('150')
  })

  it('keeps a half-typed amount when closed by mistake and reopened', async () => {
    const wrapper = mountDialog()
    await typeAmount(wrapper, '150')

    await wrapper.setProps({ open: false })
    expect(wrapper.find('[data-testid="merchant-withdrawal-dialog"]').exists()).toBe(false)
    await wrapper.setProps({ open: true })

    expect(fieldValue(wrapper, 'merchant-withdrawal-amount')).toBe('150')
  })
})
