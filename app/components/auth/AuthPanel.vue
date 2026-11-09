<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import AuthLoginForm from './AuthLoginForm.vue'
import AuthRegisterForm from './AuthRegisterForm.vue'
import AuthResetPasswordForm from './AuthResetPasswordForm.vue'
import SocialBrandIcon from './SocialBrandIcon.vue'
import { safeInternalRoute } from '../../composables/ui/useSafeUrl'
import type { AuthPageMode } from '../../composables/auth/useAuthNavigation'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { documentationRoutes } from '../../config/documentation'

/** Shared forms for the authentication dialog and server-rendered auth pages. */
const props = withDefaults(defineProps<{ mode: AuthPageMode; redirect?: string; standalone?: boolean }>(), {
  redirect: '/', standalone: false
})

const emit = defineEmits<{ success: []; modeChange: [mode: AuthPageMode] }>()

const { t } = useI18n()
const config = useRuntimeConfig()
const siteSettings = useSiteSettings()
const qqLoading = ref(false)

const modeKey = computed(() => props.mode === 'forgot-password' ? 'forgotPassword' : props.mode)
const title = computed(() => t(`auth.modes.${modeKey.value}.title`))
const subtitle = computed(() => t(`auth.modes.${modeKey.value}.subtitle`))
const registrationAllowed = computed(() => siteSettings.settings.value.registration.allowRegistration)
const qqEnabled = computed(() => siteSettings.settings.value?.oauth?.qqEnabled === true)

/** Match the CSS height transition, then restore natural sizing for validation errors. */
const MODE_HEIGHT_MS = 240

const modeSlot = ref<HTMLElement | null>(null)
const resizing = ref(false)
let heightTimer: ReturnType<typeof setTimeout> | null = null

