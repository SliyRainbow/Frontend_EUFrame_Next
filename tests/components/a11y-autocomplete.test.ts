/**
 * WCAG 2.2 SC 1.3.5 / Technique H98 回归守卫：
 * 验证登录、注册、找回密码、验证码、换邮箱、改密、收货地址与个人资料表单的标准 HTML autocomplete 令牌。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import AuthLoginForm from '../../app/components/auth/AuthLoginForm.vue'
import AuthRegisterForm from '../../app/components/auth/AuthRegisterForm.vue'
import AuthResetPasswordForm from '../../app/components/auth/AuthResetPasswordForm.vue'
import VerificationCodeField from '../../app/components/auth/VerificationCodeField.vue'
import AccountEmailDialog from '../../app/components/account/AccountEmailDialog.vue'
import ShippingAddressForm from '../../app/components/commerce/ShippingAddressForm.vue'
import ProfilePage from '../../app/pages/account/profile.vue'
import SecurityPage from '../../app/pages/account/security.vue'
import { normalizePublicSettings, useSiteSettings } from '../../app/composables/system/useSiteSettings'
import type { UserProfileVO } from '../../app/features/user/api/profile'
import type { ShippingAddressInput } from '../../app/features/commerce/model/shippingAddress'

const authApi = vi.hoisted(() => ({
  requestPasswordResetCode: vi.fn(),
  resetPasswordWithCode: vi.fn(),
  requestRegistrationCode: vi.fn()
}))
vi.mock('../../app/services/auth/authService', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../app/services/auth/authService')>()),
  ...authApi
}))

const sessionsApi = vi.hoisted(() => ({
  listActiveSessions: vi.fn(async () => []),
  revokeActiveSession: vi.fn(),
  revokeOtherActiveSessions: vi.fn()
}))
vi.mock('../../app/features/user/api/authSessions', () => sessionsApi)

const profileRef = ref<UserProfileVO | null>({
  id: '101',
  username: 'member_a11y',
  nickname: 'A11y User',
  email: 'a11y@example.test',
  phone: '',
  qqBound: false,
  wxBound: false,
  avatar: null,
  banner: null,
  bio: '',
  birthday: '',
  qqId: '',
  gender: 'SECRET',
  race: '',
  location: '',
  ipLocation: null,
  role: 'USER',
  createdAt: '2026-12-01T00:00:00Z',
  level: 1,
  experience: 0
})

vi.mock('../../app/composables/user/useCurrentUserProfile', () => ({
  useCurrentUserProfile: () => ({
    profile: profileRef,
    pending: ref(false),
    update: vi.fn(async () => profileRef.value),
    refresh: vi.fn(async () => profileRef.value)
  })
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true,
    UMdSelect: {
      props: ['modelValue', 'options'],
      emits: ['update:modelValue'],
      template: '<div data-testid="account-profile-gender" />'
    }
  }
}

describe('WCAG 2.2 SC 1.3.5 autocomplete tokens regression guard', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useSiteSettings().settings.value = normalizePublicSettings({
      registration: {
        mailAvailable: true,
        requireEmailVerification: true,
        enableProfileRace: true
      }
    })
  })

  afterEach(() => {
    useSiteSettings().settings.value = normalizePublicSettings({})
  })

  it('sets username and current-password on AuthLoginForm', () => {
    const wrapper = mount(AuthLoginForm, { global })
    expect(wrapper.get('[data-testid="auth-login-account"]').attributes('autocomplete')).toBe('username')
    expect(wrapper.get('[data-testid="auth-login-password"]').attributes('autocomplete')).toBe('current-password')
  })

  it('sets username, nickname, email, one-time-code, and new-password on AuthRegisterForm', () => {
    const wrapper = mount(AuthRegisterForm, { global })
    expect(wrapper.get('[data-testid="auth-register-username"]').attributes('autocomplete')).toBe('username')
    expect(wrapper.get('[data-testid="auth-register-nickname"]').attributes('autocomplete')).toBe('nickname')
    expect(wrapper.get('[data-testid="auth-register-email"]').attributes('autocomplete')).toBe('email')
    expect(wrapper.get('[data-testid="auth-register-code-input"]').attributes('autocomplete')).toBe('one-time-code')
    expect(wrapper.get('[data-testid="auth-register-password"]').attributes('autocomplete')).toBe('new-password')
    expect(wrapper.get('[data-testid="auth-register-confirm"]').attributes('autocomplete')).toBe('new-password')
  })

  it('sets all seven standard address autocomplete tokens on ShippingAddressForm', () => {
    const emptyAddress: ShippingAddressInput = {
      receiverName: '',
      receiverPhone: '',
      province: '',
      city: '',
      district: '',
      detail: '',
      postalCode: '',
      makeDefault: false
    }
    const wrapper = mount(ShippingAddressForm, {
      props: { modelValue: emptyAddress },
      global
    })
    expect(wrapper.get('[data-testid="account-address-receiver-name"]').attributes('autocomplete')).toBe('name')
    expect(wrapper.get('[data-testid="account-address-receiver-phone"]').attributes('autocomplete')).toBe('tel')
    expect(wrapper.get('[data-testid="account-address-province"]').attributes('autocomplete')).toBe('address-level1')
    expect(wrapper.get('[data-testid="account-address-city"]').attributes('autocomplete')).toBe('address-level2')
    expect(wrapper.get('[data-testid="account-address-district"]').attributes('autocomplete')).toBe('address-level3')
    expect(wrapper.get('[data-testid="account-address-detail"]').attributes('autocomplete')).toBe('street-address')
    expect(wrapper.get('[data-testid="account-address-postal-code"]').attributes('autocomplete')).toBe('postal-code')
  })

  it('sets username, nickname, and bday on account profile page without adding non-standard tokens', async () => {
    const wrapper = mount(ProfilePage, { global })
    await flushPromises()

    expect(wrapper.get('#acc-username').attributes('autocomplete')).toBe('username')
    expect(wrapper.get('#acc-nickname').attributes('autocomplete')).toBe('nickname')
    expect(wrapper.get('#acc-birthday').attributes('autocomplete')).toBe('bday')

    // Platform-specific fields must not carry non-standard autocomplete tokens
    expect(wrapper.get('#acc-bio').attributes('autocomplete')).toBeUndefined()
    expect(wrapper.get('#acc-qq').attributes('autocomplete')).toBeUndefined()
    expect(wrapper.get('#acc-race').attributes('autocomplete')).toBeUndefined()
    expect(wrapper.get('#acc-location').attributes('autocomplete')).toBeUndefined()
    wrapper.unmount()
  })

  it('preserves standard autocomplete tokens on existing compliant auth and account forms', async () => {
    const codeField = mount(VerificationCodeField, {
      props: { modelValue: '', remaining: 0, sending: false },
      global
    })
    expect(codeField.get('[data-testid="verification-code-input"]').attributes('autocomplete')).toBe('one-time-code')

    authApi.requestPasswordResetCode.mockResolvedValueOnce(undefined)
    const resetForm = mount(AuthResetPasswordForm, { global })
    expect(resetForm.get('[data-testid="auth-reset-email"]').attributes('autocomplete')).toBe('email')
    await resetForm.get('[data-testid="auth-reset-email"]').setValue('a11y@example.test')
    await resetForm.get('[data-testid="auth-reset-form"]').trigger('submit')
    await flushPromises()
    expect(resetForm.get('[data-testid="auth-reset-code-input"]').attributes('autocomplete')).toBe('one-time-code')
    expect(resetForm.get('[data-testid="auth-reset-password"]').attributes('autocomplete')).toBe('new-password')
    expect(resetForm.get('[data-testid="auth-reset-confirm"]').attributes('autocomplete')).toBe('new-password')

    const emailDialog = mount(AccountEmailDialog, {
      props: { open: true, currentEmail: 'old@example.test' },
      global
    })
    expect(emailDialog.get('[data-testid="account-email-new"]').attributes('autocomplete')).toBe('email')
    expect(emailDialog.get('[data-testid="account-email-code-input"]').attributes('autocomplete')).toBe('one-time-code')
    expect(emailDialog.get('[data-testid="account-email-password"]').attributes('autocomplete')).toBe('current-password')

    const securityPage = mount(SecurityPage, { global })
    await flushPromises()
    await securityPage.findAll('button').find(btn => btn.text().includes('修改密码'))!.trigger('click')
    await flushPromises()
    expect(securityPage.get('#sec-old').attributes('autocomplete')).toBe('current-password')
    expect(securityPage.get('#sec-new').attributes('autocomplete')).toBe('new-password')
    expect(securityPage.get('#sec-confirm').attributes('autocomplete')).toBe('new-password')
    securityPage.unmount()
  })
})
