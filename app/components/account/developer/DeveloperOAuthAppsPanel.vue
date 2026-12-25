<script setup lang="ts">
/**
 * OAuth 2.0 应用注册与管理面板：支持机密客户端与公开客户端（PKCE）、多回调地址白名单配置及密钥轮换。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useDeveloperApplications } from '../../../composables/account/useDeveloperApplications'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useFeedback } from '../../../composables/ui/useFeedback'
import ConfirmDialog from '../../ui/ConfirmDialog.vue'
import EmptyState from '../../ui/EmptyState.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import UMdSelect, { type UMdSelectOption } from '../../ui/UMdSelect.vue'
import type { DeveloperApplication } from '../../../features/user/api/developerApplications'

const { t, locale } = useI18n()
const feedback = useFeedback()
const { applications, credential, loading, saving, loadError, saveError, load, save } = useDeveloperApplications()

const name = ref('')
const confidential = ref(true)
const clientTypeValue = computed({
  get: () => (confidential.value ? 'confidential' : 'public'),
  set: (val: string) => { confidential.value = val === 'confidential' }
})
const clientTypeOptions = computed<UMdSelectOption[]>(() => [
  { value: 'confidential', label: t('developer.confidentialClient') },
  { value: 'public', label: t('developer.publicClient') }
])
const redirectUrisText = ref('')
const editingId = ref<string | null>(null)
const editName = ref('')
const editRedirectUrisText = ref('')
const confirmation = ref<{ kind: 'rotate' | 'delete', application: DeveloperApplication } | null>(null)

const authSession = useAuthSession()

watch(() => authSession.currentUser.value?.id, (nextId, prevId) => {
  if (nextId === prevId) return
  name.value = ''
  confidential.value = true
  redirectUrisText.value = ''
  editingId.value = null
  confirmation.value = null
}, { flush: 'sync' })

function parseRedirectUris(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
}

async function register() {
  const trimmedName = name.value.trim()
  const uris = parseRedirectUris(redirectUrisText.value)
  if (!trimmedName || !uris.length) return
  if (await save({ kind: 'register', name: trimmedName, confidential: confidential.value, redirectUris: uris })) {
    name.value = ''
    redirectUrisText.value = ''
  }
}

function startEdit(app: DeveloperApplication) {
  editingId.value = app.clientId
  editName.value = app.name
  editRedirectUrisText.value = (app.redirectUris ?? []).join('\n')
}

function cancelEdit() {
  editingId.value = null
  editName.value = ''
  editRedirectUrisText.value = ''
}

async function submitEdit(clientId: string) {
  const trimmedName = editName.value.trim()
  const uris = parseRedirectUris(editRedirectUrisText.value)
  if (!trimmedName || !uris.length) return
  if (await save({ kind: 'update', id: clientId, name: trimmedName, redirectUris: uris })) {
    cancelEdit()
  }
}

async function confirm() {
  const action = confirmation.value
  if (action && await save({ kind: action.kind, id: action.application.clientId })) {
    confirmation.value = null
  }
}

function formatDate(iso: string): string {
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
    // 剪贴板权限受限时保留代码块 select-all 供手动复制
  }
}
</script>

<template>
  <div class="space-y-4">
    <form
      data-testid="oauth-application-form"
      class="ef-account-subcard space-y-3.5 p-4"
      @submit.prevent="register"
    >
      <div class="grid gap-3.5 sm:grid-cols-2">
        <div class="min-w-0 space-y-1.5">
          <label for="developer-app-name" class="block text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('developer.name') }}
          </label>
          <input
            id="developer-app-name"
            v-model="name"
            type="text"
            maxlength="80"
            required
            autocomplete="off"
            :placeholder="t('developer.namePlaceholder')"
            :disabled="saving"
            class="developer-field block h-10 w-full rounded-xl px-3.5 text-sm text-[var(--md-sys-color-on-surface)] outline-none transition disabled:cursor-not-allowed disabled:opacity-60"
          >
        </div>

        <div class="min-w-0 space-y-1.5">
          <span class="block text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('developer.clientType') }}
          </span>
          <UMdSelect
            v-model="clientTypeValue"
            :options="clientTypeOptions"
            :aria-label="t('developer.clientType')"
            :disabled="saving"
            variant="outlined"
            size="sm"
            test-id="developer-app-type"
          />
        </div>
      </div>

      <div class="space-y-1.5">
        <label for="developer-app-redirects" class="block text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('developer.redirectUris') }}
        </label>
        <textarea
          id="developer-app-redirects"
          v-model="redirectUrisText"
          rows="2"
          required
          :placeholder="t('developer.redirectUrisPlaceholder')"
          :disabled="saving"
          class="developer-field block w-full rounded-xl px-3.5 py-2.5 font-mono text-xs leading-relaxed text-[var(--md-sys-color-on-surface)] outline-none transition disabled:cursor-not-allowed disabled:opacity-60"
        />
        <p class="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('developer.redirectUrisHint') }}
        </p>
      </div>

      <div class="flex justify-end">
        <md-filled-button
          type="submit"
          :disabled="saving || !name.trim() || !parseRedirectUris(redirectUrisText).length"
        >
          {{ t('developer.register') }}
        </md-filled-button>
      </div>
    </form>

    <div
      v-if="credential"
      data-testid="application-credential"
      class="space-y-3 rounded-2xl bg-[var(--md-sys-color-secondary-container)]/75 p-4 text-[var(--md-sys-color-on-secondary-container)] sm:p-5"
      aria-live="polite"
    >
      <div class="flex items-start gap-2.5">
        <UIcon name="i-lucide-key-round" class="mt-0.5 size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
        <strong class="text-sm font-semibold leading-relaxed">
          {{ credential.clientSecret ? t('developer.saveSecret') : t('developer.publicClientNotice') }}
        </strong>
      </div>

      <div class="grid gap-2.5" :class="credential.clientSecret ? 'sm:grid-cols-2' : 'sm:grid-cols-1'">
        <div class="rounded-xl bg-[var(--md-sys-color-surface-container-lowest)] p-3 ring-1 ring-[var(--md-sys-color-outline-variant)]/40 dark:bg-[var(--md-sys-color-surface-container-high)]">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">Client ID</span>
            <button
              type="button"
              class="inline-flex size-7 items-center justify-center rounded-full text-[var(--md-sys-color-on-surface-variant)] transition hover:bg-black/5 hover:text-[var(--md-sys-color-primary)] dark:hover:bg-white/10"
              :aria-label="t('developer.copyClientId')"
              :title="t('developer.copyClientId')"
              @click="copyText(credential.clientId)"
            >
              <UIcon name="i-lucide-copy" class="size-3.5" />
            </button>
          </div>
          <code class="mt-1 block break-all font-mono text-xs font-medium text-[var(--md-sys-color-on-surface)] select-all">{{ credential.clientId }}</code>
        </div>

        <div
          v-if="credential.clientSecret"
          class="rounded-xl bg-[var(--md-sys-color-surface-container-lowest)] p-3 ring-1 ring-[var(--md-sys-color-outline-variant)]/40 dark:bg-[var(--md-sys-color-surface-container-high)]"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">Client Secret</span>
            <button
              type="button"
              class="inline-flex size-7 items-center justify-center rounded-full text-[var(--md-sys-color-on-surface-variant)] transition hover:bg-black/5 hover:text-[var(--md-sys-color-primary)] dark:hover:bg-white/10"
              :aria-label="t('developer.copyClientSecret')"
              :title="t('developer.copyClientSecret')"
              @click="copyText(credential.clientSecret)"
            >
              <UIcon name="i-lucide-copy" class="size-3.5" />
            </button>
          </div>
          <code class="mt-1 block break-all font-mono text-xs font-medium text-[var(--md-sys-color-on-surface)] select-all">{{ credential.clientSecret }}</code>
        </div>
      </div>

      <div class="flex justify-end">
        <md-filled-tonal-button @click="credential = null">{{ t('developer.dismiss') }}</md-filled-tonal-button>
      </div>
    </div>

    <p
      v-if="saveError && !confirmation"
      role="alert"
      class="rounded-xl bg-[var(--md-sys-color-error-container)] px-4 py-2.5 text-sm text-[var(--md-sys-color-on-error-container)]"
    >
      {{ saveError }}
    </p>

    <LoadErrorState v-if="loadError" compact :message="loadError" :pending="loading" @retry="load" />

    <div v-if="loading && !applications.length" class="space-y-3" role="status" :aria-label="t('common.loading')">
      <div v-for="placeholder in 2" :key="placeholder" class="ef-shimmer h-24 w-full rounded-[var(--md-sys-shape-large)]" />
    </div>
    <EmptyState
      v-else-if="!applications.length && !loadError"
      plain
      icon="i-lucide-terminal"
      :message="t('developer.empty')"
    />

    <ul v-if="applications.length" class="space-y-3">
      <li
        v-for="app in applications"
        :key="app.clientId"
        class="ef-account-subcard space-y-3 p-4"
      >
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="flex min-w-0 items-start gap-3.5">
            <span class="mt-0.5 grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]">
              <UIcon name="i-lucide-terminal" class="size-5" />
            </span>
            <div class="min-w-0 space-y-1.5">
              <div class="flex flex-wrap items-center gap-2">
                <strong class="truncate text-sm leading-5 font-semibold text-[var(--md-sys-color-on-surface)]">{{ app.name }}</strong>
                <span class="rounded-full bg-[var(--md-sys-color-secondary-container)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--md-sys-color-on-secondary-container)]">
                  {{ app.confidential ? t('developer.confidentialBadge') : t('developer.publicBadge') }}
                </span>
                <span v-if="formatDate(app.createdAt)" class="text-xs leading-5 tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('developer.createdAt', { date: formatDate(app.createdAt) }) }}
                </span>
              </div>

              <div class="flex items-center gap-1.5">
                <code class="break-all rounded-md bg-[var(--md-sys-color-surface-container-lowest)] px-2 py-0.5 font-mono text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)] ring-1 ring-[var(--md-sys-color-outline-variant)]/45 select-all dark:bg-[var(--md-sys-color-surface-container-high)]">{{ app.clientId }}</code>
                <button
                  type="button"
                  class="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[var(--md-sys-color-on-surface-variant)] transition hover:bg-black/5 hover:text-[var(--md-sys-color-primary)] dark:hover:bg-white/10"
                  :aria-label="t('developer.copyClientId')"
                  :title="t('developer.copyClientId')"
                  @click="copyText(app.clientId)"
                >
                  <UIcon name="i-lucide-copy" class="size-3.5" />
                </button>
              </div>

              <div v-if="app.redirectUris?.length && editingId !== app.clientId" class="flex flex-wrap gap-1.5 pt-0.5">
                <span
                  v-for="uri in app.redirectUris"
                  :key="uri"
                  class="max-w-full truncate rounded-lg bg-[var(--md-sys-color-surface-container)] px-2 py-0.5 font-mono text-[11px] text-[var(--md-sys-color-on-surface-variant)]"
                >
                  {{ uri }}
                </span>
              </div>
            </div>
          </div>

          <div class="ml-auto flex flex-wrap items-center gap-1.5">
            <md-text-button v-if="editingId !== app.clientId" :disabled="saving" @click="startEdit(app)">
              {{ t('developer.edit') }}
            </md-text-button>
            <md-text-button
              v-if="app.confidential"
              :disabled="saving"
              @click="confirmation = { kind: 'rotate', application: app }"
            >
              {{ t('developer.rotate') }}
            </md-text-button>
            <md-text-button
              class="developer-danger-btn"
              :disabled="saving"
              @click="confirmation = { kind: 'delete', application: app }"
            >
              {{ t('developer.remove') }}
            </md-text-button>
          </div>
        </div>

        <form
          v-if="editingId === app.clientId"
          class="space-y-3 border-t border-[var(--md-sys-color-outline-variant)]/50 pt-3"
          @submit.prevent="submitEdit(app.clientId)"
        >
          <div class="space-y-1.5">
            <label :for="`edit-name-${app.clientId}`" class="block text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('developer.name') }}
            </label>
            <input
              :id="`edit-name-${app.clientId}`"
              v-model="editName"
              type="text"
              maxlength="80"
              required
              :disabled="saving"
              class="developer-field block h-10 w-full rounded-xl px-3.5 text-sm text-[var(--md-sys-color-on-surface)] outline-none transition"
            >
          </div>

          <div class="space-y-1.5">
            <label :for="`edit-redirects-${app.clientId}`" class="block text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('developer.redirectUris') }}
            </label>
            <textarea
              :id="`edit-redirects-${app.clientId}`"
              v-model="editRedirectUrisText"
              rows="2"
              required
              :disabled="saving"
              class="developer-field block w-full rounded-xl px-3.5 py-2 font-mono text-xs leading-relaxed text-[var(--md-sys-color-on-surface)] outline-none transition"
            />
          </div>

          <div class="flex justify-end gap-2">
            <md-text-button type="button" :disabled="saving" @click="cancelEdit">
              {{ t('developer.cancelEdit') }}
            </md-text-button>
            <md-filled-tonal-button
              type="submit"
              :disabled="saving || !editName.trim() || !parseRedirectUris(editRedirectUrisText).length"
            >
              {{ t('developer.saveChanges') }}
            </md-filled-tonal-button>
          </div>
        </form>
      </li>
    </ul>

    <ConfirmDialog
      :open="!!confirmation"
      :submitting="saving"
      :tone="confirmation?.kind === 'delete' ? 'danger' : 'primary'"
      :message="confirmation ? t(confirmation.kind === 'rotate' ? 'developer.rotateConfirm' : 'developer.deleteConfirm', { name: confirmation.application.name }) : ''"
      @confirm="confirm"
      @close="confirmation = null"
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
