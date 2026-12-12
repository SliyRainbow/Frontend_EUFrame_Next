import { changeAccountPassword } from '../../features/user/api/profile'
import { computed, reactive, ref } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useCurrentUserProfile } from '../user/useCurrentUserProfile'
import { useSiteSettings } from '../system/useSiteSettings'
import { useFeedback } from '../ui/useFeedback'
import { useSeo } from '../ui/useSeo'
import { resolveErrorMessage } from '../../utils/errorMessage'
import { validatePassword } from '../../features/user/model/accountValidation'

interface PasswordForm {
  oldPassword: string
  newPassword: string
  confirmPassword: string
}

export type SecurityCheckKey = 'password' | 'email' | 'phone' | 'qq'

interface SecurityScore {
  score: number
  level: 'low' | 'medium' | 'high'
  missing: SecurityCheckKey[]
}

export interface SecurityCheckItem {
  key: SecurityCheckKey
  labelKey: string
  done: boolean
}

export function useAccountSecurityPage() {
  const { t } = useI18n()
  const { profile } = useCurrentUserProfile()
  const apiBase = useRuntimeConfig().public.apiBase as string
  const siteSettings = useSiteSettings()
  const feedback = useFeedback()

  useSeo({
    title: () => t('seo.account.security'),
    robots: 'noindex,follow'
  })

  const showPwdForm = ref(false)
  const form = reactive<PasswordForm>({ oldPassword: '', newPassword: '', confirmPassword: '' })
  const submitting = ref(false)
  const errorMsg = ref<string | null>(null)
  const successMsg = ref<string | null>(null)

  const passwordMinLength = computed(() => siteSettings.settings.value.registration.passwordMinLength)
  // 与注册、找回密码同一套强度规则（后端 PasswordPolicy）：min–64 位，同时有字母和数字
  const newPasswordError = computed(() =>
    form.newPassword
      ? validatePassword(form.newPassword, t, { passwordMinLength: passwordMinLength.value })
      : null
  )

  const passwordError = computed(() => {
    if (newPasswordError.value) return newPasswordError.value
    if (form.confirmPassword && form.confirmPassword !== form.newPassword) return t('account.security.errors.mismatch')
    return ''
  })

  const canSubmit = computed(() =>
    !submitting.value
    && form.oldPassword.length > 0
    && form.newPassword.length > 0
    && !newPasswordError.value
    && form.confirmPassword === form.newPassword
  )

  const security = computed<SecurityScore>(() => {
    const currentProfile = profile.value
    let score = 30
    const missing: SecurityScore['missing'] = []
    if (currentProfile?.email) score += 25
    else missing.push('email')
    if (currentProfile?.phone) score += 25
    else missing.push('phone')
    if (currentProfile?.qqBound) score += 20
    else missing.push('qq')

    let level: SecurityScore['level'] = 'high'
    if (score >= 80) level = 'low'
    else if (score >= 60) level = 'medium'
    return { score, level, missing }
  })

  const securityChecks = computed<SecurityCheckItem[]>(() => {
    const currentProfile = profile.value
    return [
      { key: 'password', labelKey: 'account.security.settings.password.label', done: true },
      { key: 'email', labelKey: 'account.security.settings.email.label', done: Boolean(currentProfile?.email) },
      { key: 'phone', labelKey: 'account.security.settings.phone.label', done: Boolean(currentProfile?.phone) },
      { key: 'qq', labelKey: 'account.security.social.qq.label', done: Boolean(currentProfile?.qqBound) }
    ]
  })

  const riskTagClass = computed(() => ({
    low: 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]',
    medium: 'bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)]',
    high: 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
  }[security.value.level]))

  const riskRingColor = computed(() => (
    security.value.level === 'high'
      ? 'var(--md-sys-color-error)'
      : 'var(--md-sys-color-primary)'
  ))

  const riskIcon = computed(() => ({
    low: 'i-lucide-shield-check',
    medium: 'i-lucide-shield',
    high: 'i-lucide-shield-alert'
  }[security.value.level]))

  const riskLabel = computed(() => {
    const level = security.value.level
    return t(`account.security.hero.risk${level.charAt(0).toUpperCase()}${level.slice(1)}`)
  })

  const firstMissingKind = computed<SecurityCheckKey | null>(() => security.value.missing[0] ?? null)

  const firstMissingActionKey = computed(() => {
    const missing = firstMissingKind.value
    if (!missing) return null
    return ({
      phone: 'account.security.hero.bindPhone',
      email: 'account.security.hero.bindEmail',
      qq: 'account.security.hero.bindQq',
      password: 'account.security.hero.setPassword'
    } as const)[missing]
  })

  function maskedEmail(email: string | undefined | null) {
    if (!email) return ''
    const [name, domain] = email.split('@')
    if (!domain || !name) return email
    const head = name.slice(0, Math.min(3, name.length))
    return `${head}${'*'.repeat(Math.max(1, name.length - head.length))}@${domain}`
  }

  function maskedPhone(phone: string | undefined | null) {
    if (!phone) return ''
    if (phone.length < 7) return phone
    return `${phone.slice(0, 3)}****${phone.slice(-4)}`
  }

  function resetPasswordForm() {
    form.oldPassword = ''
    form.newPassword = ''
    form.confirmPassword = ''
  }

  function openPwdForm() {
    errorMsg.value = null
    successMsg.value = null
    resetPasswordForm()
    showPwdForm.value = true
  }

  function cancelPwdForm() {
    showPwdForm.value = false
  }

  async function onSubmit() {
    if (!canSubmit.value) return
    submitting.value = true
    errorMsg.value = null
    successMsg.value = null
    try {
      await changeAccountPassword(form.oldPassword, form.newPassword, { apiBase })
      successMsg.value = t('account.security.passwordSuccess')
      feedback.success(t('feedback.actions.passwordChanged'))
      resetPasswordForm()
      showPwdForm.value = false
    } catch (error) {
      if (error && typeof error === 'object' && 'silent' in error) {
        ;(error as { silent: boolean }).silent = true
      }
      errorMsg.value = resolveErrorMessage(error, t, 'account.security.errors.changeFailed')
    } finally {
      submitting.value = false
    }
  }

  return {
    t,
    profile,
    showPwdForm,
    form,
    submitting,
    errorMsg,
    successMsg,
    passwordError,
    canSubmit,
    security,
    securityChecks,
    riskTagClass,
    riskRingColor,
    riskIcon,
    riskLabel,
    firstMissingKind,
    firstMissingActionKey,
    maskedEmail,
    maskedPhone,
    openPwdForm,
    cancelPwdForm,
    onSubmit
  }
}
