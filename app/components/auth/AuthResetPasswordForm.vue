<script setup lang="ts">
/**
 * 找回密码，两步：先往账号绑定的邮箱发验证码，再凭验证码设新密码。
 *
 * 发码的回应不说这个邮箱有没有注册（后端同样不说），所以第二步总会出现；
 * 设好之后所有旧的登录都已失效，引导去登录页用新密码登录。邮件没配好时直接说明暂不可用。
 */
import { computed, ref, useId } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import AuthFieldShell from './AuthFieldShell.vue'
import VerificationCodeField from './VerificationCodeField.vue'
import FormErrorAlert from '../ui/FormErrorAlert.vue'
import { useResendCooldown } from '../../composables/auth/useResendCooldown'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { useFeedback } from '../../composables/ui/useFeedback'
import { ApiError } from '../../services/http'
import { requestPasswordResetCode, resetPasswordWithCode } from '../../services/auth/authService'
import { validateEmail, validatePassword, validateVerificationCode } from '../../features/user/model/accountValidation'
import { resolveErrorMessage } from '../../utils/errorMessage'

type ResetField = 'email' | 'code' | 'password' | 'confirmPassword'

const { t } = useI18n()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const siteSettings = useSiteSettings()
const feedback = useFeedback()
const cooldown = useResendCooldown()
const emit = defineEmits<{ requestLogin: [] }>()

const step = ref<'email' | 'reset' | 'done'>('email')
const email = ref('')
const code = ref('')
const password = ref('')
const confirmPassword = ref('')
const error = ref('')
const errorSequence = ref(0)
const invalidFields = ref<Set<ResetField>>(new Set())
const busy = ref(false)
const emailErrorId = `auth-reset-email-error-${useId()}`
const resetErrorId = `auth-reset-confirm-error-${useId()}`

const mailAvailable = computed(() => siteSettings.settings.value.registration.mailAvailable)

function clearFormError() {
  error.value = ''
  invalidFields.value = new Set()
}

function setFormError(message: string, fields: ResetField[]) {
  error.value = message
  invalidFields.value = new Set(fields)
  errorSequence.value += 1
}

function isFieldInvalid(field: ResetField) {
  return Boolean(error.value) && invalidFields.value.has(field)
}

/** 表单内 FormErrorAlert 已展示后端 message；标 silent 让全局钩子跳过 toast，避免重复。 */
function showError(err: unknown, fields: ResetField[]) {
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
  if (busy.value || cooldown.cooling.value) return
  busy.value = true
  try {
    await requestPasswordResetCode(email.value, { apiBase })
    cooldown.start()
    step.value = 'reset'
  } catch (err) {
    showError(err, step.value === 'email' ? ['email'] : ['code'])
  } finally {
    busy.value = false
  }
}

async function submitReset() {
  clearFormError()
  const codeErr = validateVerificationCode(code.value, t)
  if (codeErr) {
    setFormError(codeErr, ['code'])
    return
  }
  const passwordErr = validatePassword(password.value, t, {
    passwordMinLength: siteSettings.settings.value.registration.passwordMinLength
  })
  if (passwordErr) {
    setFormError(passwordErr, ['password'])
    return
  }
  if (password.value !== confirmPassword.value) {
    setFormError(t('auth.errors.passwordMismatch'), ['confirmPassword'])
    return
  }
  busy.value = true
  try {
    await resetPasswordWithCode({ email: email.value, code: code.value, password: password.value }, { apiBase })
    feedback.success(t('auth.reset.done'))
    step.value = 'done'
  } catch (err) {
    showError(err, ['code', 'password', 'confirmPassword'])
  } finally {
    busy.value = false
  }
}

function changeEmail() {
  step.value = 'email'
  code.value = ''
  clearFormError()
  cooldown.reset()
}
</script>

