<script setup lang="ts">
/**
 * 用户已授权的 OAuth 2.0 应用管理面板：支持查看授权时间、最近活跃状态及一键撤销授权。
 */
import { ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useAuthorizedApplications } from '../../../composables/account/useAuthorizedApplications'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import ConfirmDialog from '../../ui/ConfirmDialog.vue'
import EmptyState from '../../ui/EmptyState.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import type { AuthorizedOAuthApplication } from '../../../features/user/api/oauthAuthorizations'

const { t, locale } = useI18n()
const { authorizedApps, loading, saving, loadError, saveError, load, revoke } = useAuthorizedApplications()
const revokingApp = ref<AuthorizedOAuthApplication | null>(null)

const authSession = useAuthSession()

watch(() => authSession.currentUser.value?.id, (nextId, prevId) => {
  if (nextId === prevId) return
  revokingApp.value = null
}, { flush: 'sync' })

async function confirmRevoke() {
  const target = revokingApp.value
  if (target && await revoke(target.clientId)) {
    revokingApp.value = null
  }
}

function formatDate(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(locale.value, { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}
</script>

<template>
  <div class="space-y-4">
    <p class="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
      {{ t('developer.authorized.description') }}
    </p>

    <p
      v-if="saveError && !revokingApp"
      role="alert"
      class="rounded-xl bg-[var(--md-sys-color-error-container)] px-4 py-2.5 text-sm text-[var(--md-sys-color-on-error-container)]"
    >
      {{ saveError }}
    </p>

    <LoadErrorState v-if="loadError" compact :message="loadError" :pending="loading" @retry="load" />

    <div v-if="loading && !authorizedApps.length" class="space-y-3" role="status" :aria-label="t('common.loading')">
      <div v-for="placeholder in 2" :key="placeholder" class="ef-shimmer h-20 w-full rounded-[var(--md-sys-shape-large)]" />
    </div>
    <EmptyState
      v-else-if="!authorizedApps.length && !loadError"
      plain
      icon="i-lucide-shield-check"
      :message="t('developer.authorized.empty')"
    />

    <ul v-if="authorizedApps.length" class="space-y-3">
      <li
        v-for="app in authorizedApps"
        :key="app.clientId"
        class="ef-account-subcard flex flex-wrap items-center justify-between gap-4 p-4"
      >
        <div class="flex min-w-0 items-center gap-3.5">
          <span class="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]">
            <UIcon name="i-lucide-shield-check" class="size-5" />
          </span>
          <div class="min-w-0 space-y-1">
            <div class="flex flex-wrap items-baseline gap-2">
              <strong class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ app.applicationName }}</strong>
              <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('developer.authorized.developerBy', { name: app.ownerNickname || app.ownerUsername }) }}
              </span>
            </div>
            <div class="flex flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
              <span v-if="formatDate(app.authorizedAt)">{{ t('developer.authorized.authorizedAt', { date: formatDate(app.authorizedAt) }) }}</span>
              <span>{{ app.lastUsedAt ? t('developer.authorized.lastUsedAt', { date: formatDate(app.lastUsedAt) }) : t('developer.authorized.neverUsed') }}</span>
            </div>
          </div>
        </div>

        <md-text-button
          class="developer-danger-btn ml-auto"
          :disabled="saving"
          @click="revokingApp = app"
        >
          {{ t('developer.authorized.revoke') }}
        </md-text-button>
      </li>
    </ul>

    <ConfirmDialog
      :open="!!revokingApp"
      :submitting="saving"
      tone="danger"
      :message="revokingApp ? t('developer.authorized.revokeConfirm', { name: revokingApp.applicationName }) : ''"
      @confirm="confirmRevoke"
      @close="revokingApp = null"
    >
      <p v-if="saveError" role="alert" class="mt-2 text-xs text-[var(--md-sys-color-error)]">{{ saveError }}</p>
    </ConfirmDialog>
  </div>
</template>

<style scoped>
.developer-danger-btn {
  --md-text-button-label-text-color: var(--md-sys-color-error);
  --md-text-button-hover-label-text-color: var(--md-sys-color-error);
  --md-text-button-focus-label-text-color: var(--md-sys-color-error);
  --md-text-button-pressed-label-text-color: var(--md-sys-color-error);
  --md-text-button-hover-state-layer-color: var(--md-sys-color-error);
  --md-text-button-pressed-state-layer-color: var(--md-sys-color-error);
}
</style>
