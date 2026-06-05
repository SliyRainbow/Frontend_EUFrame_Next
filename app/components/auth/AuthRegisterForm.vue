<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from '#imports'
import { useAuthDialog } from '../../composables/auth/useAuthDialog'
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
const { t } = useI18n()
const { register } = useAuthSession()
const { closeAuthDialog } = useAuthDialog()
const feedback = useFeedback()

async function submitRegister() {
  error.value = ''
  // 把分散的非空 / 邮箱 / 密码强度 / 两次输入一致 校验集中到 validateRegister，
  // 规则跟后端 AuthService.validateUsername / validateEmail / validatePassword 对齐。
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
    closeAuthDialog()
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
  <form data-testid="auth-register-form" class="space-y-4" @submit.prevent="submitRegister">
    <label class="grid h-12 grid-cols-[3rem_minmax(0,1fr)] items-center rounded-[12px] border border-transparent bg-slate-50 text-slate-500 transition duration-200 focus-within:border-blue-200 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10 dark:bg-slate-950 dark:text-slate-400 dark:focus-within:border-blue-800 dark:focus-within:bg-slate-900">
      <span class="grid place-items-center">
        <UIcon name="i-lucide-user-round" class="size-5" />
      </span>
      <input data-testid="auth-register-nickname" v-model="nickname" type="text" class="h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100" :placeholder="t('auth.register.nicknamePlaceholder')">
    </label>
    <label class="grid h-12 grid-cols-[3rem_minmax(0,1fr)] items-center rounded-[12px] border border-transparent bg-slate-50 text-slate-500 transition duration-200 focus-within:border-blue-200 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10 dark:bg-slate-950 dark:text-slate-400 dark:focus-within:border-blue-800 dark:focus-within:bg-slate-900">
      <span class="grid place-items-center">
        <UIcon name="i-lucide-mail" class="size-5" />
      </span>
      <input data-testid="auth-register-email" v-model="email" type="email" class="h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100" :placeholder="t('auth.register.emailPlaceholder')">
    </label>
    <label class="grid h-12 grid-cols-[3rem_minmax(0,1fr)] items-center rounded-[12px] border border-transparent bg-slate-50 text-slate-500 transition duration-200 focus-within:border-blue-200 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10 dark:bg-slate-950 dark:text-slate-400 dark:focus-within:border-blue-800 dark:focus-within:bg-slate-900">
      <span class="grid place-items-center">
        <UIcon name="i-lucide-lock-keyhole" class="size-5" />
      </span>
      <input data-testid="auth-register-password" v-model="password" type="password" class="h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100" :placeholder="t('auth.register.passwordPlaceholder')">
    </label>
    <label class="grid h-12 grid-cols-[3rem_minmax(0,1fr)] items-center rounded-[12px] border border-transparent bg-slate-50 text-slate-500 transition duration-200 focus-within:border-blue-200 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10 dark:bg-slate-950 dark:text-slate-400 dark:focus-within:border-blue-800 dark:focus-within:bg-slate-900">
      <span class="grid place-items-center">
        <UIcon name="i-lucide-shield-check" class="size-5" />
      </span>
      <input data-testid="auth-register-confirm" v-model="confirmPassword" type="password" class="h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100" :placeholder="t('auth.register.confirmPlaceholder')">
    </label>
    <p v-if="error" class="text-sm text-red-500">{{ error }}</p>
    <button type="submit" class="h-12 w-full rounded-[14px] bg-blue-600 text-sm font-black text-white shadow-lg shadow-blue-600/25 transition duration-200 hover:-translate-y-0.5 hover:bg-blue-500 hover:shadow-blue-600/35 active:translate-y-0">
      {{ busy ? t('auth.register.submitting') : t('auth.register.submit') }}
    </button>
  </form>
</template>
