<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import AuthLoginForm from './AuthLoginForm.vue'
import AuthRegisterForm from './AuthRegisterForm.vue'
import AuthResetPasswordForm from './AuthResetPasswordForm.vue'
import { useAuthDialog } from '../../composables/auth/useAuthDialog'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import SocialBrandIcon from './SocialBrandIcon.vue'

const { isAuthDialogOpen, authDialogMode, closeAuthDialog, switchAuthDialogMode } = useAuthDialog()
const { t } = useI18n()
const siteSettings = useSiteSettings()
const config = useRuntimeConfig()
const qqLoading = ref(false)
const qqEnabled = computed(() => siteSettings.settings.value?.oauth?.qqEnabled === true)
function startQqLogin() {
  if (!qqEnabled.value || qqLoading.value || typeof window === 'undefined') return
  qqLoading.value = true
  const base = String(config.public.apiBase ?? '').replace(/\/$/, '')
  window.location.assign(`${base}/api/auth/qq/start?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`)
}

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

        <div v-if="authDialogMode === 'login'" class="mt-5 flex items-center gap-3 text-xs text-slate-400 dark:text-slate-500">
          <span class="h-px flex-1 bg-slate-100 dark:bg-slate-800" />
          <span>{{ t('auth.login.socialDivider') }}</span>
          <span class="h-px flex-1 bg-slate-100 dark:bg-slate-800" />
        </div>

        <div v-if="authDialogMode === 'login'" class="mt-5 grid grid-cols-2 gap-2">
          <button data-testid="auth-social-qq" type="button" :disabled="!qqEnabled || qqLoading" class="flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 text-sm font-semibold text-[#12B7F5] transition hover:bg-sky-50 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400 dark:border-slate-700 dark:disabled:bg-slate-800" @click="startQqLogin">
            <SocialBrandIcon brand="qq" /><span>{{ qqLoading ? t('common.loading') : t('auth.socials.qq') }}</span>
          </button>
          <button v-for="brand in (['wechat', 'weibo', 'github'] as const)" :key="brand" :data-testid="`auth-social-${brand}`" type="button" disabled :aria-label="t('auth.socials.unavailable', { brand: t(`auth.socials.${brand}`) })" class="flex h-11 cursor-not-allowed items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-400 dark:border-slate-700 dark:bg-slate-800">
            <SocialBrandIcon :brand="brand" /><span>{{ t(`auth.socials.${brand}`) }}</span>
          </button>
        </div>

        <p data-testid="auth-dialog-terms" class="mt-5 text-center text-[0.6875rem] leading-5 text-slate-400 dark:text-slate-500">
          {{ t('auth.terms.prefix') }}
          <span class="font-semibold text-slate-500 dark:text-slate-400">{{ t('auth.terms.userAgreement') }}</span>
          {{ t('auth.terms.connector') }}
          <span class="font-semibold text-slate-500 dark:text-slate-400">{{ t('auth.terms.privacyPolicy') }}</span>
        </p>

        <div class="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
          <div v-if="authDialogMode === 'login'" class="flex flex-wrap items-center justify-center gap-2">
            <span>{{ t('auth.login.noAccount') }}</span>
            <button v-if="siteSettings.settings.value.registration.allowRegistration" data-testid="auth-switch-register" type="button" class="font-bold text-blue-600 hover:text-blue-500" @click="switchAuthDialogMode('register')">{{ t('auth.login.registerLink') }}</button>
            <span v-else class="text-slate-400">{{ t('auth.registrationClosed') }}</span>
          </div>
          <button v-else data-testid="auth-switch-login" type="button" class="font-semibold text-blue-600 hover:text-blue-500" @click="switchAuthDialogMode('login')">{{ t('auth.switches.login') }}</button>
          <button v-if="authDialogMode === 'forgot-password' && siteSettings.settings.value.registration.allowRegistration" data-testid="auth-switch-register" type="button" class="font-semibold text-blue-600 hover:text-blue-500" @click="switchAuthDialogMode('register')">{{ t('auth.switches.register') }}</button>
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
