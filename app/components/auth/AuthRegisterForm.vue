<script setup lang="ts">
/**
 * 注册表单。后台要求注册验证邮箱时多一步：先往邮箱发验证码，凭码注册。
 */
import { computed, ref, useId, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import AuthFieldShell from './AuthFieldShell.vue'
import VerificationCodeField from './VerificationCodeField.vue'
import FormErrorAlert from '../ui/FormErrorAlert.vue'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useResendCooldown } from '../../composables/auth/useResendCooldown'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { useFeedback } from '../../composables/ui/useFeedback'
import { ApiError } from '../../services/http'
import { requestRegistrationCode } from '../../services/auth/authService'
import {
  validateEmail,
  validateNickname,
  validatePassword,
  validateUsername,
  validateVerificationCode
} from '../../features/user/model/accountValidation'
import { resolveErrorMessage } from '../../utils/errorMessage'

type RegisterField = 'username' | 'nickname' | 'email' | 'code' | 'password' | 'confirmPassword'

const username = ref('')
const nickname = ref('')
const email = ref('')
const password = ref('')
const confirmPassword = ref('')
const code = ref('')
const error = ref('')
const errorSequence = ref(0)
const invalidFields = ref<Set<RegisterField>>(new Set())
const busy = ref(false)
const sendingCode = ref(false)
const emit = defineEmits<{ success: [] }>()
const { t } = useI18n()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const { register } = useAuthSession()
const siteSettings = useSiteSettings()
const feedback = useFeedback()
const cooldown = useResendCooldown()
const errorId = `auth-register-error-${useId()}`

const needsCode = computed(() => siteSettings.settings.value.registration.requireEmailVerification)
const policyRules = computed(() => ({
  usernameMinLength: siteSettings.settings.value.registration.usernameMinLength,
  passwordMinLength: siteSettings.settings.value.registration.passwordMinLength
}))
const usernamePlaceholder = computed(() =>
  t('auth.register.usernamePlaceholder', { min: policyRules.value.usernameMinLength })
)

// 倒计时只管刚发过的那个邮箱：改了邮箱可以马上给新地址发
watch(email, () => cooldown.reset())

function clearFormError() {
  error.value = ''
  invalidFields.value = new Set()
}

function setFormError(message: string, fields: RegisterField[]) {
  error.value = message
  invalidFields.value = new Set(fields)
  errorSequence.value += 1
}

function isFieldInvalid(field: RegisterField) {
  return Boolean(error.value) && invalidFields.value.has(field)
}

/** 表单内 FormErrorAlert 已展示后端 message；标 silent 让全局钩子跳过 toast，避免重复。 */
function showError(err: unknown, fields: RegisterField[]) {
  if (!(err instanceof ApiError)) throw err
  err.silent = true
  setFormError(resolveErrorMessage(err, t, 'feedback.error.default'), fields)
}

async function sendCode() {
  clearFormError()
  const emailError = validateEmail(email.value, t)
  if (emailError) {
    setFormError(emailError, ['email'])
    return
  }
  if (sendingCode.value || cooldown.cooling.value) return
  sendingCode.value = true
  try {
    await requestRegistrationCode(email.value, { apiBase })
    cooldown.start()
    feedback.success(t('auth.code.sent'))
  } catch (err) {
    showError(err, ['email'])
  } finally {
    sendingCode.value = false
  }
}

function validateRegisterFields(): { message: string, fields: RegisterField[] } | null {
  if (!username.value.trim() || !email.value.trim() || !password.value.trim()) {
    const missing: RegisterField[] = []
    if (!username.value.trim()) missing.push('username')
    if (!email.value.trim()) missing.push('email')
    if (!password.value.trim()) missing.push('password')
    return { message: t('auth.errors.registerRequired'), fields: missing }
  }
  const usernameErr = validateUsername(username.value, t, policyRules.value)
  if (usernameErr) return { message: usernameErr, fields: ['username'] }
  if (nickname.value.trim()) {
    const nicknameErr = validateNickname(nickname.value.trim(), t)
    if (nicknameErr) return { message: nicknameErr, fields: ['nickname'] }
  }
  const emailErr = validateEmail(email.value, t)
  if (emailErr) return { message: emailErr, fields: ['email'] }
  const passwordErr = validatePassword(password.value, t, policyRules.value)
  if (passwordErr) return { message: passwordErr, fields: ['password'] }
  if (password.value !== confirmPassword.value) {
    return { message: t('auth.errors.passwordMismatch'), fields: ['confirmPassword'] }
  }
  if (needsCode.value) {
    const codeErr = validateVerificationCode(code.value, t)
    if (codeErr) return { message: codeErr, fields: ['code'] }
  }
  return null
}

