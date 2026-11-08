<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from '#imports'
import AuthPanel from './AuthPanel.vue'
import { useAuthNavigation, type AuthPageMode } from '../../composables/auth/useAuthNavigation'
import { safeInternalRoute } from '../../composables/ui/useSafeUrl'

defineProps<{ mode: AuthPageMode }>()
const route = useRoute()
const { goToAuthPage, goBackAfterAuth } = useAuthNavigation()
const redirect = computed(() => typeof route.query.redirect === 'string' ? safeInternalRoute(route.query.redirect, '/') : '/')
</script>

<template>
  <div data-testid="auth-page" class="mx-auto flex min-h-full w-full max-w-5xl items-center justify-center py-6 sm:py-10">
    <section data-testid="auth-page-card" class="w-full max-w-[28rem] rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-high)] px-5 py-6 sm:px-8 sm:py-8">
      <AuthPanel :mode="mode" :redirect="redirect" standalone @mode-change="goToAuthPage" @success="goBackAfterAuth" />
    </section>
  </div>
</template>
