<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from '#imports'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useFeedback } from '../../composables/ui/useFeedback'
import { ApiError } from '../../services/http'
import { validateLogin } from '../../features/user/model/account-validation'
import { resolveErrorMessage } from '../../utils/error-message'

const account = ref('')
const password = ref('')
const error = ref('')
const busy = ref(false)
const passwordVisible = ref(false)
const emit = defineEmits<{ success: [] }>()
const { t } = useI18n()
const { login } = useAuthSession()
const feedback = useFeedback()

async function submitLogin() {
  error.value = ''
  const validationError = validateLogin({ account: account.value, password: password.value }, t)
  if (validationError) {
    error.value = validationError
    return
  }
  busy.value = true
  try {
    await login({ account: account.value, password: password.value })
    feedback.success(t('feedback.actions.loggedIn'))
    emit('success')
  } catch (err) {
    if (err instanceof ApiError) {
      err.silent = true
      error.value = resolveErrorMessage(err, t, 'feedback.error.default')
    } else {
      throw err
    }
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form data-testid="auth-login-form" class="space-y-4" @submit.prevent="submitLogin">
    <label data-testid="auth-login-account-shell" class="auth-field-shell grid h-12 grid-cols-[3rem_minmax(0,1fr)_2.5rem] items-center rounded-[12px] border border-transparent bg-slate-50 text-slate-500 transition duration-200 focus-within:border-blue-200 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10 dark:bg-slate-950 dark:text-slate-400 dark:focus-within:border-blue-800 dark:focus-within:bg-slate-900">
      <span class="grid place-items-center">
        <UIcon name="i-lucide-mail" class="size-5" />
      </span>
      <input v-model="account" data-testid="auth-login-account" type="text" class="auth-field-input h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100" :placeholder="t('auth.login.accountPlaceholder')">
      <span />
    </label>
    <label class="auth-field-shell grid h-12 grid-cols-[3rem_minmax(0,1fr)_2.5rem] items-center rounded-[12px] border border-transparent bg-slate-50 text-slate-500 transition duration-200 focus-within:border-blue-200 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10 dark:bg-slate-950 dark:text-slate-400 dark:focus-within:border-blue-800 dark:focus-within:bg-slate-900">
      <span class="grid place-items-center">
        <UIcon name="i-lucide-lock-keyhole" class="size-5" />
      </span>
      <input v-model="password" data-testid="auth-login-password" :type="passwordVisible ? 'text' : 'password'" class="auth-field-input h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100" :placeholder="t('auth.login.passwordPlaceholder')">
      <button type="button" class="grid size-9 place-items-center rounded-[10px] text-slate-400 transition hover:bg-white hover:text-blue-600 dark:hover:bg-slate-900" @click="passwordVisible = !passwordVisible">
        <UIcon :name="passwordVisible ? 'i-lucide-eye-off' : 'i-lucide-eye'" class="size-5" />
      </button>
    </label>
    <p v-if="error" class="text-sm text-red-500">{{ error }}</p>
    <button data-testid="auth-login-submit" type="submit" class="h-12 w-full rounded-[14px] bg-blue-600 text-sm font-black tracking-[0.16em] text-white transition duration-200 hover:bg-blue-500 dark:bg-blue-300 dark:text-[var(--md-sys-color-on-primary)] dark:hover:bg-blue-200 dark:hover:text-[var(--md-sys-color-on-primary-container)]">
      {{ busy ? t('auth.login.submitting') : t('auth.login.submit') }}
    </button>
  </form>
</template>
