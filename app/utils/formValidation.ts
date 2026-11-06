/**
 * 表单校验工具：登录、注册、改密等场景的轻量同步校验。
 *
 * 不引入 zod / yup —— 这些库虽然好用，但对登录/注册这点字段过于重型。
 * 这里只做 5 条规则：邮箱格式、密码强度、长度上限、必填检查；规则跟后端一致。
 *
 * 用法：
 *   const err = validateLogin({ account, password }, t)
 *   if (err) { errorRef.value = err; return }
 *
 * 返回值：null 表示通过；字符串则是 i18n 翻译后的错误描述。
 */

type Translator = (key: string, values?: Record<string, unknown>) => string

const EMAIL_RE = /^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/

export function validateEmail(value: string, t: Translator): string | null {
  if (!value || !value.trim()) return t('auth.errors.emailRequired')
  if (value.length > 100) return t('auth.errors.accountTooLong')
  if (!EMAIL_RE.test(value)) return t('auth.errors.emailFormat')
  return null
}

/**
 * 密码强度：长度 8-64 + 同时包含字母和数字。
 * 与后端 AuthService.validatePassword 保持一致。
 */
export function validatePassword(value: string, t: Translator): string | null {
  if (!value) return t('auth.errors.passwordTooShort')
  if (value.length < 8) return t('auth.errors.passwordTooShort')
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

export function validateRegister(v: RegisterFormValues, t: Translator): string | null {
  if (!v.username.trim() || !v.email.trim() || !v.password.trim()) {
    return t('auth.errors.registerRequired')
  }
  if (!/^[A-Za-z0-9_-]{3,30}$/.test(v.username.trim())) return t('auth.errors.usernameFormat')
  if (v.nickname?.trim()) {
    const nicknameErr = validateNickname(v.nickname.trim(), t)
    if (nicknameErr) return nicknameErr
  }
  const emailErr = validateEmail(v.email, t)
  if (emailErr) return emailErr
  const passwordErr = validatePassword(v.password, t)
  if (passwordErr) return passwordErr
  if (v.password !== v.confirmPassword) return t('auth.errors.passwordMismatch')
  return null
}
