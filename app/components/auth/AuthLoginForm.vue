<script setup lang="ts">
import { ref, useId } from 'vue'
import { useI18n } from '#imports'
import AuthFieldShell from './AuthFieldShell.vue'
import FormErrorAlert from '../ui/FormErrorAlert.vue'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useFeedback } from '../../composables/ui/useFeedback'
import { ApiError } from '../../services/http'
import { validateLogin } from '../../features/user/model/accountValidation'
import { resolveErrorMessage } from '../../utils/errorMessage'

type LoginField = 'account' | 'password'

const account = ref('')
const password = ref('')
const error = ref('')
const errorSequence = ref(0)
const invalidFields = ref<Set<LoginField>>(new Set())
const busy = ref(false)
const emit = defineEmits<{ success: [] }>()
const { t } = useI18n()
const { login } = useAuthSession()
const feedback = useFeedback()
const errorId = `auth-login-error-${useId()}`

function clearFormError() {
  error.value = ''
  invalidFields.value = new Set()
}

function setFormError(message: string, fields: LoginField[]) {
  error.value = message
  invalidFields.value = new Set(fields)
  errorSequence.value += 1
}

function isFieldInvalid(field: LoginField) {
  return Boolean(error.value) && invalidFields.value.has(field)
}

async function submitLogin() {
  if (busy.value) return
  clearFormError()
  const validationError = validateLogin({ account: account.value, password: password.value }, t)
  if (validationError) {
    const fields: LoginField[] = []
    if (!account.value.trim()) fields.push('account')
    if (!password.value.trim()) fields.push('password')
    setFormError(validationError, fields.length > 0 ? fields : ['account'])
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
    }
    setFormError(resolveErrorMessage(err, t, 'feedback.error.default'), ['account', 'password'])
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form data-testid="auth-login-form" class="space-y-4" @submit.prevent="submitLogin">
    <AuthFieldShell
      v-slot="{ id }"
      data-testid="auth-login-account-shell"
      icon="i-lucide-mail"
      :label="t('auth.login.accountPlaceholder')"
      reserve-trailing-space
    >
      <input
        :id="id"
        v-model="account"
        data-testid="auth-login-account"
        type="text"
        autocomplete="username"
        :aria-invalid="isFieldInvalid('account') ? 'true' : undefined"
        :aria-describedby="isFieldInvalid('account') ? errorId : undefined"
        class="auth-field-input h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100"
        :placeholder="t('auth.login.accountPlaceholder')"
      >
    </AuthFieldShell>
    <AuthFieldShell
      v-slot="{ id, inputType }"
      icon="i-lucide-lock-keyhole"
      :label="t('auth.login.passwordPlaceholder')"
      password-toggle
    >
      <input
        :id="id"
        v-model="password"
        data-testid="auth-login-password"
        :type="inputType"
        autocomplete="current-password"
        :aria-invalid="isFieldInvalid('password') ? 'true' : undefined"
        :aria-describedby="isFieldInvalid('password') ? errorId : undefined"
        class="auth-field-input h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100"
        :placeholder="t('auth.login.passwordPlaceholder')"
      >
    </AuthFieldShell>
    <FormErrorAlert :id="errorId" :message="error" :announcement-key="errorSequence" variant="inline" />
    <button data-testid="auth-login-submit" type="submit" :disabled="busy" class="h-12 w-full rounded-[14px] bg-blue-600 text-sm font-black tracking-[0.16em] text-white transition duration-200 hover:bg-blue-500 disabled:opacity-60 dark:bg-blue-300 dark:text-[var(--md-sys-color-on-primary)] dark:hover:bg-blue-200 dark:hover:text-[var(--md-sys-color-on-primary-container)]">
      {{ busy ? t('auth.login.submitting') : t('auth.login.submit') }}
    </button>
  </form>
</template>
