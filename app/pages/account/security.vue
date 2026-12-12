<script setup lang="ts">
import { computed, ref } from 'vue'
import { definePageMeta } from '#imports'
import AccountEmailDialog from '../../components/account/AccountEmailDialog.vue'
import ModalDialog from '../../components/ui/ModalDialog.vue'
import { useAccountSecurityPage } from '../../composables/account/useAccountSecurityPage'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'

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
  profile,
  showPwdForm,
  form,
  submitting,
  errorMsg,
  successMsg,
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
            <div v-for="chip in 4" :key="chip" class="ef-shimmer h-6 w-16 rounded-full" />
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
              <span>{{ t('account.security.hero.title') }}，{{ t('account.security.hero.action') }}</span>
              <span class="font-semibold text-[var(--md-sys-color-on-surface)]">{{ t(firstMissingActionKey) }}</span>
            </template>
            <template v-else>
              <span>{{ t('account.security.hero.allDone') }}</span>
            </template>
          </p>

          <!-- 安全项完成度胶囊组 -->
          <ul class="mt-3 flex flex-wrap items-center gap-2" aria-label="Security checklist">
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
      <h2 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">{{ t('account.security.settings.title') }}</h2>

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

        <!-- 手机 -->
        <li class="ef-account-subcard flex items-center justify-between gap-3 px-4 py-3.5">
          <div class="flex min-w-0 items-center gap-3">
            <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--md-sys-color-primary-container)]/65 text-[var(--md-sys-color-primary)]">
              <UIcon name="i-lucide-smartphone" class="size-5" />
            </span>
            <div class="min-w-0">
              <p class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                {{ t('account.security.settings.phone.label') }}
              </p>
              <div v-if="profileLoading" class="ef-shimmer mt-1 h-3.5 w-32 rounded-full" aria-hidden="true" />
              <p v-else class="mt-0.5 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ profile?.phone ? maskedPhone(profile.phone) : t('account.security.settings.phone.empty') }}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled
            :title="t('account.security.comingSoon')"
            class="inline-flex h-8 shrink-0 cursor-not-allowed items-center rounded-full bg-[var(--md-sys-color-surface-container-highest)]/70 px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] opacity-60"
          >
            {{ profile?.phone
              ? t('account.security.settings.phone.changeAction')
              : t('account.security.settings.phone.action') }}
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

    <!-- 社交账号绑定 -->
    <article class="ef-account-panel p-5 sm:p-6">
      <h2 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">{{ t('account.security.social.title') }}</h2>

      <ul class="mt-4 space-y-3">
        <li class="ef-account-subcard flex items-center justify-between gap-3 px-4 py-3.5">
          <div class="flex min-w-0 items-center gap-3">
            <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--md-sys-color-primary-container)]/65 text-[var(--md-sys-color-primary)]">
              <UIcon name="i-lucide-message-circle" class="size-5" />
            </span>
            <div class="min-w-0">
              <p class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                {{ t('account.security.social.qq.label') }}
              </p>
              <p class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ profile?.qqBound ? '' : t('account.security.social.qq.unbound') }}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled
            :title="t('account.security.comingSoon')"
            class="inline-flex h-8 shrink-0 cursor-not-allowed items-center rounded-full bg-[var(--md-sys-color-surface-container-highest)]/70 px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] opacity-60"
          >
            {{ profile?.qqBound
              ? t('account.security.social.qq.unbind')
              : t('account.security.social.qq.bind') }}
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

        <label class="ui-dialog-field ui-dialog-field--with-icon" for="sec-old">
          <span class="ui-dialog-field__icon"><UIcon name="i-lucide-lock-keyhole" class="size-5" /></span>
          <input
            id="sec-old"
            v-model="form.oldPassword"
            type="password"
            autocomplete="current-password"
            :placeholder="t('account.security.password.old')"
            :aria-label="t('account.security.password.old')"
            class="ui-dialog-field__input"
          >
        </label>

        <label class="ui-dialog-field ui-dialog-field--with-icon" for="sec-new">
          <span class="ui-dialog-field__icon"><UIcon name="i-lucide-key-round" class="size-5" /></span>
          <input
            id="sec-new"
            v-model="form.newPassword"
            type="password"
            autocomplete="new-password"
            minlength="6"
            :placeholder="t('account.security.password.new')"
            :aria-label="t('account.security.password.new')"
            class="ui-dialog-field__input"
          >
        </label>

        <label class="ui-dialog-field ui-dialog-field--with-icon" for="sec-confirm">
          <span class="ui-dialog-field__icon"><UIcon name="i-lucide-shield-check" class="size-5" /></span>
          <input
            id="sec-confirm"
            v-model="form.confirmPassword"
            type="password"
            autocomplete="new-password"
            minlength="6"
            :placeholder="t('account.security.password.confirm')"
            :aria-label="t('account.security.password.confirm')"
            class="ui-dialog-field__input"
          >
        </label>

        <p v-if="passwordError" class="ui-dialog-error">{{ passwordError }}</p>
        <p v-if="errorMsg" class="ui-dialog-error">{{ errorMsg }}</p>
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
  </section>
</template>
