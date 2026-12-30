/**
 * FormErrorAlert 原语测试：验证持久化 live region 挂载、空态隐藏、三种视觉变体以及重复播报节点刷新。
 */
import { mount } from '@vue/test-utils'
import FormErrorAlert from '../../../app/components/ui/FormErrorAlert.vue'

describe('FormErrorAlert', () => {
  it('stays mounted with role="alert" and aria-atomic="true" even when message is empty', () => {
    const wrapper = mount(FormErrorAlert, {
      props: { id: 'login-err', message: '', testId: 'login-err-alert' }
    })

    const alert = wrapper.get('[data-testid="login-err-alert"]')
    expect(alert.attributes('id')).toBe('login-err')
    expect(alert.attributes('role')).toBe('alert')
    expect(alert.attributes('aria-atomic')).toBe('true')
    expect(alert.classes()).toContain('sr-only')
    expect(alert.text()).toBe('')
  })

  it.each([
    ['inline', 'text-red-500'],
    ['dialog', 'ui-dialog-error'],
    ['banner', 'rounded-xl']
  ] as const)('renders the %s variant styles when a message is present', (variant, expectedClass) => {
    const wrapper = mount(FormErrorAlert, {
      props: { id: `err-${variant}`, message: '输入有误', variant }
    })

    const alert = wrapper.get('[role="alert"]')
    expect(alert.classes()).not.toContain('sr-only')
    expect(alert.classes()).toContain(expectedClass)
    expect(alert.text()).toBe('输入有误')
  })

  it('replaces the inner text node when announcementKey increments for repeated identical errors', async () => {
    const wrapper = mount(FormErrorAlert, {
      props: { id: 'repeat-err', message: '请检查表单', announcementKey: 1 }
    })

    const firstSpan = wrapper.get('[role="alert"] span').element
    await wrapper.setProps({ announcementKey: 2 })
    const secondSpan = wrapper.get('[role="alert"] span').element

    expect(secondSpan).not.toBe(firstSpan)
    expect(wrapper.get('[role="alert"]').text()).toBe('请检查表单')
  })
})
