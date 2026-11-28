<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useDeveloperApplications } from '../../composables/account/useDeveloperApplications'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import ConfirmDialog from '../../components/ui/ConfirmDialog.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import type { DeveloperApplication } from '../../features/developer/api/applications'

const { t } = useI18n()
const { applications, credential, loading, saving, loadError, saveError, load, save } = useDeveloperApplications()
const name = ref('')
const confirmation = ref<{ kind: 'rotate' | 'delete'; application: DeveloperApplication } | null>(null)
watch(useAuthSession().sessionKey, () => { name.value = ''; confirmation.value = null }, { flush: 'sync' })

async function register() {
  if (name.value.trim() && await save({ kind: 'register', name: name.value.trim() })) name.value = ''
}
async function confirm() {
  const action = confirmation.value
  if (action && await save({ kind: action.kind, id: action.application.clientId })) confirmation.value = null
}
</script>

<template>
  <section class="grid gap-5 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5 sm:p-6">
    <h2 class="text-xl font-semibold">{{ t('developer.title') }}</h2>
    <p>{{ t('developer.description') }} <a href="/api/v1/openapi.json" class="underline">{{ t('developer.spec') }}</a></p>
    <form class="flex flex-wrap items-end gap-3" @submit.prevent="register">
      <label class="grid flex-1 gap-1">{{ t('developer.name') }}
        <input v-model="name" class="rounded-lg border bg-transparent p-2" maxlength="80" required autocomplete="off" :disabled="saving || loading">
      </label>
      <md-filled-button type="submit" :disabled="saving || !name.trim() || undefined">{{ t('developer.register') }}</md-filled-button>
    </form>
    <div v-if="credential" data-testid="application-credential" class="grid gap-2 rounded-xl bg-[var(--md-sys-color-secondary-container)] p-4" aria-live="polite">
      <strong>{{ t('developer.saveSecret') }}</strong>
      <span>Client ID</span><code class="break-all select-all">{{ credential.clientId }}</code>
      <span>Client secret</span><code class="break-all select-all">{{ credential.clientSecret }}</code>
      <md-text-button @click="credential = null">{{ t('developer.dismiss') }}</md-text-button>
    </div>
    <p v-if="saveError && !confirmation" role="alert">{{ saveError }}</p>
    <LoadErrorState v-if="loadError" compact :message="loadError" :pending="loading" @retry="load" />
    <p v-if="loading && !applications.length" role="status">{{ t('common.loading') }}</p>
    <EmptyState v-else-if="!applications.length && !loadError" compact :message="t('developer.empty')" />
    <ul v-if="applications.length" class="grid gap-3">
      <li v-for="app in applications" :key="app.clientId" class="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3">
        <div class="min-w-0"><strong>{{ app.name }}</strong><p class="break-all text-sm">{{ app.clientId }}</p></div>
        <div class="flex gap-2">
          <md-text-button :disabled="saving || undefined" @click="confirmation = { kind: 'rotate', application: app }">{{ t('developer.rotate') }}</md-text-button>
          <md-text-button :disabled="saving || undefined" @click="confirmation = { kind: 'delete', application: app }">{{ t('developer.remove') }}</md-text-button>
        </div>
      </li>
    </ul>
    <ConfirmDialog
      :open="!!confirmation" :submitting="saving"
      :message="confirmation ? t(confirmation.kind === 'rotate' ? 'developer.rotateConfirm' : 'developer.deleteConfirm', { name: confirmation.application.name }) : ''"
      @confirm="confirm" @close="confirmation = null">
      <p v-if="saveError" role="alert">{{ saveError }}</p>
    </ConfirmDialog>
  </section>
</template>
