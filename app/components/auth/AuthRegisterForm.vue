<script setup lang="ts">
/**
 * 注册表单。后台要求注册验证邮箱时多一步：先往邮箱发验证码，凭码注册。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import VerificationCodeField from './VerificationCodeField.vue'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useResendCooldown } from '../../composables/auth/useResendCooldown'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { useFeedback } from '../../composables/ui/useFeedback'
import { ApiError } from '../../services/http'
import { requestRegistrationCode } from '../../services/auth/auth-service'
import { validateEmail, validateRegister, validateVerificationCode } from '../../features/user/model/account-validation'
import { resolveErrorMessage } from '../../utils/error-message'

const username = ref('')
const nickname = ref('')
const email = ref('')
const password = ref('')
const confirmPassword = ref('')
const code = ref('')
const error = ref('')
const busy = ref(false)
const sendingCode = ref(false)
const emit = defineEmits<{ success: [] }>()
const { t } = useI18n()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const { register } = useAuthSession()
const siteSettings = useSiteSettings()
const feedback = useFeedback()
const cooldown = useResendCooldown()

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

/** 表单内 <p> 已展示后端 message；标 silent 让全局钩子跳过 toast，避免重复。 */
function showError(err: unknown) {
  if (!(err instanceof ApiError)) throw err
  err.silent = true
  error.value = resolveErrorMessage(err, t, 'feedback.error.default')
}

async function sendCode() {
  error.value = ''
  const emailError = validateEmail(email.value, t)
  if (emailError) {
    error.value = emailError
    return
  }
  if (sendingCode.value || cooldown.cooling.value) return
  sendingCode.value = true
  try {
    await requestRegistrationCode(email.value, { apiBase })
    cooldown.start()
    feedback.success(t('auth.code.sent'))
  } catch (err) {
    showError(err)
  } finally {
    sendingCode.value = false
  }
}

async function submitRegister() {
  if (busy.value) return
  error.value = ''
  const validationError = validateRegister(
    { username: username.value, nickname: nickname.value, email: email.value,
      password: password.value, confirmPassword: confirmPassword.value },
    t,
    policyRules.value
  ) ?? (needsCode.value ? validateVerificationCode(code.value, t) : null)
  if (validationError) {
    error.value = validationError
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
    showError(err)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form data-testid="auth-register-form" class="space-y-4" @submit.prevent="submitRegister">
    <label class="auth-field-shell flex h-12 items-center gap-3 rounded-[12px] bg-slate-50 px-4 dark:bg-slate-950">
      <UIcon name="i-lucide-at-sign" class="size-5 shrink-0 text-slate-500" />
      <input v-model="username" data-testid="auth-register-username" type="text" autocomplete="username" maxlength="30" :aria-label="usernamePlaceholder" :placeholder="usernamePlaceholder" class="auth-field-input h-full min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100">
    </label>
    <label class="auth-field-shell grid h-12 grid-cols-[3rem_minmax(0,1fr)] items-center rounded-[12px] border border-transparent bg-slate-50 text-slate-500 transition duration-200 focus-within:border-blue-200 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10 dark:bg-slate-950 dark:text-slate-400 dark:focus-within:border-blue-800 dark:focus-within:bg-slate-900">
      <span class="grid place-items-center">
        <UIcon name="i-lucide-user-round" class="size-5" />
      </span>
      <input v-model="nickname" data-testid="auth-register-nickname" type="text" class="auth-field-input h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100" :placeholder="t('auth.register.nicknamePlaceholder')">
    </label>
    <label class="auth-field-shell grid h-12 grid-cols-[3rem_minmax(0,1fr)] items-center rounded-[12px] border border-transparent bg-slate-50 text-slate-500 transition duration-200 focus-within:border-blue-200 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10 dark:bg-slate-950 dark:text-slate-400 dark:focus-within:border-blue-800 dark:focus-within:bg-slate-900">
      <span class="grid place-items-center">
        <UIcon name="i-lucide-mail" class="size-5" />
      </span>
      <input v-model="email" data-testid="auth-register-email" type="email" class="auth-field-input h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100" :placeholder="t('auth.register.emailPlaceholder')">
    </label>
    <VerificationCodeField
      v-if="needsCode" v-model="code" test-id="auth-register-code" :remaining="cooldown.remaining.value" :sending="sendingCode"
      @send="sendCode"
    />
    <label class="auth-field-shell grid h-12 grid-cols-[3rem_minmax(0,1fr)] items-center rounded-[12px] border border-transparent bg-slate-50 text-slate-500 transition duration-200 focus-within:border-blue-200 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10 dark:bg-slate-950 dark:text-slate-400 dark:focus-within:border-blue-800 dark:focus-within:bg-slate-900">
      <span class="grid place-items-center">
        <UIcon name="i-lucide-lock-keyhole" class="size-5" />
      </span>
      <input v-model="password" data-testid="auth-register-password" type="password" class="auth-field-input h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100" :placeholder="t('auth.register.passwordPlaceholder')">
    </label>
    <label class="auth-field-shell grid h-12 grid-cols-[3rem_minmax(0,1fr)] items-center rounded-[12px] border border-transparent bg-slate-50 text-slate-500 transition duration-200 focus-within:border-blue-200 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10 dark:bg-slate-950 dark:text-slate-400 dark:focus-within:border-blue-800 dark:focus-within:bg-slate-900">
      <span class="grid place-items-center">
        <UIcon name="i-lucide-shield-check" class="size-5" />
      </span>
      <input v-model="confirmPassword" data-testid="auth-register-confirm" type="password" class="auth-field-input h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100" :placeholder="t('auth.register.confirmPlaceholder')">
    </label>
    <p v-if="error" class="text-sm text-red-500">{{ error }}</p>
    <button type="submit" :disabled="busy" class="h-12 w-full rounded-[14px] bg-blue-600 text-sm font-black text-white transition duration-200 hover:bg-blue-500 disabled:opacity-60 dark:bg-blue-300 dark:text-[var(--md-sys-color-on-primary)] dark:hover:bg-blue-200 dark:hover:text-[var(--md-sys-color-on-primary-container)]">
      {{ busy ? t('auth.register.submitting') : t('auth.register.submit') }}
    </button>
  </form>
</template>
