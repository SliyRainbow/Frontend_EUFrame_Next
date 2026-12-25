<script setup lang="ts">
/**
 * 个人访问令牌（PAT）管理面板：面向脚本、机器人与命令行工具的一键签发与随时吊销。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { usePersonalTokens } from '../../../composables/account/usePersonalTokens'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useFeedback } from '../../../composables/ui/useFeedback'
import ConfirmDialog from '../../ui/ConfirmDialog.vue'
import EmptyState from '../../ui/EmptyState.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import UMdSelect, { type UMdSelectOption } from '../../ui/UMdSelect.vue'
import type { PersonalAccessToken } from '../../../features/user/api/personalTokens'

const EXPIRY_OPTIONS = [7, 30, 90, 365] as const

const { t, locale } = useI18n()
const feedback = useFeedback()
const { tokens, issuedToken, loading, saving, loadError, saveError, load, issue, revoke } = usePersonalTokens()

const tokenName = ref('')
const expiresInDays = ref<number>(90)
const expiryValue = computed({
  get: () => String(expiresInDays.value),
  set: (val: string) => { expiresInDays.value = Number(val) || 90 }
})
const expirySelectOptions = computed<UMdSelectOption[]>(() =>
  EXPIRY_OPTIONS.map(days => ({
    value: String(days),
    label: t('developer.tokens.expiryDays', { days })
  }))
)
const revokingToken = ref<PersonalAccessToken | null>(null)

const authSession = useAuthSession()

watch(() => authSession.currentUser.value?.id, (nextId, prevId) => {
  if (nextId === prevId) return
  tokenName.value = ''
  expiresInDays.value = 90
  revokingToken.value = null
}, { flush: 'sync' })

async function submitIssue() {
  const trimmed = tokenName.value.trim()
  if (!trimmed) return
  if (await issue(trimmed, expiresInDays.value)) {
    tokenName.value = ''
  }
}

async function confirmRevoke() {
  const target = revokingToken.value
  if (target && await revoke(target.id)) {
    revokingToken.value = null
  }
}

function formatDate(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(locale.value, { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

async function copyText(value: string) {
  try {
    await navigator.clipboard?.writeText(value)
    feedback.success(t('developer.copied'))
  } catch {
    // 剪贴板受限时保留 select-all 供手动复制
  }
}
</script>

<template>
  <div class="space-y-4">
    <p class="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
      {{ t('developer.tokens.description') }}
    </p>

    <form
      data-testid="personal-token-form"
      class="ef-account-subcard flex flex-col gap-3 p-4 sm:flex-row sm:items-end"
      @submit.prevent="submitIssue"
    >
      <div class="min-w-0 flex-1 space-y-1.5">
        <label for="personal-token-name" class="block text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('developer.tokens.name') }}
        </label>
        <input
          id="personal-token-name"
          v-model="tokenName"
          type="text"
          maxlength="80"
          required
          autocomplete="off"
          :placeholder="t('developer.tokens.namePlaceholder')"
          :disabled="saving"
          class="developer-field block h-10 w-full rounded-xl px-3.5 text-sm text-[var(--md-sys-color-on-surface)] outline-none transition disabled:cursor-not-allowed disabled:opacity-60"
        >
      </div>

      <div class="w-full space-y-1.5 sm:w-40">
        <span class="block text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('developer.tokens.expiry') }}
        </span>
        <UMdSelect
          v-model="expiryValue"
          :options="expirySelectOptions"
          :aria-label="t('developer.tokens.expiry')"
          :disabled="saving"
          variant="outlined"
          size="sm"
          test-id="personal-token-expiry"
        />
      </div>

      <md-filled-button class="shrink-0" type="submit" :disabled="saving || !tokenName.trim()">
        {{ t('developer.tokens.issue') }}
      </md-filled-button>
    </form>

    <div
      v-if="issuedToken"
      data-testid="personal-token-secret"
      class="space-y-3 rounded-2xl bg-[var(--md-sys-color-secondary-container)]/75 p-4 text-[var(--md-sys-color-on-secondary-container)] sm:p-5"
      aria-live="polite"
    >
      <div class="flex items-start gap-2.5">
        <UIcon name="i-lucide-key-round" class="mt-0.5 size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
        <strong class="text-sm font-semibold leading-relaxed">{{ t('developer.tokens.saveToken') }}</strong>
      </div>

      <div class="rounded-xl bg-[var(--md-sys-color-surface-container-lowest)] p-3 ring-1 ring-[var(--md-sys-color-outline-variant)]/40 dark:bg-[var(--md-sys-color-surface-container-high)]">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">{{ issuedToken.name }}</span>
          <button
            type="button"
            class="inline-flex size-7 items-center justify-center rounded-full text-[var(--md-sys-color-on-surface-variant)] transition hover:bg-black/5 hover:text-[var(--md-sys-color-primary)] dark:hover:bg-white/10"
            :aria-label="t('developer.tokens.copyToken')"
            :title="t('developer.tokens.copyToken')"
            @click="copyText(issuedToken.token)"
          >
            <UIcon name="i-lucide-copy" class="size-3.5" />
          </button>
        </div>
        <code class="mt-1 block break-all font-mono text-xs font-medium text-[var(--md-sys-color-on-surface)] select-all">{{ issuedToken.token }}</code>
      </div>

      <div class="flex justify-end">
        <md-filled-tonal-button @click="issuedToken = null">{{ t('developer.dismiss') }}</md-filled-tonal-button>
      </div>
    </div>

    <p
      v-if="saveError && !revokingToken"
      role="alert"
      class="rounded-xl bg-[var(--md-sys-color-error-container)] px-4 py-2.5 text-sm text-[var(--md-sys-color-on-error-container)]"
    >
      {{ saveError }}
    </p>

    <LoadErrorState v-if="loadError" compact :message="loadError" :pending="loading" @retry="load" />

    <div v-if="loading && !tokens.length" class="space-y-3" role="status" :aria-label="t('common.loading')">
      <div v-for="placeholder in 2" :key="placeholder" class="ef-shimmer h-20 w-full rounded-[var(--md-sys-shape-large)]" />
    </div>
    <EmptyState
      v-else-if="!tokens.length && !loadError"
      plain
      icon="i-lucide-key-round"
      :message="t('developer.tokens.empty')"
    />

    <ul v-if="tokens.length" class="space-y-3">
      <li
        v-for="item in tokens"
        :key="item.id"
        class="ef-account-subcard flex flex-wrap items-center justify-between gap-4 p-4"
      >
        <div class="flex min-w-0 items-center gap-3.5">
          <span class="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]">
            <UIcon name="i-lucide-key-round" class="size-5" />
          </span>
          <div class="min-w-0 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <strong class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ item.name }}</strong>
              <code class="rounded-md bg-[var(--md-sys-color-surface-container-lowest)] px-2 py-0.5 font-mono text-xs text-[var(--md-sys-color-on-surface-variant)] ring-1 ring-[var(--md-sys-color-outline-variant)]/45 dark:bg-[var(--md-sys-color-surface-container-high)]">{{ item.tokenPrefix }}…</code>
            </div>
            <div class="flex flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
              <span v-if="formatDate(item.createdAt)">{{ t('developer.tokens.createdAt', { date: formatDate(item.createdAt) }) }}</span>
              <span v-if="formatDate(item.expiresAt)">{{ t('developer.tokens.expiresAt', { date: formatDate(item.expiresAt) }) }}</span>
              <span>{{ item.lastUsedAt ? t('developer.tokens.lastUsedAt', { date: formatDate(item.lastUsedAt) }) : t('developer.tokens.neverUsed') }}</span>
            </div>
          </div>
        </div>

        <md-text-button
          class="developer-danger-btn ml-auto"
          :disabled="saving"
          @click="revokingToken = item"
        >
          {{ t('developer.tokens.revoke') }}
        </md-text-button>
      </li>
    </ul>

    <ConfirmDialog
      :open="!!revokingToken"
      :submitting="saving"
      tone="danger"
      :message="revokingToken ? t('developer.tokens.revokeConfirm', { name: revokingToken.name }) : ''"
      @confirm="confirmRevoke"
      @close="revokingToken = null"
    >
      <p v-if="saveError" role="alert" class="mt-2 text-xs text-[var(--md-sys-color-error)]">{{ saveError }}</p>
    </ConfirmDialog>
  </div>
</template>

<style scoped>
.developer-field {
  border: 1px solid var(--md-sys-color-outline-variant);
  background-color: var(--md-sys-color-surface-container-lowest);
}
.developer-field:focus {
  border-color: var(--md-sys-color-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--md-sys-color-primary) 16%, transparent);
}
.developer-danger-btn {
  --md-text-button-label-text-color: var(--md-sys-color-error);
  --md-text-button-hover-label-text-color: var(--md-sys-color-error);
  --md-text-button-focus-label-text-color: var(--md-sys-color-error);
  --md-text-button-pressed-label-text-color: var(--md-sys-color-error);
  --md-text-button-hover-state-layer-color: var(--md-sys-color-error);
  --md-text-button-pressed-state-layer-color: var(--md-sys-color-error);
}
</style>
