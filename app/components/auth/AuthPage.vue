<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n, useRoute, useRuntimeConfig } from '#imports'
import AuthLoginForm from './AuthLoginForm.vue'
import AuthRegisterForm from './AuthRegisterForm.vue'
import AuthResetPasswordForm from './AuthResetPasswordForm.vue'
import SocialBrandIcon from './SocialBrandIcon.vue'
import { useAuthNavigation, type AuthPageMode, authPagePath } from '../../composables/auth/useAuthNavigation'
import { useSiteSettings } from '../../composables/system/useSiteSettings'

const props = defineProps<{ mode: AuthPageMode }>()

const { t } = useI18n()
const route = useRoute()
const config = useRuntimeConfig()
const siteSettings = useSiteSettings()
const { goBackAfterAuth } = useAuthNavigation()
const qqLoading = ref(false)

const modeKey = computed(() => props.mode === 'forgot-password' ? 'forgotPassword' : props.mode)
const title = computed(() => t(`auth.modes.${modeKey.value}.title`))
const subtitle = computed(() => t(`auth.modes.${modeKey.value}.subtitle`))
const registrationAllowed = computed(() => siteSettings.settings.value.registration.allowRegistration)
const redirect = computed(() => {
  const value = route.query.redirect
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : '/'
})
const qqEnabled = computed(() => siteSettings.settings.value?.oauth?.qqEnabled === true)

function authPageLink(mode: AuthPageMode) {
  return redirect.value === '/'
    ? authPagePath(mode)
    : { path: authPagePath(mode), query: { redirect: redirect.value } }
}

async function handleAuthSuccess() {
  await goBackAfterAuth()
}

function startQqLogin() {
  if (!qqEnabled.value || qqLoading.value || typeof window === 'undefined') return
  qqLoading.value = true
  const base = String(config.public.apiBase ?? '').replace(/\/$/, '')
  window.location.assign(`${base}/api/auth/qq/start?returnTo=${encodeURIComponent(redirect.value)}`)
}
</script>

<template>
  <div data-testid="auth-page" class="mx-auto flex min-h-full w-full max-w-5xl items-center justify-center py-6 sm:py-10">
    <section data-testid="auth-page-card" class="w-full max-w-[28rem] rounded-[var(--md-sys-shape-extra-large)] border border-white/80 bg-white px-5 py-6 shadow-xl shadow-slate-950/10 dark:border-slate-700 dark:bg-slate-900 sm:px-8 sm:py-8">
      <NuxtLink to="/" data-testid="auth-home-link" class="mb-7 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 transition hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-300">
        <UIcon name="i-lucide-arrow-left" class="size-4" />
        {{ t('app.name') }}
      </NuxtLink>

      <header class="mb-5 text-center">
        <h1 data-testid="auth-page-title" class="text-[1.625rem] font-black leading-tight tracking-[-0.04em] text-[var(--md-sys-color-on-surface)]">{{ title }}</h1>
        <p data-testid="auth-page-subtitle" class="mt-2 text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ subtitle }}</p>
      </header>

      <div v-if="mode === 'login'" data-testid="auth-page-form" class="auth-mode-content">
        <AuthLoginForm @success="handleAuthSuccess" />

        <div class="mt-5 flex items-center gap-3 text-xs text-slate-400 dark:text-slate-500">
          <span class="h-px flex-1 bg-slate-100 dark:bg-slate-800" />
          <span>{{ t('auth.login.socialDivider') }}</span>
          <span class="h-px flex-1 bg-slate-100 dark:bg-slate-800" />
        </div>

        <div class="mt-5 grid grid-cols-2 gap-2">
          <button data-testid="auth-social-qq" type="button" :disabled="!qqEnabled || qqLoading" class="flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 text-sm font-semibold text-blue-600 transition hover:bg-sky-50 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400 dark:border-slate-700 dark:disabled:bg-slate-800" @click="startQqLogin">
            <SocialBrandIcon brand="qq" /><span>{{ qqLoading ? t('common.loading') : t('auth.socials.qq') }}</span>
          </button>
          <button v-for="brand in (['wechat', 'weibo', 'github'] as const)" :key="brand" :data-testid="`auth-social-${brand}`" type="button" disabled :aria-label="t('auth.socials.unavailable', { brand: t(`auth.socials.${brand}`) })" class="flex h-11 cursor-not-allowed items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-400 dark:border-slate-700 dark:bg-slate-800">
            <SocialBrandIcon :brand="brand" /><span>{{ t(`auth.socials.${brand}`) }}</span>
          </button>
        </div>
      </div>

      <div v-else-if="mode === 'register'" data-testid="auth-page-form" class="auth-mode-content">
        <template v-if="registrationAllowed">
          <AuthRegisterForm @success="handleAuthSuccess" />
        </template>
        <p v-else data-testid="auth-registration-closed" class="rounded-[12px] bg-amber-50 px-4 py-3 text-sm font-medium text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
          {{ t('auth.registrationClosed') }}
        </p>
      </div>

      <div v-else data-testid="auth-page-form" class="auth-mode-content">
        <AuthResetPasswordForm />
      </div>

      <p data-testid="auth-page-terms" class="mt-5 text-center text-[0.6875rem] leading-5 text-slate-400 dark:text-slate-500">
        {{ t('auth.terms.prefix') }}
        <span class="font-semibold text-slate-500 dark:text-slate-400">{{ t('auth.terms.userAgreement') }}</span>
        {{ t('auth.terms.connector') }}
        <span class="font-semibold text-slate-500 dark:text-slate-400">{{ t('auth.terms.privacyPolicy') }}</span>
      </p>

      <nav class="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
        <template v-if="mode === 'login'">
          <span>{{ t('auth.login.noAccount') }}</span>
          <NuxtLink v-if="registrationAllowed" data-testid="auth-link-register" :to="authPageLink('register')" class="font-bold text-blue-600 hover:text-blue-500">
            {{ t('auth.login.registerLink') }}
          </NuxtLink>
          <span v-else class="text-slate-400">{{ t('auth.registrationClosed') }}</span>
        </template>
        <NuxtLink v-else data-testid="auth-link-login" :to="authPageLink('login')" class="font-semibold text-blue-600 hover:text-blue-500">
          {{ t('auth.switches.login') }}
        </NuxtLink>
        <NuxtLink v-if="mode === 'forgot-password' && registrationAllowed" data-testid="auth-link-register" :to="authPageLink('register')" class="font-semibold text-blue-600 hover:text-blue-500">
          {{ t('auth.switches.register') }}
        </NuxtLink>
        <NuxtLink v-if="mode !== 'forgot-password'" data-testid="auth-link-forgot-password" :to="authPageLink('forgot-password')" class="font-semibold text-slate-400 hover:text-blue-500 dark:text-slate-500 dark:hover:text-blue-300">
          {{ t('auth.login.forgotPassword') }}
        </NuxtLink>
      </nav>

    </section>
  </div>
</template>

<style scoped>
.auth-mode-content {
  animation: auth-mode-in 220ms ease-out both;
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
