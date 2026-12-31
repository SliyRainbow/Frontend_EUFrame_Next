import { mount } from '@vue/test-utils'
import { h } from 'vue'
import { resetNuxtImportMocks, useI18n } from '#imports'
import FormField from '../../../app/components/ui/FormField.vue'
import AuthFieldShell from '../../../app/components/auth/AuthFieldShell.vue'

const global = { stubs: { UIcon: true } }

describe('FormField', () => {
  it('associates <label for> with the slotted control id and renders hint/error', () => {
    const wrapper = mount(FormField, {
      props: { label: '头衔文字', hint: '最多 12 个字' },
      slots: {
        default: ({ id }: { id: string }) => h('input', { id, type: 'text', class: 'ui-dialog-field__input' })
      }
    })

    const label = wrapper.get('label')
    const input = wrapper.get('input')
    expect(label.text()).toBe('头衔文字')
    expect(label.attributes('for')).toBeTruthy()
    expect(label.attributes('for')).toBe(input.attributes('id'))
    expect(label.classes()).toContain('ui-dialog-field-label')
    expect(wrapper.get('.ui-dialog-field__hint').text()).toBe('最多 12 个字')
  })

  it('supports sr-only labels, explicit ids, and error precedence over hint', () => {
    const wrapper = mount(FormField, {
      props: {
        label: '申诉理由',
        id: 'appeal-reason-input',
        srOnly: true,
        hint: '提示文字',
        error: '请填写申诉理由'
      },
      slots: {
        default: ({ id }: { id: string }) => h('textarea', { id })
      }
    })

    const label = wrapper.get('label')
    const textarea = wrapper.get('textarea')
    expect(label.classes()).toContain('sr-only')
    expect(label.attributes('for')).toBe('appeal-reason-input')
    expect(textarea.attributes('id')).toBe('appeal-reason-input')
    expect(wrapper.get('.ui-dialog-error').text()).toBe('请填写申诉理由')
    expect(wrapper.find('.ui-dialog-field__hint').exists()).toBe(false)
  })
})

describe('AuthFieldShell', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('associates a screen-reader label, hides decorative icon, and keeps input as a direct child of .auth-field-shell', () => {
    const wrapper = mount(AuthFieldShell, {
      props: { label: '邮箱或用户名', icon: 'i-lucide-mail', reserveTrailingSpace: true },
      slots: {
        default: ({ id }: { id: string }) => h('input', { id, type: 'text', class: 'auth-field-input' })
      },
      global
    })

    const label = wrapper.get('label')
    const input = wrapper.get('input')
    const icon = wrapper.get('u-icon-stub')
    expect(label.text()).toBe('邮箱或用户名')
    expect(label.attributes('for')).toBe(input.attributes('id'))
    expect(icon.attributes('aria-hidden')).toBe('true')
    expect(input.element.parentElement?.classList.contains('auth-field-shell')).toBe(true)
  })

  it('toggles password visibility with localized aria-label and aria-pressed state', async () => {
    const i18n = useI18n()
    await i18n.setLocale('en-US')

    const wrapper = mount(AuthFieldShell, {
      props: { label: 'Password', icon: 'i-lucide-lock-keyhole', passwordToggle: true },
      slots: {
        default: ({ id, inputType }: { id: string, inputType: string }) =>
          h('input', { id, type: inputType, class: 'auth-field-input' })
      },
      global
    })

    const input = wrapper.get('input')
    const toggle = wrapper.get('button[type="button"]')
    expect(input.attributes('type')).toBe('password')
    expect(toggle.attributes('aria-label')).toBe('Show password')
    expect(toggle.attributes('aria-pressed')).toBe('false')
    expect(toggle.get('u-icon-stub').attributes('aria-hidden')).toBe('true')

    await toggle.trigger('click')
    expect(input.attributes('type')).toBe('text')
    expect(toggle.attributes('aria-label')).toBe('Hide password')
    expect(toggle.attributes('aria-pressed')).toBe('true')
  })

  it('supports the dialog variant while keeping the input a direct child of .ui-dialog-field', () => {
    const wrapper = mount(AuthFieldShell, {
      props: { variant: 'dialog', label: '当前密码', icon: 'i-lucide-lock-keyhole' },
      slots: {
        default: ({ id }: { id: string }) => h('input', { id, type: 'password', class: 'ui-dialog-field__input' })
      },
      global
    })

    const input = wrapper.get('input')
    expect(input.element.parentElement?.classList.contains('ui-dialog-field')).toBe(true)
    expect(input.element.parentElement?.classList.contains('ui-dialog-field--with-icon')).toBe(true)
    expect(input.element.parentElement?.classList.contains('ui-dialog-field--with-trailing')).toBe(false)
  })

  it('adds ui-dialog-field--with-trailing and toggles visibility for dialog variant with passwordToggle', async () => {
    const i18n = useI18n()
    await i18n.setLocale('en-US')

    const wrapper = mount(AuthFieldShell, {
      props: { variant: 'dialog', label: 'Current password', icon: 'i-lucide-lock-keyhole', passwordToggle: true },
      slots: {
        default: ({ id, inputType }: { id: string, inputType: string }) =>
          h('input', { id, type: inputType, class: 'ui-dialog-field__input' })
      },
      global
    })

    const input = wrapper.get('input')
    const toggle = wrapper.get('button[type="button"]')
    expect(input.element.parentElement?.classList.contains('ui-dialog-field')).toBe(true)
    expect(input.element.parentElement?.classList.contains('ui-dialog-field--with-icon')).toBe(true)
    expect(input.element.parentElement?.classList.contains('ui-dialog-field--with-trailing')).toBe(true)
    expect(input.attributes('type')).toBe('password')
    expect(toggle.attributes('aria-label')).toBe('Show password')
    expect(toggle.attributes('aria-pressed')).toBe('false')

    await toggle.trigger('click')
    expect(input.attributes('type')).toBe('text')
    expect(toggle.attributes('aria-label')).toBe('Hide password')
    expect(toggle.attributes('aria-pressed')).toBe('true')
  })
})
