<script setup lang="ts">
import { computed, watch } from 'vue'
import { navigateTo, useI18n, useRoute } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import AuthPanel from './AuthPanel.vue'
import { useAuthDialog } from '../../composables/auth/useAuthDialog'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { safeInternalRoute } from '../../utils/safeUrl'

/** Application-level authentication dialog with an optional decorative image. */
const { t } = useI18n()
const route = useRoute()
const { authDialog, closeAuthDialog, dismissAuthDialog, switchAuthMode, syncRouteAuthQuery } = useAuthDialog()
const { currentUser, isAuthenticated, bootRefreshPending } = useAuthSession()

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
      <!-- Decorative image; excluded from the accessibility tree. -->
      <div class="auth-split__art" aria-hidden="true">
        <img
          loading="lazy"
          data-testid="auth-dialog-art"
          class="auth-split__image dark:brightness-[0.85]"
          src="/auth/panel.webp"
          alt=""
          decoding="async"
          width="440"
          height="594"
        >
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
