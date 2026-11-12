/**
 * 测试邮件面板：缺省发给发件邮箱自己；有没保存的修改时不让测；成功与失败都就地说清，失败附上服务器原话。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import MailTestPanel from '../../../app/components/admin/system/MailTestPanel.vue'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'

const api = vi.hoisted(() => ({ sendAdminTestMail: vi.fn() }))
vi.mock('../../../app/features/system/api/system-admin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../app/features/system/api/system-admin')>()),
  ...api
}))

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' } } }

describe('MailTestPanel', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    api.sendAdminTestMail.mockReset()
  })

  it('sends to the sender address by default and reports delivery', async () => {
    api.sendAdminTestMail.mockResolvedValue({ delivered: true, failure: null, detail: '' })
    const wrapper = mount(MailTestPanel, { props: { defaultRecipient: 'support@example.test' }, global })

    expect(wrapper.get('[data-testid="mail-test-recipient"]').attributes('value')).toBe('support@example.test')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(api.sendAdminTestMail).toHaveBeenCalledWith('support@example.test', expect.objectContaining({ signal: expect.any(AbortSignal) }))
    const result = wrapper.get('[data-testid="mail-test-result"]')
    expect(result.attributes('data-delivered')).toBe('true')
    expect(result.text()).toContain('support@example.test')
  })

  it('explains an authentication failure with the server reply', async () => {
    api.sendAdminTestMail.mockResolvedValue({ delivered: false, failure: 'AUTHENTICATION', detail: '535 Error: authentication failed' })
    const wrapper = mount(MailTestPanel, { props: { defaultRecipient: 'support@example.test' }, global })

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    const result = wrapper.get('[data-testid="mail-test-result"]')
    expect(result.attributes('data-delivered')).toBe('false')
    expect(result.text()).toContain('SMTP 认证失败')
    expect(result.text()).toContain('535 Error: authentication failed')
  })

  it('refuses to test while the form has unsaved changes', async () => {
    const wrapper = mount(MailTestPanel, { props: { defaultRecipient: 'support@example.test', dirty: true }, global })

    expect(wrapper.find('[data-testid="mail-test-dirty"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="mail-test-send"]').attributes('disabled')).toBeDefined()
    await wrapper.get('form').trigger('submit')
    expect(api.sendAdminTestMail).not.toHaveBeenCalled()
  })

  it('follows the sender address until the admin types another recipient', async () => {
    const wrapper = mount(MailTestPanel, { props: { defaultRecipient: '' }, global })
    await wrapper.setProps({ defaultRecipient: 'support@example.test' })
    expect(wrapper.get('[data-testid="mail-test-recipient"]').attributes('value')).toBe('support@example.test')

    const field = wrapper.get('[data-testid="mail-test-recipient"]')
    ;(field.element as HTMLInputElement).value = 'me@example.test'
    await field.trigger('input')
    await wrapper.setProps({ defaultRecipient: 'other@example.test' })
    // 未升级的自定义元素一旦有了 value 属性，Vue 改为写属性而不是特性，这里读属性
    expect((wrapper.get('[data-testid="mail-test-recipient"]').element as HTMLInputElement).value).toBe('me@example.test')
    await wrapper.get('form').trigger('submit')
    expect(api.sendAdminTestMail).toHaveBeenCalledWith('me@example.test', expect.objectContaining({ signal: expect.any(AbortSignal) }))
  })

  it('clears the recipient and discards the previous account mail result', async () => {
    let resolve!: (value: { delivered: boolean }) => void
    api.sendAdminTestMail.mockReturnValue(new Promise(res => { resolve = res }))
    const wrapper = mount(MailTestPanel, { props: { defaultRecipient: 'private@example.test' }, global })
    await wrapper.get('form').trigger('submit')
    useAuthSession().invalidateSession()
    resolve({ delivered: true })
    await flushPromises()
    expect(api.sendAdminTestMail.mock.calls[0]![1].signal.aborted).toBe(true)
    expect(wrapper.find('[data-testid="mail-test-result"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="mail-test-recipient"]').attributes('value')).toBe('')
    wrapper.unmount()
  })
})
