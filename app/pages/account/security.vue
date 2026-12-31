<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { definePageMeta } from '#imports'
import AccountEmailDialog from '../../components/account/AccountEmailDialog.vue'
import AuthFieldShell from '../../components/auth/AuthFieldShell.vue'
import ConfirmDialog from '../../components/ui/ConfirmDialog.vue'
import FormErrorAlert from '../../components/ui/FormErrorAlert.vue'
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import ModalDialog from '../../components/ui/ModalDialog.vue'
import { useAccountSecurityPage } from '../../composables/account/useAccountSecurityPage'
import { useActiveSessions } from '../../composables/account/useActiveSessions'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'
import type { SessionClientChannel } from '../../features/user/api/authSessions'
import { formatBusinessDateTime } from '../../utils/dateTime'

definePageMeta({})

// 换邮箱要发验证码：站点没配好邮件时按钮不可用，并说明原因
const siteSettings = useSiteSettings()
const mailAvailable = computed(() => siteSettings.settings.value.registration.mailAvailable)
const emailDialogOpen = ref(false)
const { pending: profilePending, refresh: refreshProfile } = useCurrentUserProfile()
const profileLoading = computed(() => !profile.value && profilePending.value)

async function onEmailChanged() {
  emailDialogOpen.value = false
  await refreshProfile()
}

const {
  t,
  locale,
  profile,
  showPwdForm,
  form,
  submitting,
  errorMsg,
  errorSequence,
  successMsg,
  newPasswordError,
  passwordError,
  canSubmit,
  security,
  securityChecks,
  riskTagClass,
  riskRingColor,
  riskIcon,
  riskLabel,
  firstMissingKind,
  firstMissingActionKey,
  maskedEmail,
  maskedPhone,
  openPwdForm,
  cancelPwdForm,
  onSubmit
} = useAccountSecurityPage()

const {
  sortedSessions,
  otherSessionsCount,
  hasOtherSessions,
  loading: sessionsLoading,
  loadError: sessionsLoadError,
  revokingId,
  revokingOthers,
  actionBusy: sessionsActionBusy,
  actionError: sessionsActionError,
  actionSuccess: sessionsActionSuccess,
  load: loadSessions,
  revokeSession,
  revokeOtherSessions
} = useActiveSessions()

const passwordAlertId = `account-password-error-${useId()}`
const activePasswordError = computed(() => passwordError.value || errorMsg.value || '')
const passwordErrorTarget = computed<'new' | 'confirm' | 'api' | null>(() => {
  if (newPasswordError.value) return 'new'
  if (passwordError.value) return 'confirm'
  if (errorMsg.value) return 'api'
  return null
})
const oldPasswordInvalid = computed(() => passwordErrorTarget.value === 'api')
const newPasswordInvalid = computed(() => passwordErrorTarget.value === 'new' || passwordErrorTarget.value === 'api')
const confirmPasswordInvalid = computed(() => passwordErrorTarget.value === 'confirm' || passwordErrorTarget.value === 'api')

const confirmRevokeOthersOpen = ref(false)

function sessionChannelLabel(channel: SessionClientChannel) {
  return channel === 'NATIVE'
    ? t('account.security.sessions.channelNative')
    : t('account.security.sessions.channelWeb')
}

function sessionChannelIcon(channel: SessionClientChannel) {
  return channel === 'NATIVE' ? 'i-lucide-smartphone' : 'i-lucide-monitor'
}

function formatSessionTime(iso: string) {
  return formatBusinessDateTime(iso, locale.value)
}

async function onConfirmRevokeOthers() {
  const ok = await revokeOtherSessions()
  if (ok) confirmRevokeOthersOpen.value = false
}

const RING_RADIUS = 33
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS
const ringDashOffset = computed(() =>
  RING_CIRCUMFERENCE * (1 - Math.min(100, Math.max(0, security.value.score)) / 100)
)