async function submitRegister() {
  if (busy.value) return
  clearFormError()
  const validation = validateRegisterFields()
  if (validation) {
    setFormError(validation.message, validation.fields)
    return
  }
  busy.value = true
  try {
    await register({
      username: username.value.trim(),
      ...(nickname.value.trim() ? { nickname: nickname.value.trim() } : {}),
      email: email.value,
      password: password.value,
      ...(needsCode.value ? { code: code.value } : {})
    })
    feedback.success(t('feedback.actions.registered'))
    emit('success')
  } catch (err) {
    const fields: RegisterField[] = needsCode.value
      ? ['username', 'nickname', 'email', 'code', 'password', 'confirmPassword']
      : ['username', 'nickname', 'email', 'password', 'confirmPassword']
    showError(err, fields)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form data-testid="auth-register-form" class="space-y-4" @submit.prevent="submitRegister">
    <AuthFieldShell v-slot="{ id }" icon="i-lucide-at-sign" :label="usernamePlaceholder">
      <input
        :id="id"
        v-model="username"
        data-testid="auth-register-username"
        type="text"
        autocomplete="username"
        maxlength="30"
        :placeholder="usernamePlaceholder"
        :aria-invalid="isFieldInvalid('username') ? 'true' : undefined"
        :aria-describedby="isFieldInvalid('username') ? errorId : undefined"
        class="auth-field-input h-full min-w-0 w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100"
      >
    </AuthFieldShell>
    <AuthFieldShell v-slot="{ id }" icon="i-lucide-user-round" :label="t('auth.register.nicknamePlaceholder')">
      <input
        :id="id"
        v-model="nickname"
        data-testid="auth-register-nickname"
        type="text"
        autocomplete="nickname"
        :aria-invalid="isFieldInvalid('nickname') ? 'true' : undefined"
        :aria-describedby="isFieldInvalid('nickname') ? errorId : undefined"
        class="auth-field-input h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100"
        :placeholder="t('auth.register.nicknamePlaceholder')"
      >
    </AuthFieldShell>
    <AuthFieldShell v-slot="{ id }" icon="i-lucide-mail" :label="t('auth.register.emailPlaceholder')">
      <input
        :id="id"
        v-model="email"
        data-testid="auth-register-email"
        type="email"
        autocomplete="email"
        :aria-invalid="isFieldInvalid('email') ? 'true' : undefined"
        :aria-describedby="isFieldInvalid('email') ? errorId : undefined"
        class="auth-field-input h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100"
        :placeholder="t('auth.register.emailPlaceholder')"
      >
    </AuthFieldShell>
    <VerificationCodeField
      v-if="needsCode"
      v-model="code"
      test-id="auth-register-code"
      :remaining="cooldown.remaining.value"
      :sending="sendingCode"
      :invalid="isFieldInvalid('code')"
      :described-by="isFieldInvalid('code') ? errorId : undefined"
      @send="sendCode"
    />
    <AuthFieldShell
      v-slot="{ id, inputType }"
      icon="i-lucide-lock-keyhole"
      :label="t('auth.register.passwordPlaceholder')"
      password-toggle
    >
      <input
        :id="id"
        v-model="password"
        data-testid="auth-register-password"
        :type="inputType"
        autocomplete="new-password"
        :aria-invalid="isFieldInvalid('password') ? 'true' : undefined"
        :aria-describedby="isFieldInvalid('password') ? errorId : undefined"
        class="auth-field-input h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100"
        :placeholder="t('auth.register.passwordPlaceholder')"
      >
    </AuthFieldShell>
    <AuthFieldShell
      v-slot="{ id, inputType }"
      icon="i-lucide-shield-check"
      :label="t('auth.register.confirmPlaceholder')"
      password-toggle
    >
      <input
        :id="id"
        v-model="confirmPassword"
        data-testid="auth-register-confirm"
        :type="inputType"
        autocomplete="new-password"
        :aria-invalid="isFieldInvalid('confirmPassword') ? 'true' : undefined"
        :aria-describedby="isFieldInvalid('confirmPassword') ? errorId : undefined"
        class="auth-field-input h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100"
        :placeholder="t('auth.register.confirmPlaceholder')"
      >
    </AuthFieldShell>
    <FormErrorAlert :id="errorId" :message="error" :announcement-key="errorSequence" variant="inline" />
    <button type="submit" :disabled="busy" class="h-12 w-full rounded-[14px] bg-blue-600 text-sm font-black text-white transition duration-200 hover:bg-blue-500 disabled:opacity-60 dark:bg-blue-300 dark:text-[var(--md-sys-color-on-primary)] dark:hover:bg-blue-200 dark:hover:text-[var(--md-sys-color-on-primary-container)]">
      {{ busy ? t('auth.register.submitting') : t('auth.register.submit') }}
    </button>
  </form>
</template>
