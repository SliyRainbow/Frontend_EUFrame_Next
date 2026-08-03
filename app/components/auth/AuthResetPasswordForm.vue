<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from '#imports'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useFeedback } from '../../composables/ui/useFeedback'
import { ApiError } from '../../services/http'

const email = ref('')
const error = ref('')
const delivered = ref(false)
const busy = ref(false)
const { t } = useI18n()
const { resetPassword } = useAuthSession()
const feedback = useFeedback()

async function submitReset() {
  error.value = ''
  delivered.value = false
  if (!email.value.trim()) {
    error.value = t('auth.errors.emailRequired')
    return
  }
  busy.value = true
  try {
    await resetPassword({ email: email.value })
    delivered.value = true
    feedback.success(t('feedback.actions.passwordResetSent'))
  } catch (err) {
    // 表单内 <p> 已展示后端 message；标 silent 让全局钩子跳过 toast，避免重复。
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
  <form data-testid="auth-reset-form" class="space-y-4" @submit.prevent="submitReset">
    <label class="auth-field-shell grid h-12 grid-cols-[3rem_minmax(0,1fr)] items-center rounded-[12px] border border-transparent bg-slate-50 text-slate-500 transition duration-200 focus-within:border-blue-200 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10 dark:bg-slate-950 dark:text-slate-400 dark:focus-within:border-blue-800 dark:focus-within:bg-slate-900">
      <span class="grid place-items-center">
        <UIcon name="i-lucide-mail" class="size-5" />
      </span>
      <input v-model="email" data-testid="auth-reset-email" type="email" class="auth-field-input h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100" :placeholder="t('auth.reset.emailPlaceholder')">
    </label>
    <p v-if="error" class="text-sm text-red-500">{{ error }}</p>
    <p v-if="delivered" class="rounded-[12px] bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300">{{ t('auth.reset.delivered') }}</p>
    <button type="submit" class="h-12 w-full rounded-[14px] bg-blue-600 text-sm font-black text-white transition duration-200 hover:bg-blue-500 dark:bg-blue-300 dark:text-[var(--md-sys-color-on-primary)] dark:hover:bg-blue-200 dark:hover:text-[var(--md-sys-color-on-primary-container)]">
      {{ busy ? t('auth.reset.submitting') : t('auth.reset.submit') }}
    </button>
  </form>
</template>