function canAnimateHeight() {
  return typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

watch(() => props.mode, async (next, _previous, onCleanup) => {
  const slot = modeSlot.value
  if (!slot || !canAnimateHeight()) return
  let cancelled = false
  onCleanup(() => {
    cancelled = true
    if (heightTimer) clearTimeout(heightTimer)
    slot.style.height = ''
    resizing.value = false
  })

  // Capture the outgoing height before Vue replaces the active form.
  const from = slot.getBoundingClientRect().height
  if (from <= 0) return
  slot.style.height = `${from}px`
  void slot.offsetHeight
  resizing.value = true

  await nextTick()
  if (cancelled) return

  // The leaving form is positioned absolutely; measure only the incoming form.
  const incoming = slot.querySelector<HTMLElement>(`[data-auth-mode="${next}"]`)
  const target = incoming?.getBoundingClientRect().height ?? 0
  if (target <= 0) {
    slot.style.height = ''
    resizing.value = false
    return
  }

  slot.style.height = `${target}px`
  if (heightTimer) clearTimeout(heightTimer)
  heightTimer = setTimeout(() => {
    slot.style.height = ''
    resizing.value = false
  }, MODE_HEIGHT_MS + 60)
})

onBeforeUnmount(() => {
  if (heightTimer) clearTimeout(heightTimer)
})

function startQqLogin() {
  if (!qqEnabled.value || qqLoading.value || typeof window === 'undefined') return
  qqLoading.value = true
  const base = String(config.public.apiBase ?? '').replace(/\/$/, '')
  const redirect = safeInternalRoute(props.redirect, '/')
  window.location.assign(`${base}/api/auth/qq/start?returnTo=${encodeURIComponent(redirect)}`)
}
</script>

<template>
  <div data-testid="auth-panel" class="auth-panel">
    <header class="auth-panel__header">
      <component :is="standalone ? 'h1' : 'h2'" :data-testid="standalone ? 'auth-page-title' : 'auth-panel-title'" class="auth-panel__title">{{ title }}</component>
      <p :data-testid="standalone ? 'auth-page-subtitle' : 'auth-panel-subtitle'" class="auth-panel__subtitle">{{ subtitle }}</p>
    </header>

    <!-- Keep mode changes inside one measured container. -->
    <div ref="modeSlot" class="auth-mode-slot" :class="{ 'auth-mode-slot--resizing': resizing }">
      <Transition name="auth-mode">
        <div v-if="mode === 'login'" key="login" data-auth-mode="login" data-testid="auth-panel-form">
          <AuthLoginForm @success="emit('success')" />

          <div class="mt-5 flex items-center gap-3 text-xs text-[var(--md-sys-color-outline)]">
            <span class="h-px flex-1 bg-[var(--md-sys-color-outline-variant)]" />
            <span>{{ t('auth.login.socialDivider') }}</span>
            <span class="h-px flex-1 bg-[var(--md-sys-color-outline-variant)]" />
          </div>

          <div class="mt-5 grid grid-cols-2 gap-2">
            <button data-testid="auth-social-qq" type="button" :disabled="!qqEnabled || qqLoading" class="flex h-11 items-center justify-center gap-2 rounded-lg bg-[var(--md-sys-color-surface-container)] text-sm font-semibold text-[var(--md-sys-color-primary)] transition hover:bg-[var(--md-sys-color-surface-container-lowest)] disabled:cursor-not-allowed disabled:text-[var(--md-sys-color-outline)]" @click="startQqLogin">
              <SocialBrandIcon brand="qq" /><span>{{ qqLoading ? t('common.loading') : t('auth.socials.qq') }}</span>
            </button>
            <button v-for="brand in (['wechat', 'weibo', 'github'] as const)" :key="brand" :data-testid="`auth-social-${brand}`" type="button" disabled :aria-label="t('auth.socials.unavailable', { brand: t(`auth.socials.${brand}`) })" class="flex h-11 cursor-not-allowed items-center justify-center gap-2 rounded-lg bg-[var(--md-sys-color-surface-container)] text-sm font-semibold text-[var(--md-sys-color-outline)]">
              <SocialBrandIcon :brand="brand" /><span>{{ t(`auth.socials.${brand}`) }}</span>
            </button>
          </div>
        </div>

        <div v-else-if="mode === 'register'" key="register" data-auth-mode="register" data-testid="auth-panel-form">
          <template v-if="registrationAllowed">
            <AuthRegisterForm @success="emit('success')" />
          </template>
          <p v-else data-testid="auth-registration-closed" class="rounded-[12px] bg-[var(--md-sys-color-surface-container)] px-4 py-3 text-sm font-medium text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('auth.registrationClosed') }}
          </p>
        </div>

        <div v-else key="forgot-password" data-auth-mode="forgot-password" data-testid="auth-panel-form">
          <AuthResetPasswordForm @request-login="emit('modeChange', 'login')" />
        </div>
      </Transition>
    </div>

    <p data-testid="auth-panel-terms" class="auth-panel__terms">
      {{ t('auth.terms.prefix') }}
      <NuxtLink :to="documentationRoutes.terms" class="auth-panel__policy-link">{{ t('auth.terms.userAgreement') }}</NuxtLink>
      {{ t('auth.terms.connector') }}
      <NuxtLink :to="documentationRoutes.privacy" class="auth-panel__policy-link">{{ t('auth.terms.privacyPolicy') }}</NuxtLink>
    </p>

    <nav class="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
      <template v-if="mode === 'login'">
        <span>{{ t('auth.login.noAccount') }}</span>
        <button v-if="registrationAllowed" data-testid="auth-link-register" type="button" class="font-bold text-[var(--md-sys-color-primary)] hover:underline" @click="emit('modeChange', 'register')">
          {{ t('auth.login.registerLink') }}
        </button>
        <span v-else>{{ t('auth.registrationClosed') }}</span>
      </template>
      <button v-else data-testid="auth-link-login" type="button" class="font-semibold text-[var(--md-sys-color-primary)] hover:underline" @click="emit('modeChange', 'login')">
        {{ t('auth.switches.login') }}
      </button>
      <button v-if="mode === 'forgot-password' && registrationAllowed" data-testid="auth-link-register" type="button" class="font-semibold text-[var(--md-sys-color-primary)] hover:underline" @click="emit('modeChange', 'register')">
        {{ t('auth.switches.register') }}
      </button>
      <button v-if="mode !== 'forgot-password'" data-testid="auth-link-forgot-password" type="button" class="font-semibold text-[var(--md-sys-color-outline)] hover:text-[var(--md-sys-color-primary)]" @click="emit('modeChange', 'forgot-password')">
        {{ t('auth.login.forgotPassword') }}
      </button>
    </nav>
  </div>
</template>

<style scoped>
/* Fill the form column and align the policy links at its bottom. */
.auth-panel {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}
.auth-panel__title {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 900;
  line-height: 1.2;
  letter-spacing: -0.035em;
  color: var(--md-sys-color-on-surface);
}
.auth-panel__subtitle {
  margin: 0.375rem 0 0;
  font-size: 0.875rem;
  line-height: 1.45;
  color: var(--md-sys-color-on-surface-variant);
}

.auth-panel__terms {
  margin: auto 0 0;
  padding-top: 1.25rem;
  text-align: center;
  font-size: 0.6875rem;
  line-height: 1.25rem;
  color: var(--md-sys-color-outline);
}
.auth-panel__policy-link {
  border-radius: 0.25rem;
  color: var(--md-sys-color-primary);
  font-weight: 600;
  text-decoration: none;
}
.auth-panel__policy-link:hover { text-decoration: underline; }
.auth-panel__policy-link:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}
/* Animate measured mode changes; use natural height between transitions. */
.auth-mode-slot {
  position: relative;
  flex: none;
  margin-top: 1.25rem;
  transition: height 240ms var(--md-motion-emphasized);
}
/* Clip the outgoing form during height transitions. */
.auth-mode-slot--resizing {
  overflow: hidden;
}

/* Remove the outgoing form from flow while retaining its fade-out transition. */
.auth-mode-leave-active {
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  transition: opacity 140ms var(--md-motion-emphasized-accelerate);
}
.auth-mode-leave-to {
  opacity: 0;
}
.auth-mode-enter-active {
  transition:
    opacity 240ms var(--md-motion-emphasized-decelerate),
    transform 240ms var(--md-motion-emphasized-decelerate);
}
.auth-mode-enter-from {
  opacity: 0;
  transform: translateY(0.375rem);
}

@media (prefers-reduced-motion: reduce) {
  .auth-mode-slot,
  .auth-mode-enter-active,
  .auth-mode-leave-active {
    transition: none;
  }

  .auth-mode-enter-from {
    transform: none;
  }
}
</style>