const heroActionEnabled = computed(() => {
  if (firstMissingKind.value === 'email') return mailAvailable.value
  if (firstMissingKind.value === 'password') return true
  return false
})

function triggerHeroAction() {
  if (firstMissingKind.value === 'email' && mailAvailable.value) {
    emailDialogOpen.value = true
  } else if (firstMissingKind.value === 'password') {
    openPwdForm()
  }
}
</script>

<template>
  <section data-testid="account-security" class="space-y-4">
    <!-- 顶部 MD3 安全体检概览卡 -->
    <article
      data-testid="account-security-hero"
      class="ef-account-panel flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
    >
      <div v-if="profileLoading" data-testid="account-security-skeleton" aria-hidden="true" class="flex min-w-0 flex-1 items-center gap-4 sm:gap-5">
        <div class="ef-shimmer size-20 shrink-0 rounded-full" />
        <div class="min-w-0 flex-1 space-y-2.5">
          <div class="flex items-center gap-2">
            <div class="ef-shimmer h-5 w-28 rounded-full" />
            <div class="ef-shimmer h-6 w-16 rounded-full" />
          </div>
          <div class="ef-shimmer h-4 w-64 max-w-full rounded-full" />
          <div class="flex flex-wrap items-center gap-2 pt-0.5">
            <div v-for="chip in 2" :key="chip" class="ef-shimmer h-6 w-16 rounded-full" />
          </div>
        </div>
      </div>

      <template v-else>
        <div class="flex min-w-0 items-center gap-4 sm:gap-5">
          <!-- MD3 环形进度评分 -->
          <div class="relative grid size-20 shrink-0 place-items-center">
            <svg
              class="size-20 -rotate-90"
              viewBox="0 0 80 80"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <circle
                cx="40"
                cy="40"
                :r="RING_RADIUS"
                fill="var(--ef-content-card-surface)"
                stroke="var(--md-sys-color-surface-container-highest)"
                stroke-width="6"
              />
              <circle
                cx="40"
                cy="40"
                :r="RING_RADIUS"
                fill="none"
                :stroke="riskRingColor"
                stroke-width="6"
                stroke-linecap="round"
                :stroke-dasharray="RING_CIRCUMFERENCE"
                :stroke-dashoffset="ringDashOffset"
                class="transition-[stroke-dashoffset,stroke] duration-300"
              />
            </svg>
            <span class="absolute text-2xl font-extrabold tracking-tight tabular-nums text-[var(--md-sys-color-on-surface)]">
              {{ security.score }}
            </span>
          </div>

          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">
                {{ t('account.security.hero.heading') }}
              </h2>
              <span
                :class="[
                  'inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold',
                  riskTagClass
                ]"
              >
                <UIcon :name="riskIcon" class="size-3.5" />
                <span>{{ riskLabel }}</span>
              </span>
            </div>

            <p class="mt-1.5 text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
              <template v-if="firstMissingActionKey">
                <span>{{ t('account.security.hero.prompt') }}</span>
                <span class="font-semibold text-[var(--md-sys-color-on-surface)]">{{ t(firstMissingActionKey) }}</span>
              </template>
              <template v-else>
                <span>{{ t('account.security.hero.allDone') }}</span>
              </template>
            </p>

            <!-- 安全项完成度胶囊组 -->
            <ul class="mt-3 flex flex-wrap items-center gap-2" :aria-label="t('account.security.hero.checklistLabel')">
              <li
                v-for="item in securityChecks"
                :key="item.key"
                :class="[
                  'inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-medium',
                  item.done
                    ? 'bg-[var(--md-sys-color-secondary-container)]/80 text-[var(--md-sys-color-on-secondary-container)]'
                    : 'bg-[var(--ef-content-card-surface)] text-[var(--md-sys-color-on-surface-variant)]'
                ]"
              >
                <UIcon
                  :name="item.done ? 'i-lucide-check' : 'i-lucide-circle-dashed'"
                  :class="['size-3.5', item.done ? 'text-[var(--md-sys-color-primary)]' : 'opacity-65']"
                />
                <span>{{ t(item.labelKey) }}</span>
              </li>
            </ul>
          </div>
        </div>

        <div v-if="firstMissingActionKey && heroActionEnabled" class="shrink-0 sm:self-center">
          <button
            type="button"
            class="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-primary)] px-4 text-xs font-semibold text-[var(--md-sys-color-on-primary)] transition hover:opacity-90"
            @click="triggerHeroAction"
          >
            <span>{{ t(firstMissingActionKey) }}</span>
            <UIcon name="i-lucide-arrow-right" class="size-3.5" />
          </button>
        </div>
      </template>
    </article>

    <!-- 账号设置 -->
    <article class="ef-account-panel p-5 sm:p-6">
      <h2 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">
        {{ t('account.security.settings.title') }}
      </h2>

      <ul class="mt-4 space-y-3">
        <!-- 密码 -->
        <li class="ef-account-subcard flex items-center justify-between gap-3 px-4 py-3.5">
          <div class="flex min-w-0 items-center gap-3">
            <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--md-sys-color-primary-container)]/65 text-[var(--md-sys-color-primary)]">
              <UIcon name="i-lucide-key-round" class="size-5" />
            </span>
            <div class="min-w-0">
              <p class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                {{ t('account.security.settings.password.label') }}
              </p>
              <p class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('account.security.settings.password.desc') }}
              </p>
            </div>
          </div>
          <button
            type="button"
            class="inline-flex h-8 shrink-0 items-center rounded-full bg-[var(--md-sys-color-secondary-container)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)] transition hover:bg-[var(--md-sys-color-primary-container)] hover:text-[var(--md-sys-color-on-primary-container)]"
            @click="openPwdForm"
          >
            {{ t('account.security.settings.password.action') }}
          </button>
        </li>

        <!-- 邮箱 -->
        <li class="ef-account-subcard flex items-center justify-between gap-3 px-4 py-3.5">
          <div class="flex min-w-0 items-center gap-3">
            <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--md-sys-color-primary-container)]/65 text-[var(--md-sys-color-primary)]">
              <UIcon name="i-lucide-mail" class="size-5" />
            </span>
            <div class="min-w-0">
              <p class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                {{ t('account.security.settings.email.label') }}
              </p>
              <div v-if="profileLoading" class="ef-shimmer mt-1 h-3.5 w-36 rounded-full" aria-hidden="true" />
              <p v-else class="mt-0.5 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ profile?.email ? maskedEmail(profile.email) : t('account.security.settings.email.empty') }}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="account-security-email-action"
            :disabled="!mailAvailable"
            :title="mailAvailable ? undefined : t('account.security.settings.email.unavailable')"
            class="inline-flex h-8 shrink-0 items-center rounded-full bg-[var(--md-sys-color-secondary-container)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)] transition hover:bg-[var(--md-sys-color-primary-container)] hover:text-[var(--md-sys-color-on-primary-container)] disabled:cursor-not-allowed disabled:opacity-45"
            @click="emailDialogOpen = true"
          >
            {{ profile?.email ? t('account.security.settings.email.action') : t('account.security.settings.email.bind') }}
          </button>
        </li>

        <!-- 手机（即将开放，中性展示，不计入安全告警） -->
        <li data-testid="account-security-phone-row" class="ef-account-subcard flex items-center justify-between gap-3 px-4 py-3.5">
          <div class="flex min-w-0 items-center gap-3">
            <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--md-sys-color-surface-container-highest)]/70 text-[var(--md-sys-color-on-surface-variant)]">
              <UIcon name="i-lucide-smartphone" class="size-5" />
            </span>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <p class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                  {{ t('account.security.settings.phone.label') }}
                </p>
                <span class="inline-flex h-5 items-center rounded-full bg-[var(--md-sys-color-surface-container-highest)]/80 px-2 text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('account.security.comingSoon') }}
                </span>
              </div>
              <div v-if="profileLoading" class="ef-shimmer mt-1 h-3.5 w-32 rounded-full" aria-hidden="true" />
              <p v-else class="mt-0.5 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ profile?.phone ? maskedPhone(profile.phone) : t('account.security.comingSoonHint') }}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled
            :title="t('account.security.comingSoon')"
            class="inline-flex h-8 shrink-0 cursor-not-allowed items-center rounded-full bg-[var(--md-sys-color-surface-container-highest)]/70 px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] opacity-60"
          >
            {{ t('account.security.comingSoon') }}
          </button>
        </li>
      </ul>

      <p
        v-if="successMsg && !showPwdForm"
        class="mt-4 rounded-xl bg-[var(--md-sys-color-primary-container)]/60 px-3.5 py-2.5 text-sm text-[var(--md-sys-color-on-primary-container)]"
      >
        {{ successMsg }}
      </p>
    </article>

    <!-- 活跃登录会话管理 -->
    <article data-testid="account-security-sessions" class="ef-account-panel p-5 sm:p-6">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div class="min-w-0">
          <h2 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">
            {{ t('account.security.sessions.title') }}
          </h2>
          <p class="mt-1 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('account.security.sessions.subtitle') }}
          </p>
        </div>
        <div class="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="sessions-refresh-btn"
            :disabled="sessionsLoading || sessionsActionBusy"
            class="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-surface-container-highest)]/80 px-3 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] transition hover:bg-[var(--md-sys-color-secondary-container)] hover:text-[var(--md-sys-color-on-secondary-container)] disabled:cursor-not-allowed disabled:opacity-50"
            @click="loadSessions"
          >
            <UIcon name="i-lucide-refresh-cw" class="size-3.5" />
            <span>{{ t('account.security.sessions.refresh') }}</span>
          </button>
          <button
            v-if="hasOtherSessions"
            type="button"
            data-testid="sessions-revoke-others"
            :disabled="sessionsLoading || sessionsActionBusy"
            class="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-error-container)]/80 px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-error-container)] transition hover:bg-[var(--md-sys-color-error-container)] disabled:cursor-not-allowed disabled:opacity-50"
            @click="confirmRevokeOthersOpen = true"
          >
            <UIcon name="i-lucide-log-out" class="size-3.5" />
            <span>{{ revokingOthers ? t('account.security.sessions.signingOutOthers') : t('account.security.sessions.signOutOthers') }}</span>
          </button>
        </div>
      </div>

      <p
        v-if="sessionsActionSuccess"
        data-testid="sessions-action-success"
        role="status"
        class="mt-4 rounded-xl bg-[var(--md-sys-color-primary-container)]/60 px-3.5 py-2.5 text-sm text-[var(--md-sys-color-on-primary-container)]"
      >
        {{ sessionsActionSuccess }}
      </p>

      <p
        v-if="sessionsActionError"
        data-testid="sessions-action-error"
        role="alert"
        class="mt-4 rounded-xl bg-[var(--md-sys-color-error-container)]/80 px-3.5 py-2.5 text-sm text-[var(--md-sys-color-on-error-container)]"
      >
        {{ sessionsActionError }}
      </p>

      <div
        v-if="sessionsLoading && sortedSessions.length === 0"
        data-testid="sessions-skeleton"
        aria-hidden="true"
        class="mt-4 space-y-3"
      >
        <div v-for="item in 2" :key="item" class="ef-account-subcard flex items-center justify-between gap-3 px-4 py-3.5">
          <div class="flex min-w-0 items-center gap-3">
            <div class="ef-shimmer size-10 shrink-0 rounded-xl" />
            <div class="min-w-0 space-y-2">
              <div class="ef-shimmer h-4 w-28 rounded-full" />
              <div class="ef-shimmer h-3 w-52 max-w-full rounded-full" />
            </div>
          </div>
          <div class="ef-shimmer h-8 w-16 shrink-0 rounded-full" />
        </div>
      </div>

      <LoadErrorState
        v-else-if="sessionsLoadError"
        class="mt-4"
        compact
        :message="sessionsLoadError"
        :pending="sessionsLoading"
        retry-test-id="sessions-retry-btn"
        @retry="loadSessions"
      />

      <p
        v-else-if="sortedSessions.length === 0"
        data-testid="sessions-empty"
        class="mt-4 text-sm text-[var(--md-sys-color-on-surface-variant)]"
      >
        {{ t('account.security.sessions.empty') }}
      </p>

      <ul v-else class="mt-4 space-y-3">
        <li
          v-for="session in sortedSessions"
          :key="session.id"
          data-testid="active-session-item"
          class="ef-account-subcard flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
        >
          <div class="flex min-w-0 items-center gap-3">
            <span
              :class="[
                'grid size-10 shrink-0 place-items-center rounded-xl',
                session.current
                  ? 'bg-[var(--md-sys-color-primary-container)]/65 text-[var(--md-sys-color-primary)]'
                  : 'bg-[var(--md-sys-color-surface-container-highest)]/70 text-[var(--md-sys-color-on-surface-variant)]'
              ]"
            >
              <UIcon :name="sessionChannelIcon(session.clientChannel)" class="size-5" />
            </span>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <p class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                  {{ sessionChannelLabel(session.clientChannel) }}
                </p>
                <span
                  v-if="session.current"
                  data-testid="session-current-badge"
                  class="inline-flex h-5 items-center rounded-full bg-[var(--md-sys-color-primary-container)] px-2 text-[11px] font-semibold text-[var(--md-sys-color-on-primary-container)]"
                >
                  {{ t('account.security.sessions.currentBadge') }}
                </span>
              </div>
              <p class="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                <span>{{ t('account.security.sessions.issuedAt') }}: {{ formatSessionTime(session.issuedAt) }}</span>
                <span>{{ t('account.security.sessions.expiresAt') }}: {{ formatSessionTime(session.expiresAt) }}</span>
              </p>
            </div>
          </div>

          <button
            v-if="!session.current"
            type="button"
            data-testid="session-revoke-btn"
            :disabled="sessionsActionBusy"
            class="inline-flex h-8 shrink-0 items-center rounded-full bg-[var(--md-sys-color-secondary-container)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)] transition hover:bg-[var(--md-sys-color-error-container)] hover:text-[var(--md-sys-color-on-error-container)] disabled:cursor-not-allowed disabled:opacity-50"
            @click="revokeSession(session.id)"
          >
            {{ revokingId === session.id ? t('account.security.sessions.signingOut') : t('account.security.sessions.signOut') }}
          </button>
        </li>
      </ul>
    </article>

    <!-- 社交账号绑定 -->
    <article class="ef-account-panel p-5 sm:p-6">
      <h2 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">
        {{ t('account.security.social.title') }}
      </h2>

      <ul class="mt-4 space-y-3">
        <li data-testid="account-security-qq-row" class="ef-account-subcard flex items-center justify-between gap-3 px-4 py-3.5">
          <div class="flex min-w-0 items-center gap-3">
            <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--md-sys-color-surface-container-highest)]/70 text-[var(--md-sys-color-on-surface-variant)]">
              <UIcon name="i-lucide-message-circle" class="size-5" />
            </span>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <p class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                  {{ t('account.security.social.qq.label') }}
                </p>
                <span class="inline-flex h-5 items-center rounded-full bg-[var(--md-sys-color-surface-container-highest)]/80 px-2 text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('account.security.comingSoon') }}
                </span>
              </div>
              <p class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ profile?.qqBound ? '' : t('account.security.comingSoonHint') }}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled
            :title="t('account.security.comingSoon')"
            class="inline-flex h-8 shrink-0 cursor-not-allowed items-center rounded-full bg-[var(--md-sys-color-surface-container-highest)]/70 px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] opacity-60"
          >
            {{ t('account.security.comingSoon') }}
          </button>
        </li>
      </ul>
    </article>

    <!-- 修改密码弹窗：与更换邮箱弹窗共用 ModalDialog 与统一输入槽原语 -->
    <ModalDialog
      :open="showPwdForm"
      data-testid="password-dialog"
      icon="i-lucide-key-round"
      :title="t('account.security.password.title')"
      @close="cancelPwdForm"
    >
      <form id="account-password-form" class="ui-dialog-form" @submit.prevent="onSubmit">
        <p class="ui-dialog-lead">
          {{ t('account.security.password.subtitle') }}
        </p>

        <AuthFieldShell
          id="sec-old"
          v-slot="{ id, inputType }"
          variant="dialog"
          icon="i-lucide-lock-keyhole"
          :label="t('account.security.password.old')"
          password-toggle
        >
          <input
            :id="id"
            v-model="form.oldPassword"
            :type="inputType"
            autocomplete="current-password"
            :placeholder="t('account.security.password.old')"
            :aria-invalid="oldPasswordInvalid ? 'true' : undefined"
            :aria-describedby="oldPasswordInvalid ? passwordAlertId : undefined"
            class="ui-dialog-field__input"
          >
        </AuthFieldShell>

        <AuthFieldShell
          id="sec-new"
          v-slot="{ id, inputType }"
          variant="dialog"
          icon="i-lucide-key-round"
          :label="t('account.security.password.new')"
          password-toggle
        >
          <input
            :id="id"
            v-model="form.newPassword"
            :type="inputType"
            autocomplete="new-password"
            minlength="6"
            :placeholder="t('account.security.password.new')"
            :aria-invalid="newPasswordInvalid ? 'true' : undefined"
            :aria-describedby="newPasswordInvalid ? passwordAlertId : undefined"
            class="ui-dialog-field__input"
          >
        </AuthFieldShell>

        <AuthFieldShell
          id="sec-confirm"
          v-slot="{ id, inputType }"
          variant="dialog"
          icon="i-lucide-shield-check"
          :label="t('account.security.password.confirm')"
          password-toggle
        >
          <input
            :id="id"
            v-model="form.confirmPassword"
            :type="inputType"
            autocomplete="new-password"
            minlength="6"
            :placeholder="t('account.security.password.confirm')"
            :aria-invalid="confirmPasswordInvalid ? 'true' : undefined"
            :aria-describedby="confirmPasswordInvalid ? passwordAlertId : undefined"
            class="ui-dialog-field__input"
          >
        </AuthFieldShell>

        <FormErrorAlert
          :id="passwordAlertId"
          :message="activePasswordError"
          :announcement-key="errorSequence"
          variant="dialog"
          test-id="account-password-error"
        />
      </form>

      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="cancelPwdForm">
          {{ t('account.security.password.cancel') }}
        </button>
        <button
          type="submit"
          form="account-password-form"
          :disabled="!canSubmit"
          class="ui-dialog-btn ui-dialog-btn--primary"
        >
          {{ submitting ? t('common.saving') : t('account.security.password.submit') }}
        </button>
      </template>
    </ModalDialog>
    <AccountEmailDialog :open="emailDialogOpen" :current-email="profile?.email" @close="emailDialogOpen = false" @changed="onEmailChanged" />
    <ConfirmDialog
      :open="confirmRevokeOthersOpen"
      :title="t('account.security.sessions.confirmOthersTitle')"
      :message="t('account.security.sessions.confirmOthersMessage', { count: otherSessionsCount })"
      :confirm-label="t('account.security.sessions.confirmOthersAction')"
      :submitting="revokingOthers"
      tone="danger"
      test-id="sessions-revoke-others-dialog"
      confirm-test-id="sessions-revoke-others-confirm"
      @close="confirmRevokeOthersOpen = false"
      @confirm="onConfirmRevokeOthers"
    />
  </section>
</template>
