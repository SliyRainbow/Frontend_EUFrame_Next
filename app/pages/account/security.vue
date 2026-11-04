<script setup lang="ts">
import { computed, ref } from 'vue'
import { definePageMeta } from '#imports'
import AccountEmailDialog from '../../components/account/AccountEmailDialog.vue'
import { useAccountSecurityPage } from '../../composables/account/useAccountSecurityPage'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'

definePageMeta({})

// 换邮箱要发验证码：站点没配好邮件时按钮不可用，并说明原因
const siteSettings = useSiteSettings()
const mailAvailable = computed(() => siteSettings.settings.value.registration.mailAvailable)
const emailDialogOpen = ref(false)
const { refresh: refreshProfile } = useCurrentUserProfile()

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
  heroBgClass,
  heroDecorImage,
  shieldColors,
  riskTagClass,
  riskLabel,
  firstMissingActionKey,
  maskedEmail,
  maskedPhone,
  openPwdForm,
  cancelPwdForm,
  onSubmit
} = useAccountSecurityPage()
</script>

<template>
  <section data-testid="account-security" class="space-y-4">
    <!-- 顶部安全分数 hero -->
    <article
      data-testid="account-security-hero"
      :class="[
        'relative overflow-hidden rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-gradient-to-br p-6 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 sm:p-10',
        heroBgClass
      ]"
    >
      <!-- 装饰背景：双层径向光晕 + 细网格点阵，更克制、与系统配色协调 -->
      <div
        aria-hidden="true"
        class="pointer-events-none absolute inset-0"
        :style="{
          backgroundImage: heroDecorImage,
          backgroundSize: '24px 24px, 100% 100%, 100% 100%',
          backgroundPosition: '0 0, 0 0, 0 0',
          backgroundRepeat: 'repeat, no-repeat, no-repeat'
        }"
      />

      <div class="relative flex flex-col items-center">
        <!-- 盾牌徽章：左浅右深双色 SVG -->
        <div class="relative pb-5">
          <svg
            class="h-24 w-auto sm:h-28"
            viewBox="0 0 120 140"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <defs>
              <linearGradient :id="`shield-left-${security.level}`" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" :stop-color="shieldColors.leftTop" />
                <stop offset="100%" :stop-color="shieldColors.leftBottom" />
              </linearGradient>
              <linearGradient :id="`shield-right-${security.level}`" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" :stop-color="shieldColors.rightTop" />
                <stop offset="100%" :stop-color="shieldColors.rightBottom" />
              </linearGradient>
            </defs>
            <!-- 左半（浅色） -->
            <path
              d="M60 4 L8 22 V70 C8 100 30 122 60 134 Z"
              :fill="`url(#shield-left-${security.level})`"
            />
            <!-- 右半（深色） -->
            <path
              d="M60 4 L112 22 V70 C112 100 90 122 60 134 Z"
              :fill="`url(#shield-right-${security.level})`"
            />
            <!-- 分割中线高光 -->
            <line x1="60" y1="4" x2="60" y2="134" :stroke="shieldColors.divider" stroke-width="0.6" stroke-opacity="0.3" />
            <!-- 分数 -->
            <text
              x="60"
              y="78"
              text-anchor="middle"
              fill="#ffffff"
              font-size="44"
              font-weight="900"
              font-family="system-ui, -apple-system, 'Helvetica Neue', sans-serif"
              style="letter-spacing: -1px"
            >{{ security.score }}</text>
          </svg>

          <!-- 风险等级胶囊：whitespace-nowrap + min-w 防止竖排 -->
          <span
            :class="[
              'absolute bottom-0 left-1/2 inline-flex h-7 min-w-[3.5rem] -translate-x-1/2 items-center justify-center whitespace-nowrap rounded-full px-3 text-xs font-semibold',
              riskTagClass
            ]"
          >
            {{ riskLabel }}
          </span>
        </div>

        <p class="mt-6 text-center text-sm text-slate-600 dark:text-slate-300">
          <span>{{ t('account.security.hero.title') }}，{{ t('account.security.hero.action') }}</span>
          <button
            v-if="firstMissingActionKey"
            type="button"
            class="ml-1 font-semibold text-blue-600 hover:underline dark:text-blue-400"
            disabled
            :title="t('account.security.comingSoon')"
          >
            {{ t(firstMissingActionKey) }}
          </button>
          <span v-else class="ml-1 font-semibold text-emerald-600 dark:text-emerald-400">
            {{ t('account.security.hero.allDone') }}
          </span>
        </p>
      </div>
    </article>

    <!-- 账号设置 -->
    <article class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
      <h2 class="text-base font-bold text-slate-900 dark:text-slate-100">{{ t('account.security.settings.title') }}</h2>

      <ul class="mt-4 space-y-3">
        <!-- 密码 -->
        <li class="flex items-center justify-between rounded-md bg-slate-50 px-4 py-4 dark:bg-slate-800/60">
          <div class="flex min-w-0 items-center gap-3">
            <span class="grid size-10 shrink-0 place-items-center rounded-md bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-300">
              <UIcon name="i-lucide-key-round" class="size-5" />
            </span>
            <div class="min-w-0">
              <p class="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {{ t('account.security.settings.password.label') }}
              </p>
              <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {{ t('account.security.settings.password.desc') }}
              </p>
            </div>
          </div>
          <button
            type="button"
            class="shrink-0 text-sm font-semibold text-blue-600 transition hover:text-blue-500 dark:text-blue-400"
            @click="openPwdForm"
          >
            {{ t('account.security.settings.password.action') }}
          </button>
        </li>

        <!-- 邮箱 -->
        <li class="flex items-center justify-between rounded-md bg-white px-4 py-4 ring-1 ring-slate-100 dark:bg-slate-900 dark:ring-slate-800">
          <div class="flex min-w-0 items-center gap-3">
            <span class="grid size-10 shrink-0 place-items-center rounded-md bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300">
              <UIcon name="i-lucide-mail" class="size-5" />
            </span>
            <div class="min-w-0">
              <p class="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {{ t('account.security.settings.email.label') }}
              </p>
              <p class="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                {{ profile?.email ? maskedEmail(profile.email) : t('account.security.settings.email.empty') }}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="account-security-email-action"
            :disabled="!mailAvailable"
            :title="mailAvailable ? undefined : t('account.security.settings.email.unavailable')"
            class="shrink-0 text-sm font-semibold text-blue-600 hover:text-blue-500 disabled:cursor-not-allowed disabled:text-blue-400 dark:text-blue-400 dark:disabled:text-blue-500"
            @click="emailDialogOpen = true"
          >
            {{ profile?.email ? t('account.security.settings.email.action') : t('account.security.settings.email.bind') }}
          </button>
        </li>

        <!-- 手机 -->
        <li class="flex items-center justify-between rounded-md bg-white px-4 py-4 ring-1 ring-slate-100 dark:bg-slate-900 dark:ring-slate-800">
          <div class="flex min-w-0 items-center gap-3">
            <span class="grid size-10 shrink-0 place-items-center rounded-md bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-300">
              <UIcon name="i-lucide-smartphone" class="size-5" />
            </span>
            <div class="min-w-0">
              <p class="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {{ t('account.security.settings.phone.label') }}
              </p>
              <p class="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                {{ profile?.phone ? maskedPhone(profile.phone) : t('account.security.settings.phone.empty') }}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled
            :title="t('account.security.comingSoon')"
            class="shrink-0 cursor-not-allowed text-sm font-semibold text-blue-400 dark:text-blue-500"
          >
            {{ profile?.phone
              ? t('account.security.settings.phone.changeAction')
              : t('account.security.settings.phone.action') }}
          </button>
        </li>
      </ul>

      <p
        v-if="successMsg && !showPwdForm"
        class="mt-4 rounded-md bg-green-50 px-3 py-2 text-sm text-green-600 dark:bg-green-950/40 dark:text-green-300"
      >
        {{ successMsg }}
      </p>
    </article>

    <!-- 社交账号绑定 -->
    <article class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
      <h2 class="text-base font-bold text-slate-900 dark:text-slate-100">{{ t('account.security.social.title') }}</h2>

      <ul class="mt-4 space-y-3">
        <li class="flex items-center justify-between rounded-md bg-slate-50 px-4 py-4 dark:bg-slate-800/60">
          <div class="flex min-w-0 items-center gap-3">
            <span class="inline-flex size-9 items-center justify-center rounded-md bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-300">
              <UIcon name="i-lucide-message-circle" class="size-5" />
            </span>
            <div class="min-w-0">
              <p class="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {{ t('account.security.social.qq.label') }}
              </p>
              <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {{ profile?.qqBound ? '' : t('account.security.social.qq.unbound') }}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled
            :title="t('account.security.comingSoon')"
            class="shrink-0 cursor-not-allowed text-sm font-semibold text-blue-400 dark:text-blue-500"
          >
            {{ profile?.qqBound
              ? t('account.security.social.qq.unbind')
              : t('account.security.social.qq.bind') }}
          </button>
        </li>
      </ul>
    </article>

    <!-- 修改密码弹窗 -->
    <Teleport to="body">
      <Transition name="modal">
        <div
          v-if="showPwdForm"
          data-testid="password-dialog"
          class="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4"
          @click.self="cancelPwdForm"
          @keydown.esc="cancelPwdForm"
        >
          <section
            class="flex w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white dark:bg-slate-900"
            @click.stop
          >
            <header class="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <div class="flex items-center gap-2.5">
                <span class="grid size-9 place-items-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-300">
                  <UIcon name="i-lucide-key-round" class="size-5" />
                </span>
                <div>
                  <h2 class="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {{ t('account.security.password.title') }}
                  </h2>
                  <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {{ t('account.security.password.subtitle') }}
                  </p>
                </div>
              </div>
              <button
                type="button"
                class="grid size-9 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                :aria-label="t('common.close')"
                @click="cancelPwdForm"
              >
                <UIcon name="i-lucide-x" class="size-5" />
              </button>
            </header>

            <form class="space-y-4 px-5 py-5" @submit.prevent="onSubmit">
              <div class="space-y-1.5">
                <label class="block text-xs font-semibold text-slate-700 dark:text-slate-200" for="sec-old">
                  {{ t('account.security.password.old') }}
                </label>
                <input
                  id="sec-old"
                  v-model="form.oldPassword"
                  type="password"
                  autocomplete="current-password"
                  class="block h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-blue-300 focus:ring-2 focus:ring-blue-200 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
              </div>

              <div class="space-y-1.5">
                <label class="block text-xs font-semibold text-slate-700 dark:text-slate-200" for="sec-new">
                  {{ t('account.security.password.new') }}
                </label>
                <input
                  id="sec-new"
                  v-model="form.newPassword"
                  type="password"
                  autocomplete="new-password"
                  minlength="6"
                  class="block h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-blue-300 focus:ring-2 focus:ring-blue-200 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
              </div>

              <div class="space-y-1.5">
                <label class="block text-xs font-semibold text-slate-700 dark:text-slate-200" for="sec-confirm">
                  {{ t('account.security.password.confirm') }}
                </label>
                <input
                  id="sec-confirm"
                  v-model="form.confirmPassword"
                  type="password"
                  autocomplete="new-password"
                  minlength="6"
                  class="block h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-blue-300 focus:ring-2 focus:ring-blue-200 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                <p v-if="passwordError" class="text-xs text-red-500">{{ passwordError }}</p>
              </div>

              <p v-if="errorMsg" class="rounded-md bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-950/40 dark:text-red-300">
                {{ errorMsg }}
              </p>

              <div class="flex items-center justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  class="h-10 rounded-lg border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                  @click="cancelPwdForm"
                >
                  {{ t('account.security.password.cancel') }}
                </button>
                <button
                  type="submit"
                  :disabled="!canSubmit"
                  class="h-10 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {{ submitting ? t('common.saving') : t('account.security.password.submit') }}
                </button>
              </div>
            </form>
          </section>
        </div>
      </Transition>
    </Teleport>
    <AccountEmailDialog :open="emailDialogOpen" :current-email="profile?.email" @close="emailDialogOpen = false" @changed="onEmailChanged" />
  </section>
</template>

<style scoped>
.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.18s ease;
}
.modal-enter-active > section,
.modal-leave-active > section {
  transition: transform 0.18s ease;
}
.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}
.modal-enter-from > section,
.modal-leave-to > section {
  transform: translateY(8px) scale(0.98);
}
</style>
