import { apiProblem } from '../../fixtures/api-problem'
/**
 * 收款账户表单（对话框）。
 *
 * 钉住：新账户默认支付宝、户名与账号必填（去掉首尾空白）；银行卡必须有开户行，支付宝不送开户行
 * （从银行卡切回来也不送）；长度上限用模型常量；修改时不预填打码后的户名与账号，只预填方式与开户行，
 * 并说明要重新填完整；保存后不再显示完整账号、修改不影响已申请的提现；后端拒绝时表单内容留着好改；
 * 每次打开都从当前账户重新开始。
 */
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import MerchantPayoutAccountForm from '../../../app/components/merchant/MerchantPayoutAccountForm.vue'
import { ApiError } from '../../../app/services/http'
import {
  PAYOUT_ACCOUNT_NO_MAX_LENGTH,
  PAYOUT_BANK_NAME_MAX_LENGTH,
  PAYOUT_HOLDER_NAME_MAX_LENGTH,
  PAYOUT_PASSWORD_MAX_LENGTH,
  type PayoutAccount
} from '../../../app/features/commerce/model/settlement'

const api = vi.hoisted(() => ({ savePayoutAccount: vi.fn() }))
vi.mock('../../../app/features/commerce/api/merchantFinance', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../app/features/commerce/api/merchantFinance')>()),
  ...api
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' }, Teleport: true } }

const BANK_ACCOUNT: PayoutAccount = { method: 'BANK_CARD', holderName: '张*', accountMask: '**** 1234', bankName: '招商银行杭州分行' }

function mountForm(account: PayoutAccount | null = null, open = true) {
  return mount(MerchantPayoutAccountForm, { props: { open, account }, global })
}

async function fill(wrapper: VueWrapper, field: 'holder' | 'no' | 'bank' | 'password', value: string) {
  const input = wrapper.get(`[data-testid="merchant-payout-account-${field}"]`)
  ;(input.element as HTMLElement & { value: string }).value = value
  await input.trigger('input')
}

async function choose(wrapper: VueWrapper, method: 'alipay' | 'bank_card') {
  await wrapper.get(`[data-testid="merchant-payout-account-method-${method}"] md-radio`).trigger('change')
}

/**
 * 文本框当前的值：测试往元素上写过 value 之后，Vue 改的是 DOM 属性而不是 HTML 特性，
 * 只读 attributes('value') 会读到旧值；没写过时退回特性（新建的元素上 Vue 写的是特性）。
 */
function fieldValue(wrapper: VueWrapper, testId: string): string | null {
  const element = wrapper.get(`[data-testid="${testId}"]`).element as HTMLElement & { value?: string }
  return element.value ?? element.getAttribute('value')
}

function saveButton(wrapper: VueWrapper) {
  return wrapper.get('[data-testid="merchant-payout-account-save"]')
}

describe('MerchantPayoutAccountForm', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    api.savePayoutAccount.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
  })

  it('starts a new account on Alipay and needs a name, an account, and the current password', async () => {
    api.savePayoutAccount.mockResolvedValue({ method: 'ALIPAY', holderName: '张*', accountMask: '**** 1234', bankName: null })
    const wrapper = mountForm()

    expect(wrapper.get('[data-testid="merchant-payout-account-dialog"]').attributes('aria-label')).toBe('设置收款账户')
    expect(wrapper.get('[data-testid="merchant-payout-account-method-alipay"] md-radio').attributes('checked')).toBeDefined()
    expect(wrapper.get('[data-testid="merchant-payout-account-holder"]').attributes('aria-label')).toBe('支付宝实名')
    expect(wrapper.get('[data-testid="merchant-payout-account-password"]').attributes('aria-label')).toBe('当前登录密码')
    expect(wrapper.find('[data-testid="merchant-payout-account-bank"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="merchant-payout-account-reenter"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="merchant-payout-account-notice"]').text())
      .toBe('保存后不再显示完整账号；修改不影响已经申请的提现，它们仍打到申请时的账户。')
    expect(saveButton(wrapper).attributes('disabled')).toBeDefined()

    await fill(wrapper, 'holder', '   ')
    await fill(wrapper, 'no', '13800001234')
    await fill(wrapper, 'password', 'FixturePassword1234')
    // 只有空白不算填了户名
    expect(saveButton(wrapper).attributes('disabled')).toBeDefined()
    await fill(wrapper, 'holder', ' 张三 ')
    await fill(wrapper, 'password', '   ')
    // 未填登录密码同样不可提交
    expect(saveButton(wrapper).attributes('disabled')).toBeDefined()
    await fill(wrapper, 'password', 'FixturePassword1234')
    expect(saveButton(wrapper).attributes('disabled')).toBeUndefined()

    await saveButton(wrapper).trigger('click')
    await flushPromises()

    expect(api.savePayoutAccount).toHaveBeenCalledWith(
      { method: 'ALIPAY', holderName: '张三', accountNo: '13800001234', bankName: null, currentPassword: 'FixturePassword1234' },
      expect.anything()
    )
    expect(feedback.success).toHaveBeenCalledWith('收款账户已保存')
    expect(wrapper.emitted('saved')).toEqual([[{ method: 'ALIPAY', holderName: '张*', accountMask: '**** 1234', bankName: null }]])
    // 完整账号与密码不留在表单里
    expect(fieldValue(wrapper, 'merchant-payout-account-no')).toBe('')
    expect(fieldValue(wrapper, 'merchant-payout-account-password')).toBe('')
  })

  it('needs the bank for a bank card and sends it', async () => {
    api.savePayoutAccount.mockResolvedValue(BANK_ACCOUNT)
    const wrapper = mountForm()

    await choose(wrapper, 'bank_card')
    expect(wrapper.get('[data-testid="merchant-payout-account-method-hint"]').text()).toContain('开户行')
    expect(wrapper.get('[data-testid="merchant-payout-account-no"]').attributes('aria-label')).toBe('银行卡号')
    await fill(wrapper, 'holder', '张三')
    await fill(wrapper, 'no', '6225 8888 1234')
    await fill(wrapper, 'password', 'FixturePassword1234')
    expect(wrapper.get('[data-testid="merchant-payout-account-bank-required"]').text()).toBe('银行卡需要填写开户行。')
    expect(saveButton(wrapper).attributes('disabled')).toBeDefined()

    await fill(wrapper, 'bank', '  ')
    expect(saveButton(wrapper).attributes('disabled')).toBeDefined()
    await fill(wrapper, 'bank', ' 招商银行杭州分行 ')
    expect(saveButton(wrapper).attributes('disabled')).toBeUndefined()
    await saveButton(wrapper).trigger('click')
    await flushPromises()

    expect(api.savePayoutAccount).toHaveBeenCalledWith(
      {
        method: 'BANK_CARD',
        holderName: '张三',
        accountNo: '6225 8888 1234',
        bankName: '招商银行杭州分行',
        currentPassword: 'FixturePassword1234'
      },
      expect.anything()
    )
  })

  it('leaves the bank out after switching back to Alipay', async () => {
    api.savePayoutAccount.mockResolvedValue({ method: 'ALIPAY', holderName: '张*', accountMask: '**** 1234', bankName: null })
    const wrapper = mountForm()

    await choose(wrapper, 'bank_card')
    await fill(wrapper, 'bank', '招商银行')
    await choose(wrapper, 'alipay')
    await fill(wrapper, 'holder', '张三')
    await fill(wrapper, 'no', 'zhang@example.com')
    await fill(wrapper, 'password', 'FixturePassword1234')
    await saveButton(wrapper).trigger('click')
    await flushPromises()

    expect(api.savePayoutAccount).toHaveBeenCalledWith(
      { method: 'ALIPAY', holderName: '张三', accountNo: 'zhang@example.com', bankName: null, currentPassword: 'FixturePassword1234' },
      expect.anything()
    )
  })

  it('caps every field at the model limits', async () => {
    const wrapper = mountForm()
    await choose(wrapper, 'bank_card')

    expect(wrapper.get('[data-testid="merchant-payout-account-holder"]').attributes('maxlength')).toBe(String(PAYOUT_HOLDER_NAME_MAX_LENGTH))
    expect(wrapper.get('[data-testid="merchant-payout-account-no"]').attributes('maxlength')).toBe(String(PAYOUT_ACCOUNT_NO_MAX_LENGTH))
    expect(wrapper.get('[data-testid="merchant-payout-account-bank"]').attributes('maxlength')).toBe(String(PAYOUT_BANK_NAME_MAX_LENGTH))
    expect(wrapper.get('[data-testid="merchant-payout-account-password"]').attributes('maxlength')).toBe(String(PAYOUT_PASSWORD_MAX_LENGTH))

    // 粘贴绕过 maxlength 时也不放行
    await fill(wrapper, 'holder', '张'.repeat(PAYOUT_HOLDER_NAME_MAX_LENGTH + 1))
    await fill(wrapper, 'no', '6225888812345678')
    await fill(wrapper, 'bank', '招商银行')
    await fill(wrapper, 'password', 'FixturePassword1234')
    expect(saveButton(wrapper).attributes('disabled')).toBeDefined()

    await fill(wrapper, 'holder', '张三')
    await fill(wrapper, 'password', 'p'.repeat(PAYOUT_PASSWORD_MAX_LENGTH + 1))
    expect(saveButton(wrapper).attributes('disabled')).toBeDefined()
  })

  it('does not prefill the masked name and account when changing, only the method and the bank', () => {
    const wrapper = mountForm(BANK_ACCOUNT)

    expect(wrapper.get('[data-testid="merchant-payout-account-dialog"]').attributes('aria-label')).toBe('修改收款账户')
    expect(wrapper.get('[data-testid="merchant-payout-account-method-bank_card"] md-radio').attributes('checked')).toBeDefined()
    expect(fieldValue(wrapper, 'merchant-payout-account-bank')).toBe('招商银行杭州分行')
    // 拿「张*」去保存会把它存成户名
    expect(fieldValue(wrapper, 'merchant-payout-account-holder')).toBe('')
    expect(fieldValue(wrapper, 'merchant-payout-account-no')).toBe('')
    expect(wrapper.get('[data-testid="merchant-payout-account-reenter"]').text()).toContain('重新填写完整的户名和账号')
  })

  it('keeps the account fields and clears the password when the server refuses it', async () => {
    api.savePayoutAccount.mockRejectedValue(new ApiError(400, '收款账号格式不正确', 'commerce.payout.account_invalid', apiProblem(400, 'commerce.payout.account_invalid', '收款账号格式不正确')))
    const wrapper = mountForm()

    await fill(wrapper, 'holder', '张三')
    await fill(wrapper, 'no', '123')
    await fill(wrapper, 'password', 'FixturePassword1234')
    await saveButton(wrapper).trigger('click')
    await flushPromises()

    expect(wrapper.emitted('saved')).toBeUndefined()
    expect(feedback.success).not.toHaveBeenCalled()
    expect(fieldValue(wrapper, 'merchant-payout-account-no')).toBe('123')
    expect(fieldValue(wrapper, 'merchant-payout-account-password')).toBe('')
    expect(saveButton(wrapper).attributes('disabled')).toBeDefined()
  })

  it('starts over from the current account every time it opens', async () => {
    const wrapper = mountForm(BANK_ACCOUNT)
    await choose(wrapper, 'alipay')
    await fill(wrapper, 'holder', '张三')
    await fill(wrapper, 'no', '13800001234')
    await fill(wrapper, 'password', 'FixturePassword1234')

    await wrapper.setProps({ open: false })
    expect(wrapper.find('[data-testid="merchant-payout-account-dialog"]').exists()).toBe(false)
    await wrapper.setProps({ open: true })

    expect(wrapper.get('[data-testid="merchant-payout-account-method-bank_card"] md-radio').attributes('checked')).toBeDefined()
    expect(fieldValue(wrapper, 'merchant-payout-account-holder')).toBe('')
    expect(fieldValue(wrapper, 'merchant-payout-account-no')).toBe('')
    expect(fieldValue(wrapper, 'merchant-payout-account-password')).toBe('')
  })
})
