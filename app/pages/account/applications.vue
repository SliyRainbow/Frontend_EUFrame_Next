<script setup lang="ts">
/**
 * 开发者应用管理：为服务端接入方签发 OAuth Client Credentials 凭据。
 *
 * AccountShell 由父路由 /account 提供；密钥仅在首次注册或轮换响应中回显一次，关闭后不再驻留。
 */
import { ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useDeveloperApplications } from '../../composables/account/useDeveloperApplications'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSeo } from '../../composables/ui/useSeo'
import ConfirmDialog from '../../components/ui/ConfirmDialog.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import type { DeveloperApplication } from '../../features/developer/api/applications'

const { t, locale } = useI18n()
const feedback = useFeedback()
const { applications, credential, loading, saving, loadError, saveError, load, save } = useDeveloperApplications()
const name = ref('')
const confirmation = ref<{ kind: 'rotate' | 'delete'; application: DeveloperApplication } | null>(null)

useSeo({ title: () => t('developer.title'), robots: 'noindex,nofollow' })

watch(useAuthSession().sessionKey, () => {
  name.value = ''
  confirmation.value = null
}, { flush: 'sync' })

async function register() {
  if (name.value.trim() && await save({ kind: 'register', name: name.value.trim() })) {
    name.value = ''
  }
}

async function confirm() {
  const action = confirmation.value
  if (action && await save({ kind: action.kind, id: action.application.clientId })) {
    confirmation.value = null
  }
}

function formatCreatedDate(iso: string): string {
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
    // 浏览器剪贴板受限时保留代码块 select-all 供手动复制
  }
}
</script>

<template>
  <section data-testid="account-applications-page" class="ef-account-panel space-y-5 p-5 sm:p-6">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="sr-only">{{ t('developer.title') }}</h1>
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('developer.description') }}
      </p>
      <a
        href="/api/v1/openapi.json"
        class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[var(--ef-content-card-surface)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-primary)] transition hover:bg-[var(--md-sys-color-secondary-container)] hover:text-[var(--md-sys-color-on-secondary-container)]"
      >
        <UIcon name="i-lucide-file-json" class="size-3.5" />
        <span>{{ t('developer.spec') }}</span>
      </a>
    </header>

    <form class="ef-account-subcard flex flex-col gap-3 p-4 sm:flex-row sm:items-end" @submit.prevent="register">
      <div class="min-w-0 flex-1 space-y-1.5">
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
          :disabled="saving || loading"
          class="developer-name-input block h-10 w-full rounded-xl px-3.5 text-sm text-[var(--md-sys-color-on-surface)] outline-none transition disabled:cursor-not-allowed disabled:opacity-60"
        >
      </div>
      <md-filled-button class="shrink-0" type="submit" :disabled="saving || !name.trim() || undefined">
        {{ t('developer.register') }}
      </md-filled-button>
    </form>

    <div
      v-if="credential"
      data-testid="application-credential"
      class="space-y-3 rounded-2xl bg-[var(--md-sys-color-secondary-container)]/75 p-4 text-[var(--md-sys-color-on-secondary-container)] sm:p-5"
      aria-live="polite"
    >
      <div class="flex items-start gap-2.5">
        <UIcon name="i-lucide-key-round" class="mt-0.5 size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
        <strong class="text-sm font-semibold leading-relaxed">{{ t('developer.saveSecret') }}</strong>
      </div>

      <div class="grid gap-2.5 sm:grid-cols-2">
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

        <div class="rounded-xl bg-[var(--md-sys-color-surface-container-lowest)] p-3 ring-1 ring-[var(--md-sys-color-outline-variant)]/40 dark:bg-[var(--md-sys-color-surface-container-high)]">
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
      <div v-for="placeholder in 2" :key="placeholder" class="ef-shimmer h-20 w-full rounded-[var(--md-sys-shape-large)]" />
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
        class="ef-account-subcard flex flex-wrap items-center justify-between gap-4 p-4"
      >
        <div class="flex min-w-0 items-center gap-3.5">
          <span class="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]">
            <UIcon name="i-lucide-terminal" class="size-5" />
          </span>
          <div class="min-w-0 space-y-1.5">
            <div class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <strong class="truncate text-sm leading-5 font-semibold text-[var(--md-sys-color-on-surface)]">{{ app.name }}</strong>
              <span v-if="formatCreatedDate(app.createdAt)" class="text-xs leading-5 tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('developer.createdAt', { date: formatCreatedDate(app.createdAt) }) }}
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
          </div>
        </div>

        <div class="ml-auto flex flex-wrap items-center gap-1.5">
          <md-text-button :disabled="saving || undefined" @click="confirmation = { kind: 'rotate', application: app }">
            {{ t('developer.rotate') }}
          </md-text-button>
          <md-text-button
            class="developer-danger-btn"
            :disabled="saving || undefined"
            @click="confirmation = { kind: 'delete', application: app }"
          >
            {{ t('developer.remove') }}
          </md-text-button>
        </div>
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
  </section>
</template>

<style scoped>
.developer-name-input {
  border: 1px solid var(--md-sys-color-outline-variant);
  background-color: var(--md-sys-color-surface-container-lowest);
}
.developer-name-input:focus {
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
