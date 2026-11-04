<script setup lang="ts">
import { ref } from 'vue'
import { definePageMeta, navigateTo, useI18n, useRoute, useRuntimeConfig, useSeoMeta } from '#imports'
import { buildOptions, getDefaultFetcher, unwrap } from '../../../services/http'
import { withSessionMutationLock } from '../../../services/auth/session-mutation-lock'
import { publishSessionChange } from '../../../services/auth/session-events'
import { safeInternalRoute } from '../../../composables/ui/useSafeUrl'

definePageMeta({ layout: 'default' })
useSeoMeta({ robots: 'noindex,nofollow' })
const route = useRoute(); const config = useRuntimeConfig(); const { t } = useI18n()
const ticket = typeof route.query.ticket === 'string' ? route.query.ticket : ''
const returnTo = typeof route.query.returnTo === 'string' ? safeInternalRoute(route.query.returnTo) || '/' : '/'
const account = ref(''); const password = ref(''); const pending = ref(false); const error = ref('')
async function bind() {
  if (!ticket || !account.value || !password.value) return
  pending.value=true; error.value=''
  try {
    await withSessionMutationLock(() => unwrap(getDefaultFetcher()('/api/auth/qq/bind', buildOptions({ apiBase: config.public.apiBase as string, method: 'POST', body: { ticket, account: account.value, password: password.value } })), t('feedback.loginExpired')))
    publishSessionChange()
    await navigateTo(returnTo, { external: true })
  } catch (e) { error.value = e instanceof Error ? e.message : 'QQ binding failed or ticket expired' } finally { pending.value=false }
}
</script>
<template>
  <section class="mx-auto max-w-md rounded-[var(--md-sys-shape-extra-large)] border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
    <h1 class="text-xl font-bold">{{ t('auth.qqBind.title') }}</h1>
    <p class="mt-2 text-sm text-slate-500">{{ t('auth.qqBind.subtitle') }}</p>
    <form class="mt-5 space-y-3" @submit.prevent="bind">
      <input v-model="account" data-testid="qq-bind-account" autocomplete="username" class="h-10 w-full rounded border px-3" :placeholder="t('auth.qqBind.account')">
      <input v-model="password" data-testid="qq-bind-password" type="password" autocomplete="current-password" class="h-10 w-full rounded border px-3" :placeholder="t('auth.qqBind.password')">
      <p v-if="error" data-testid="qq-bind-error" class="text-sm text-red-500">{{ error }}</p>
      <button data-testid="qq-bind-submit" :disabled="pending || !ticket" class="h-10 w-full rounded bg-blue-600 font-semibold text-white disabled:opacity-50">{{ pending ? t('auth.qqBind.submitting') : t('auth.qqBind.submit') }}</button>
    </form>
  </section>
</template>
