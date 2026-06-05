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
  nickname: string
  email: string
  password: string
  confirmPassword: string
}

export function validateRegister(v: RegisterFormValues, t: Translator): string | null {
  if (!v.nickname.trim() || !v.email.trim() || !v.password.trim()) {
    return t('auth.errors.registerRequired')
  }
  const nicknameErr = validateNickname(v.nickname, t)
  if (nicknameErr) return nicknameErr
  const emailErr = validateEmail(v.email, t)
  if (emailErr) return emailErr
  const passwordErr = validatePassword(v.password, t)
  if (passwordErr) return passwordErr
  if (v.password !== v.confirmPassword) return t('auth.errors.passwordMismatch')
  return null
}

/**
 * 文件上传校验：图片白名单 + 大小上限（默认 5MB）。
 * 上传到 useFileUpload / 头像 / 横幅时调用。
 */
export interface FileValidationOptions {
  maxBytes?: number
  acceptTypes?: string[]
}

const DEFAULT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const DEFAULT_MAX_BYTES = 5 * 1024 * 1024

export function validateImageFile(file: Blob, t: Translator, opts: FileValidationOptions = {}): string | null {
  const maxBytes = opts.maxBytes ?? DEFAULT_MAX_BYTES
  const accept = opts.acceptTypes ?? DEFAULT_IMAGE_TYPES
  // Blob 没有 name，但 type 字段是浏览器从扩展名 / mime sniff 出来的，足够前端拦截。
  if (file.type && !accept.includes(file.type)) {
    return t('auth.errors.uploadType')
  }
  if (file.size > maxBytes) {
    return t('auth.errors.uploadSize', { max: Math.floor(maxBytes / (1024 * 1024)) })
  }
  return null
}
