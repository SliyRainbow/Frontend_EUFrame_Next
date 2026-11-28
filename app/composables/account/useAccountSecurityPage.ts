import { changeAccountPassword } from '../../features/user/api/profile'
import { computed, reactive, ref } from 'vue'
import { useColorMode, useI18n, useRuntimeConfig } from '#imports'
import { useCurrentUserProfile } from '../user/useCurrentUserProfile'
import { useSiteSettings } from '../system/useSiteSettings'
import { useFeedback } from '../ui/useFeedback'
import { useSeo } from '../ui/useSeo'
import { resolveErrorMessage } from '../../utils/error-message'
import { validatePassword } from '../../features/user/model/account-validation'

interface PasswordForm {
  oldPassword: string
  newPassword: string
  confirmPassword: string
}

interface SecurityScore {
  score: number
  level: 'low' | 'medium' | 'high'
  missing: Array<'phone' | 'email' | 'qq' | 'password'>
}

interface ShieldPalette {
  leftTop: string
  leftBottom: string
  rightTop: string
  rightBottom: string
  divider: string
}

export function useAccountSecurityPage() {
  const { t } = useI18n()
  const colorMode = useColorMode()
  const isDark = computed(() => colorMode.value === 'dark')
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

  const heroBgClass = computed(() => ({
    low: 'from-amber-50/70 via-rose-50/50 to-rose-100/40 dark:from-[var(--md-sys-color-surface-container-low)] dark:via-[var(--md-sys-color-surface-container)] dark:to-[var(--md-sys-color-surface-container-high)]',
    medium: 'from-orange-50/70 via-rose-50/50 to-rose-100/40 dark:from-[var(--md-sys-color-surface-container-low)] dark:via-[var(--md-sys-color-surface-container)] dark:to-[var(--md-sys-color-surface-container-high)]',
    high: 'from-red-50/70 via-rose-50/50 to-rose-100/40 dark:from-[var(--md-sys-color-surface-container-low)] dark:via-[var(--md-sys-color-surface-container)] dark:to-[var(--md-sys-color-surface-container-high)]'
  }[security.value.level]))

  const heroDecorImage = computed(() => {
    const dot = isDark.value ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.04)'
    const glowA = ({
      low: 'rgba(251,191,36,0.18)',
      medium: 'rgba(251,146,60,0.20)',
      high: 'rgba(248,113,113,0.22)'
    } as const)[security.value.level]
    const glowB = ({
      low: 'rgba(244,114,182,0.10)',
      medium: 'rgba(244,114,182,0.12)',
      high: 'rgba(244,63,94,0.15)'
    } as const)[security.value.level]
    return [
      `radial-gradient(circle, ${dot} 1px, transparent 1.5px)`,
      `radial-gradient(circle at 18% 28%, ${glowA}, transparent 55%)`,
      `radial-gradient(circle at 82% 72%, ${glowB}, transparent 55%)`
    ].join(', ')
  })

  const shieldColors = computed<ShieldPalette>(() => ({
    low: {
      leftTop: '#fbbf24', leftBottom: '#f59e0b',
      rightTop: '#f97316', rightBottom: '#ea580c',
      divider: '#ffffff'
    },
    medium: {
      leftTop: '#fb923c', leftBottom: '#f97316',
      rightTop: '#f97316', rightBottom: '#c2410c',
      divider: '#ffffff'
    },
    high: {
      leftTop: '#f87171', leftBottom: '#ef4444',
      rightTop: '#ef4444', rightBottom: '#b91c1c',
      divider: '#ffffff'
    }
  }[security.value.level]))

  const riskTagClass = computed(() => ({
    low: 'bg-rose-500 text-white',
    medium: 'bg-orange-500 text-white',
    high: 'bg-red-600 text-white'
  }[security.value.level]))

  const riskLabel = computed(() => {
    const level = security.value.level
    return t(`account.security.hero.risk${level.charAt(0).toUpperCase()}${level.slice(1)}`)
  })

  const firstMissingActionKey = computed(() => {
    const missing = security.value.missing[0]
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
    heroBgClass,
    heroDecorImage,
    shieldColors,
    riskTagClass,
    riskLabel,
    firstMissingActionKey,
    maskedEmail,
    maskedPhone,
    openPwdForm,
    cancelPwdForm,
    onSubmit
  }
}
