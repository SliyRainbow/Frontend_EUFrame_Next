/**
 * 登录、注册和改密表单的同步校验。
 *
 * 通过时返回 null，失败时返回本地化提示；服务端继续执行权威校验。
 */

type Translator = (key: string, values?: Record<string, unknown>) => string

const EMAIL_RE = /^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/

export function validateEmail(value: string, t: Translator): string | null {
  if (!value || !value.trim()) return t('auth.errors.emailRequired')
  if (value.length > 100) return t('auth.errors.accountTooLong')
  if (!EMAIL_RE.test(value)) return t('auth.errors.emailFormat')
  return null
}

export interface AccountPolicyRules {
  usernameMinLength?: number
  passwordMinLength?: number
}

function resolveUsernameMinLength(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 3
  return Math.min(20, Math.max(3, Math.trunc(value)))
}

function resolvePasswordMinLength(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 8
  return Math.min(32, Math.max(6, Math.trunc(value)))
}

export function validateUsername(
  value: string,
  t: Translator,
  rules?: AccountPolicyRules
): string | null {
  const trimmed = value.trim()
  const min = resolveUsernameMinLength(rules?.usernameMinLength)
  if (!/^[A-Za-z0-9_-]+$/.test(trimmed) || trimmed.length < min || trimmed.length > 30) {
    return t('auth.errors.usernameFormat', { min })
  }
  return null
}

/**
 * 密码强度：长度 min–64（默认 8–64）+ 同时包含字母和数字。
 * 与后端 PasswordPolicy 保持一致。
 */
export function validatePassword(
  value: string,
  t: Translator,
  rules?: AccountPolicyRules
): string | null {
  const min = resolvePasswordMinLength(rules?.passwordMinLength)
  if (!value || value.length < min) return t('auth.errors.passwordTooShort', { min })
  if (value.length > 64) return t('auth.errors.passwordTooLong')
  let hasLetter = false
  let hasDigit = false
  for (const c of value) {
    if (/[a-zA-Z]/.test(c)) hasLetter = true
    else if (/[0-9]/.test(c)) hasDigit = true
  }
  if (!hasLetter || !hasDigit) return t('auth.errors.passwordWeak')
  return null
}

/** 邮件里的 6 位数字验证码 */
export function validateVerificationCode(value: string, t: Translator): string | null {
  if (!/^\d{6}$/.test(value.trim())) return t('auth.errors.codeFormat')
  return null
}

export function validateNickname(value: string, t: Translator): string | null {
  if (!value || !value.trim()) return t('account.profile.errors.nicknameRequired')
  if (value.length > 30) return t('auth.errors.nicknameTooLong')
  return null
}

export interface LoginFormValues {
  account: string
  password: string
}

export function validateLogin(v: LoginFormValues, t: Translator): string | null {
  if (!v.account.trim() || !v.password.trim()) return t('auth.errors.loginRequired')
  if (v.account.length > 100) return t('auth.errors.accountTooLong')
  // 登录态不强制密码格式（用户可能用历史短密码，让后端拒就够了）。
  return null
}

export interface RegisterFormValues {
  username: string
  nickname?: string
  email: string
  password: string
  confirmPassword: string
}

export function validateRegister(
  v: RegisterFormValues,
  t: Translator,
  rules?: AccountPolicyRules
): string | null {
  if (!v.username.trim() || !v.email.trim() || !v.password.trim()) {
    return t('auth.errors.registerRequired')
  }
  const usernameErr = validateUsername(v.username, t, rules)
  if (usernameErr) return usernameErr
  if (v.nickname?.trim()) {
    const nicknameErr = validateNickname(v.nickname.trim(), t)
    if (nicknameErr) return nicknameErr
  }
  const emailErr = validateEmail(v.email, t)
  if (emailErr) return emailErr
  const passwordErr = validatePassword(v.password, t, rules)
  if (passwordErr) return passwordErr
  if (v.password !== v.confirmPassword) return t('auth.errors.passwordMismatch')
  return null
}
