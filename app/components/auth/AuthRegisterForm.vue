<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from '#imports'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useFeedback } from '../../composables/ui/useFeedback'
import { ApiError } from '../../services/http'
import { validateRegister } from '../../utils/formValidation'

const nickname = ref('')
const email = ref('')
const password = ref('')
const confirmPassword = ref('')
const error = ref('')
const busy = ref(false)
const emit = defineEmits<{ success: [] }>()
const { t } = useI18n()
const { register } = useAuthSession()
const feedback = useFeedback()

async function submitRegister() {
  error.value = ''
  const validationError = validateRegister(
    { nickname: nickname.value, email: email.value, password: password.value, confirmPassword: confirmPassword.value },
    t
  )
  if (validationError) {
    error.value = validationError
    return
  }
  busy.value = true
  try {
    await register({ nickname: nickname.value, email: email.value, password: password.value })
    feedback.success(t('feedback.actions.registered'))
    emit('success')
  } catch (err) {
    if (err instanceof ApiError) {
      err.silent = true
      error.value = err.message || t('feedback.error.default')
    } else {
      throw err
    }
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form data-testid="auth-register-form" class="space-y-4" @submit.prevent="submitRegister">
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
    <button type="submit" class="h-12 w-full rounded-[14px] bg-blue-600 text-sm font-black text-white transition duration-200 hover:bg-blue-500 dark:bg-blue-300 dark:text-[var(--md-sys-color-on-primary)] dark:hover:bg-blue-200 dark:hover:text-[var(--md-sys-color-on-primary-container)]">
      {{ busy ? t('auth.register.submitting') : t('auth.register.submit') }}
    </button>
  </form>
</template>
