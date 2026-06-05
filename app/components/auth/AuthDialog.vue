<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import AuthLoginForm from './AuthLoginForm.vue'
import AuthRegisterForm from './AuthRegisterForm.vue'
import AuthResetPasswordForm from './AuthResetPasswordForm.vue'
import { useAuthDialog } from '../../composables/auth/useAuthDialog'

const { isAuthDialogOpen, authDialogMode, closeAuthDialog, switchAuthDialogMode } = useAuthDialog()
const { t } = useI18n()

const modeKey = computed(() => {
  if (authDialogMode.value === 'register') {
    return 'register'
  }
  if (authDialogMode.value === 'forgot-password') {
    return 'forgotPassword'
  }
  return 'login'
})

const title = computed(() => t(`auth.modes.${modeKey.value}.title`))
const subtitle = computed(() => t(`auth.modes.${modeKey.value}.subtitle`))
</script>

<template>
  <div data-testid="auth-dialog-host">
    <div v-if="isAuthDialogOpen" data-testid="auth-dialog-viewport" class="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto px-4 py-4 sm:py-5" @click.self="closeAuthDialog">
      <button data-testid="auth-dialog-backdrop" type="button" class="auth-dialog-backdrop absolute inset-0 bg-slate-950/45 backdrop-blur-md" :aria-label="t('auth.close')" @click="closeAuthDialog" />
      <section data-testid="auth-dialog-panel" class="auth-dialog-panel relative max-h-[calc(100dvh-2rem)] w-full max-w-[28rem] overflow-y-auto rounded-[16px] border border-white/80 bg-white px-5 py-6 shadow-2xl shadow-slate-950/25 dark:border-slate-700 dark:bg-slate-900 sm:px-8 sm:py-8">
        <button type="button" class="absolute right-5 top-5 grid size-9 shrink-0 place-items-center rounded-[10px] text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200" :aria-label="t('auth.close')" @click="closeAuthDialog">
          <UIcon name="i-lucide-x" class="size-5" />
        </button>

        <header class="mb-5 text-center">
          <p class="text-xs font-extrabold uppercase tracking-[0.24em] text-blue-500">{{ t('auth.account') }}</p>
          <h2 data-testid="auth-dialog-title" class="mt-2 text-[1.625rem] font-black leading-tight tracking-[-0.04em] text-slate-950 dark:text-slate-50">{{ title }}</h2>
          <p data-testid="auth-dialog-subtitle" class="mt-2 text-sm text-slate-500 dark:text-slate-400">{{ subtitle }}</p>
        </header>

        <div :key="authDialogMode" data-testid="auth-mode-content" class="auth-mode-content">
          <AuthLoginForm v-if="authDialogMode === 'login'" />
          <AuthRegisterForm v-else-if="authDialogMode === 'register'" />
          <AuthResetPasswordForm v-else />
        </div>

        <div class="mt-5 flex items-center gap-3 text-xs text-slate-400 dark:text-slate-500">
          <span class="h-px flex-1 bg-slate-100 dark:bg-slate-800" />
          <span>{{ t('auth.login.socialDivider') }}</span>
          <span class="h-px flex-1 bg-slate-100 dark:bg-slate-800" />
        </div>

        <div class="mt-5 flex justify-center gap-4 sm:gap-6">
          <button data-testid="auth-social-qq" type="button" class="grid size-10 place-items-center rounded-full bg-slate-50 text-xs font-black text-slate-400 ring-1 ring-slate-100 transition duration-200 hover:-translate-y-0.5 hover:bg-blue-50 hover:text-blue-600 hover:shadow-md hover:shadow-blue-600/10 active:translate-y-0 dark:bg-slate-800 dark:ring-slate-700 dark:hover:bg-slate-800">
            {{ t('auth.socials.qq') }}
          </button>
          <button data-testid="auth-social-wechat" type="button" class="grid size-10 place-items-center rounded-full bg-slate-50 text-xs font-black text-slate-400 ring-1 ring-slate-100 transition duration-200 hover:-translate-y-0.5 hover:bg-blue-50 hover:text-blue-600 hover:shadow-md hover:shadow-blue-600/10 active:translate-y-0 dark:bg-slate-800 dark:ring-slate-700 dark:hover:bg-slate-800">
            <UIcon name="i-lucide-message-circle" class="size-4" />
          </button>
          <button data-testid="auth-social-weibo" type="button" class="grid size-10 place-items-center rounded-full bg-slate-50 text-xs font-black text-slate-400 ring-1 ring-slate-100 transition duration-200 hover:-translate-y-0.5 hover:bg-blue-50 hover:text-blue-600 hover:shadow-md hover:shadow-blue-600/10 active:translate-y-0 dark:bg-slate-800 dark:ring-slate-700 dark:hover:bg-slate-800">
            <UIcon name="i-lucide-radio" class="size-4" />
          </button>
          <button data-testid="auth-social-github" type="button" class="grid size-10 place-items-center rounded-full bg-slate-50 text-xs font-black text-slate-400 ring-1 ring-slate-100 transition duration-200 hover:-translate-y-0.5 hover:bg-blue-50 hover:text-blue-600 hover:shadow-md hover:shadow-blue-600/10 active:translate-y-0 dark:bg-slate-800 dark:ring-slate-700 dark:hover:bg-slate-800">
            <UIcon name="i-lucide-github" class="size-4" />
          </button>
        </div>

        <p data-testid="auth-dialog-terms" class="mt-5 text-center text-[0.6875rem] leading-5 text-slate-400 dark:text-slate-500">
          {{ t('auth.terms.prefix') }}
          <a href="#" class="font-semibold text-blue-600 hover:text-blue-500">{{ t('auth.terms.userAgreement') }}</a>
          {{ t('auth.terms.connector') }}
          <a href="#" class="font-semibold text-blue-600 hover:text-blue-500">{{ t('auth.terms.privacyPolicy') }}</a>
        </p>

        <div class="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
          <div v-if="authDialogMode === 'login'" class="flex flex-wrap items-center justify-center gap-2">
            <span>{{ t('auth.login.noAccount') }}</span>
            <button data-testid="auth-switch-register" type="button" class="font-bold text-blue-600 hover:text-blue-500" @click="switchAuthDialogMode('register')">{{ t('auth.login.registerLink') }}</button>
          </div>
          <button v-else data-testid="auth-switch-login" type="button" class="font-semibold text-blue-600 hover:text-blue-500" @click="switchAuthDialogMode('login')">{{ t('auth.switches.login') }}</button>
          <button v-if="authDialogMode === 'forgot-password'" data-testid="auth-switch-register" type="button" class="font-semibold text-blue-600 hover:text-blue-500" @click="switchAuthDialogMode('register')">{{ t('auth.switches.register') }}</button>
          <button v-if="authDialogMode !== 'forgot-password'" data-testid="auth-switch-reset" type="button" class="font-semibold text-slate-400 hover:text-blue-500 dark:text-slate-500 dark:hover:text-blue-300" @click="switchAuthDialogMode('forgot-password')">{{ t('auth.login.forgotPassword') }}</button>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.auth-dialog-backdrop {
  animation: auth-backdrop-in 180ms ease-out both;
}

.auth-dialog-panel {
  animation: auth-panel-in 360ms cubic-bezier(0.18, 0.8, 0.22, 1) both;
}

.auth-mode-content {
  animation: auth-mode-in 220ms ease-out both;
}

@keyframes auth-backdrop-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes auth-panel-in {
  from {
    opacity: 0;
    transform: translateY(0.875rem) scale(0.965);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes auth-mode-in {
  from {
    opacity: 0;
    transform: translateY(0.375rem);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>
