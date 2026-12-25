<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { navigateTo, useI18n, useRoute } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import AuthPanel from './AuthPanel.vue'
import { useAuthDialog } from '../../composables/auth/useAuthDialog'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { safeImageUrl, safeInternalRoute } from '../../utils/safeUrl'

/** Application-level authentication dialog with configurable brand artwork or MD3 expressive canvas. */
const { t } = useI18n()
const route = useRoute()
const siteSettings = useSiteSettings()
const { authDialog, closeAuthDialog, dismissAuthDialog, switchAuthMode, syncRouteAuthQuery } = useAuthDialog()
const { currentUser, isAuthenticated, bootRefreshPending } = useAuthSession()

const artFailed = ref(false)
const configuredBannerUrl = computed(() => {
  const raw = siteSettings.site.value.authBannerUrl?.trim()
  return raw ? safeImageUrl(raw, '') : ''
})
watch(configuredBannerUrl, () => {
  artFailed.value = false
})
const activeBannerUrl = computed(() => (!artFailed.value && configuredBannerUrl.value ? configuredBannerUrl.value : ''))
const brandSiteName = computed(() => siteSettings.site.value.siteName?.trim() || 'EUFrame')
const brandSlogan = computed(() => siteSettings.site.value.slogan?.trim() || '')

const visible = computed(() => authDialog.value.open && !bootRefreshPending.value)
const mode = computed(() => authDialog.value.mode)
const modeKey = computed(() => mode.value === 'forgot-password' ? 'forgotPassword' : mode.value)
const title = computed(() => t(`auth.modes.${modeKey.value}.title`))

/** Close the dialog and resume the validated destination after authentication. */
function finishAuth() {
  if (!authDialog.value.open) return
  const target = safeInternalRoute(authDialog.value.redirect) || '/'
  closeAuthDialog()
  if (target !== route.fullPath) void navigateTo(target, { replace: true })
}

// The login response has no role; wait for /users/me before running route guards.
watch(() => currentUser.value?.role, (role) => {
  if (role) finishAuth()
})
watch(() => route.fullPath, () => {
  if (syncRouteAuthQuery(route, isAuthenticated.value)) return
  closeAuthDialog()
})
</script>

<template>
  <ModalDialog
    :open="visible"
    :title="title"
    :header="false"
    :footer="false"
    flush
    closable
    max-width="56rem"
    :close-label="t('auth.close')"
    data-testid="auth-dialog"
    @close="dismissAuthDialog()"
  >
    <div class="auth-split">
      <!-- Decorative brand visual; uses custom authBannerUrl when configured, otherwise renders neutral MD3 brand canvas. -->
      <div class="auth-split__art" aria-hidden="true">
        <img
          v-if="activeBannerUrl"
          loading="lazy"
          data-testid="auth-dialog-art"
          class="auth-split__image dark:brightness-[0.85]"
          :src="activeBannerUrl"
          alt=""
          decoding="async"
          width="440"
          height="594"
          @error="artFailed = true"
        >
        <div
          v-else
          data-testid="auth-dialog-art"
          class="relative flex h-full w-full flex-col justify-between overflow-hidden bg-gradient-to-br from-[var(--md-sys-color-primary-container)] via-[var(--md-sys-color-surface-container)] to-[var(--md-sys-color-secondary-container)] p-8 text-[var(--md-sys-color-on-primary-container)]"
        >
          <div class="pointer-events-none absolute -right-12 -top-12 size-56 rounded-full bg-[var(--md-sys-color-primary)]/12 blur-2xl" />
          <div class="pointer-events-none absolute -bottom-16 -left-10 size-64 rounded-full bg-[var(--md-sys-color-tertiary)]/14 blur-2xl" />
          <div class="relative z-10 inline-flex size-12 items-center justify-center rounded-2xl bg-[var(--md-sys-color-surface-container-lowest)]/80 text-[var(--md-sys-color-primary)] shadow-xs">
            <UIcon name="i-lucide-sparkles" class="size-6" />
          </div>
          <div class="relative z-10 space-y-2">
            <p class="text-2xl font-black tracking-tight text-[var(--md-sys-color-on-surface)]">
              {{ brandSiteName }}
            </p>
            <p v-if="brandSlogan" class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
              {{ brandSlogan }}
            </p>
          </div>
        </div>
      </div>

      <div class="auth-split__panel">
        <AuthPanel :mode="mode" :redirect="authDialog.redirect" @mode-change="switchAuthMode" @success="finishAuth" />
      </div>
    </div>
  </ModalDialog>
</template>

<style scoped>
.auth-split {
  display: grid;
  grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr);
  min-height: 100%;
}

/* Use a single column on small viewports. */
@media (max-width: 47.999rem) {
  .auth-split {
    grid-template-columns: minmax(0, 1fr);
  }
}

.auth-split__art {
  position: relative;
  display: none;
  overflow: hidden;
  background: var(--md-sys-color-primary-container);
}

.auth-split__image {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* Reserve room for the close button above the form. */
.auth-split__panel {
  display: flex;
  flex-direction: column;
  /* Keep short form modes at a stable minimum height. */
  min-height: 27rem;
  width: 100%;
  max-width: 28rem;
  margin: 0 auto;
  padding: 3rem 1.5rem 1.75rem;
}

@media (min-width: 48rem) {
  .auth-split__art {
    display: block;
  }

  .auth-split__panel {
    max-width: none;
    padding: 3.25rem 2rem 2rem;
  }
}
</style>
