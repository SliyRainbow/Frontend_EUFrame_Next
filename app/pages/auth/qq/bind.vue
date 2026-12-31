<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { definePageMeta, navigateTo, useI18n, useRoute, useRuntimeConfig, useSeoMeta } from '#imports'
import { buildOptions, getDefaultFetcher, unwrap } from '../../../services/http'
import { withSessionMutationLock } from '../../../services/auth/sessionMutationLock'
import { publishSessionChange } from '../../../services/auth/sessionEvents'
import { safeInternalRoute } from '../../../utils/safeUrl'
import { resolveErrorMessage } from '../../../utils/errorMessage'

definePageMeta({ layout: 'default' })
const route = useRoute()
const config = useRuntimeConfig()
const { t } = useI18n()
useSeoMeta({ title: () => t('auth.qqBind.title'), robots: 'noindex,nofollow', referrer: 'no-referrer' })
const ticket = typeof route.query.ticket === 'string' && /^[a-f0-9]{64}$/.test(route.query.ticket) ? route.query.ticket : ''
const returnTo = typeof route.query.returnTo === 'string' ? safeInternalRoute(route.query.returnTo) || '/' : '/'
const account = ref('')
const password = ref('')
const pending = ref(false)
const error = ref(ticket ? '' : t('auth.qqBind.expired'))

onMounted(() => {
  // Keep the ticket only in this page instance, out of copied URLs and browser history.
  window.history.replaceState(window.history.state, '', '/auth/qq/bind')
})

async function bind() {
  if (pending.value || !ticket || !account.value || !password.value) return
  pending.value = true
  error.value = ''
  try {
    await withSessionMutationLock(() => unwrap(getDefaultFetcher()('/api/v1/auth/qq/bind', buildOptions({
      apiBase: config.public.apiBase as string,
      method: 'POST',
      body: { ticket, account: account.value, password: password.value }
    })), 'auth.qqBind.expired', { silent: true }))
    publishSessionChange()
    await navigateTo(returnTo, { external: true, replace: true })
  } catch (failure) {
    error.value = resolveErrorMessage(failure, t, 'auth.qqBind.expired')
  } finally {
    password.value = ''
    pending.value = false
  }
}
</script>

<template>
  <section class="mx-auto max-w-md rounded-[var(--md-sys-shape-extra-large)] bg-white p-6 dark:bg-slate-900">
    <h1 class="text-xl font-bold">
      {{ t('auth.qqBind.title') }}
    </h1>
    <p class="mt-2 text-sm text-slate-500">
      {{ t('auth.qqBind.subtitle') }}
    </p>
    <form class="mt-5 space-y-3" @submit.prevent="bind">
      <input v-model="account" data-testid="qq-bind-account" autocomplete="username" maxlength="100" required :aria-label="t('auth.qqBind.account')" class="h-10 w-full rounded border px-3" :placeholder="t('auth.qqBind.account')">
      <input v-model="password" data-testid="qq-bind-password" type="password" autocomplete="current-password" minlength="6" maxlength="100" required :aria-label="t('auth.qqBind.password')" class="h-10 w-full rounded border px-3" :placeholder="t('auth.qqBind.password')">
      <p v-if="error" data-testid="qq-bind-error" role="alert" class="text-sm text-red-500">
        {{ error }}
      </p>
      <button data-testid="qq-bind-submit" :disabled="pending || !ticket" class="ui-surface--primary h-10 w-full rounded font-semibold transition-colors disabled:opacity-50">
        {{ pending ? t('auth.qqBind.submitting') : t('auth.qqBind.submit') }}
      </button>
    </form>
  </section>
</template>
