<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n, useRoute, useRuntimeConfig, navigateTo, useSeoMeta } from '#imports'
import { buildOptions, getDefaultFetcher, unwrap } from '../../../services/http'
import { withSessionMutationLock } from '../../../services/auth/sessionMutationLock'
import { publishSessionChange } from '../../../services/auth/sessionEvents'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useAuthDialog } from '../../../composables/auth/useAuthDialog'
import { safeInternalRoute } from '../../../utils/safeUrl'

const route = useRoute()
const config = useRuntimeConfig()
const session = useAuthSession()
const { openAuthDialog } = useAuthDialog()
const { t } = useI18n()
const failed = ref(false)
useSeoMeta({ title: () => t('auth.qqComplete.title'), robots: 'noindex,nofollow', referrer: 'no-referrer' })
onMounted(async () => {
  const ticket = typeof route.query.ticket === 'string' ? route.query.ticket : ''
  const returnTo = typeof route.query.returnTo === 'string' ? safeInternalRoute(route.query.returnTo) : '/'
  // Remove the one-use ticket from browser history before initiating the exchange.
  window.history.replaceState(window.history.state, '', '/auth/qq/complete')
  try {
    await withSessionMutationLock(() => unwrap(getDefaultFetcher()('/api/v1/auth/qq/complete',
      buildOptions({ apiBase: config.public.apiBase as string, method: 'POST', body: { ticket } })), t('feedback.loginExpired')))
    await session.synchronizeSession()
    publishSessionChange()
    await navigateTo(returnTo || '/', { replace: true })
  } catch { failed.value = true }
})
</script>

<template>
  <div class="mx-auto max-w-md p-6" role="status">
    <p>{{ failed ? t('feedback.loginExpired') : t('common.loading') }}</p>
    <button v-if="failed" type="button" @click="openAuthDialog('login')">
      {{ t('auth.login.submit') }}
    </button>
  </div>
</template>