<template>
  <div data-testid="auth-reset" class="space-y-4">
    <p
      v-if="!mailAvailable" data-testid="auth-reset-unavailable"
      class="rounded-[12px] bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
    >
      {{ t('auth.reset.unavailable') }}
    </p>

    <form v-else-if="step === 'email'" data-testid="auth-reset-form" class="space-y-4" @submit.prevent="sendCode">
      <AuthFieldShell v-slot="{ id }" icon="i-lucide-mail" :label="t('auth.reset.emailPlaceholder')">
        <input
          :id="id"
          v-model="email"
          data-testid="auth-reset-email"
          type="email"
          autocomplete="email"
          :aria-invalid="isFieldInvalid('email') ? 'true' : undefined"
          :aria-describedby="isFieldInvalid('email') ? emailErrorId : undefined"
          class="auth-field-input h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100"
          :placeholder="t('auth.reset.emailPlaceholder')"
        >
      </AuthFieldShell>
      <FormErrorAlert :id="emailErrorId" :message="error" :announcement-key="errorSequence" variant="inline" />
      <button type="submit" data-testid="auth-reset-send" :disabled="busy || cooldown.cooling.value" class="h-12 w-full rounded-[14px] bg-blue-600 text-sm font-black text-white transition duration-200 hover:bg-blue-500 disabled:opacity-60 dark:bg-blue-300 dark:text-[var(--md-sys-color-on-primary)] dark:hover:bg-blue-200 dark:hover:text-[var(--md-sys-color-on-primary-container)]">
        {{ busy ? t('auth.reset.submitting') : cooldown.cooling.value ? t('auth.code.resendIn', { seconds: cooldown.remaining.value }) : t('auth.reset.submit') }}
      </button>
    </form>

    <form v-else-if="step === 'reset'" data-testid="auth-reset-confirm-form" class="space-y-4" @submit.prevent="submitReset">
      <p data-testid="auth-reset-sent" class="rounded-[12px] bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
        {{ t('auth.reset.sent', { email: email.trim() }) }}
        <button type="button" data-testid="auth-reset-change-email" class="ml-1 font-semibold underline" @click="changeEmail">
          {{ t('auth.reset.changeEmail') }}
        </button>
      </p>
      <VerificationCodeField
        v-model="code"
        test-id="auth-reset-code"
        :remaining="cooldown.remaining.value"
        :sending="busy"
        :invalid="isFieldInvalid('code')"
        :described-by="isFieldInvalid('code') ? resetErrorId : undefined"
        @send="sendCode"
      />
      <AuthFieldShell
        v-slot="{ id, inputType }"
        icon="i-lucide-lock-keyhole"
        :label="t('auth.reset.passwordPlaceholder')"
        password-toggle
      >
        <input
          :id="id"
          v-model="password"
          data-testid="auth-reset-password"
          :type="inputType"
          autocomplete="new-password"
          :aria-invalid="isFieldInvalid('password') ? 'true' : undefined"
          :aria-describedby="isFieldInvalid('password') ? resetErrorId : undefined"
          class="auth-field-input h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100"
          :placeholder="t('auth.reset.passwordPlaceholder')"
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
          data-testid="auth-reset-confirm"
          :type="inputType"
          autocomplete="new-password"
          :aria-invalid="isFieldInvalid('confirmPassword') ? 'true' : undefined"
          :aria-describedby="isFieldInvalid('confirmPassword') ? resetErrorId : undefined"
          class="auth-field-input h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100"
          :placeholder="t('auth.register.confirmPlaceholder')"
        >
      </AuthFieldShell>
      <FormErrorAlert :id="resetErrorId" :message="error" :announcement-key="errorSequence" variant="inline" />
      <button type="submit" data-testid="auth-reset-submit" :disabled="busy" class="h-12 w-full rounded-[14px] bg-blue-600 text-sm font-black text-white transition duration-200 hover:bg-blue-500 disabled:opacity-60 dark:bg-blue-300 dark:text-[var(--md-sys-color-on-primary)] dark:hover:bg-blue-200 dark:hover:text-[var(--md-sys-color-on-primary-container)]">
        {{ busy ? t('auth.reset.resetting') : t('auth.reset.reset') }}
      </button>
    </form>

    <div v-else data-testid="auth-reset-done" class="space-y-4 text-center">
      <p class="rounded-[12px] bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
        {{ t('auth.reset.done') }}
      </p>
      <button data-testid="auth-reset-login" type="button" class="ui-surface--primary inline-flex h-12 w-full items-center justify-center rounded-[14px] text-sm font-black transition duration-200" @click="emit('requestLogin')">
        {{ t('auth.reset.goLogin') }}
      </button>
    </div>
  </div>
</template>
