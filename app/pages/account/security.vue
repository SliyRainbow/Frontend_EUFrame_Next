<script setup lang="ts">
/**
 * 账号安全：
 * - 顶部 hero：安全分数 + 风险等级 + 完善建议（前端基于已绑定项动态计算）
 * - 账号设置：密码 / 邮箱 / 手机（密码可改；邮箱、手机暂占位禁用）
 * - 社交账号绑定：QQ（占位禁用，等三方 OAuth 接入）
 *
 * 修改密码以模态卡片形式展开，避免整页常驻表单。
 */
import { computed, reactive, ref } from 'vue'
import { definePageMeta, useColorMode, useI18n } from '#imports'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSeo } from '../../composables/ui/useSeo'

definePageMeta({})

const { t } = useI18n()
const colorMode = useColorMode()
const isDark = computed(() => colorMode.value === 'dark')
const { profile, update } = useCurrentUserProfile()
const feedback = useFeedback()

useSeo({
  title: () => t('seo.account.security'),
  robots: 'noindex,follow'
})

interface PasswordForm {
  oldPassword: string
  newPassword: string
  confirmPassword: string
}

const showPwdForm = ref(false)
const form = reactive<PasswordForm>({ oldPassword: '', newPassword: '', confirmPassword: '' })
const submitting = ref(false)
const errorMsg = ref<string | null>(null)
const successMsg = ref<string | null>(null)

const passwordError = computed(() => {
  if (form.newPassword && form.newPassword.length < 6) return t('account.security.errors.tooShort')
  if (form.confirmPassword && form.confirmPassword !== form.newPassword) return t('account.security.errors.mismatch')
  return ''
})

const canSubmit = computed(() =>
  !submitting.value
  && form.oldPassword.length > 0
  && form.newPassword.length >= 6
  && form.confirmPassword === form.newPassword
)

interface SecurityScore {
  score: number
  level: 'low' | 'medium' | 'high'
  missing: Array<'phone' | 'email' | 'qq' | 'password'>
}

const security = computed<SecurityScore>(() => {
  const p = profile.value
  // 评分项：密码 +30（注册即有）/ 邮箱 +25 / 手机 +25 / QQ +20
  let score = 30
  const missing: SecurityScore['missing'] = []
  if (p?.email) score += 25; else missing.push('email')
  if (p?.phone) score += 25; else missing.push('phone')
  if (p?.qqBound) score += 20; else missing.push('qq')

  let level: SecurityScore['level'] = 'high'
  if (score >= 80) level = 'low'
  else if (score >= 60) level = 'medium'
  return { score, level, missing }
})

const heroBgClass = computed(() => ({
  low:    'from-amber-50/70 via-rose-50/50 to-rose-100/40 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900',
  medium: 'from-orange-50/70 via-rose-50/50 to-rose-100/40 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900',
  high:   'from-red-50/70 via-rose-50/50 to-rose-100/40 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900'
}[security.value.level]))

// 装饰背景：圆点点阵（极淡）+ 两个径向光晕（带颜色调性）。
// 用 CSS background-image 一次画完，比绝对定位的 div 干净，也好维护。
const heroDecorImage = computed(() => {
  const dotColor = 'rgba(15,23,42,0.04)'  // light: 深色微透明的小点
  const dotColorDark = 'rgba(255,255,255,0.05)'
  const glowA = ({
    low:    'rgba(251,191,36,0.18)',
    medium: 'rgba(251,146,60,0.20)',
    high:   'rgba(248,113,113,0.22)'
  } as const)[security.value.level]
  const glowB = ({
    low:    'rgba(244,114,182,0.10)',
    medium: 'rgba(244,114,182,0.12)',
    high:   'rgba(244,63,94,0.15)'
  } as const)[security.value.level]
  const dot = isDark.value ? dotColorDark : dotColor
  return [
    `radial-gradient(circle, ${dot} 1px, transparent 1.5px)`,
    `radial-gradient(circle at 18% 28%, ${glowA}, transparent 55%)`,
    `radial-gradient(circle at 82% 72%, ${glowB}, transparent 55%)`
  ].join(', ')
})

interface ShieldPalette {
  leftTop: string
  leftBottom: string
  rightTop: string
  rightBottom: string
  divider: string
}

const shieldColors = computed<ShieldPalette>(() => ({
  low: {
    leftTop: '#fbbf24', leftBottom: '#f59e0b',
    rightTop: '#f97316', rightBottom: '#ea580c',
    divider: '#ffffff'
  },
  medium: {
    leftTop: '#fb923c', leftBottom: '#f97316',
    rightTop: '#f97316', rightBottom: '#c2410c',
    divider: '#ffffff'
  },
  high: {
    leftTop: '#f87171', leftBottom: '#ef4444',
    rightTop: '#ef4444', rightBottom: '#b91c1c',
    divider: '#ffffff'
  }
}[security.value.level]))

const riskTagClass = computed(() => ({
  low:    'bg-rose-500 text-white',
  medium: 'bg-orange-500 text-white',
  high:   'bg-red-600 text-white'
}[security.value.level]))

const riskLabel = computed(() => t(`account.security.hero.risk${security.value.level.charAt(0).toUpperCase()}${security.value.level.slice(1)}`))

const firstMissingActionKey = computed(() => {
  const m = security.value.missing[0]
  if (!m) return null
  return ({
    phone:    'account.security.hero.bindPhone',
    email:    'account.security.hero.bindEmail',
    qq:       'account.security.hero.bindQq',
    password: 'account.security.hero.setPassword'
  } as const)[m]
})

function maskedEmail(email: string | undefined | null) {
  if (!email) return ''
  const [name, domain] = email.split('@')
  if (!domain || !name) return email
  const head = name.slice(0, Math.min(3, name.length))
  return `${head}${'*'.repeat(Math.max(1, name.length - head.length))}@${domain}`
}

function maskedPhone(phone: string | undefined | null) {
  if (!phone) return ''
  if (phone.length < 7) return phone
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`
}

function openPwdForm() {
  errorMsg.value = null
  successMsg.value = null
  form.oldPassword = ''
  form.newPassword = ''
  form.confirmPassword = ''
  showPwdForm.value = true
}

function cancelPwdForm() {
  showPwdForm.value = false
}

async function onSubmit() {
  if (!canSubmit.value) return
  submitting.value = true
  errorMsg.value = null
  successMsg.value = null
  try {
    await update({ oldPassword: form.oldPassword, newPassword: form.newPassword })
    successMsg.value = t('account.security.passwordSuccess')
    feedback.success(t('feedback.actions.passwordChanged'))
    form.oldPassword = ''
    form.newPassword = ''
    form.confirmPassword = ''
    showPwdForm.value = false
  } catch (err) {
    // 弹窗内仍保留行内错误（输错原密码时关闭弹窗反而困惑），但抑制全局 toast 防止重复。
    if (err && typeof err === 'object' && 'silent' in err) {
      ;(err as { silent: boolean }).silent = true
    }
    errorMsg.value = err instanceof Error ? err.message : t('account.security.errors.changeFailed')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section data-testid="account-security" class="space-y-4">
    <!-- 顶部安全分数 hero -->
    <article
      :class="[
        'relative overflow-hidden rounded-lg border border-slate-100 bg-gradient-to-br p-6 shadow-sm dark:border-slate-800 sm:p-10',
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
            class="h-24 w-auto drop-shadow-lg sm:h-28"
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
              'absolute bottom-0 left-1/2 inline-flex h-7 min-w-[3.5rem] -translate-x-1/2 items-center justify-center whitespace-nowrap rounded-full px-3 text-xs font-semibold shadow-md',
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
    <article class="rounded-lg border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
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
            disabled
            :title="t('account.security.comingSoon')"
            class="shrink-0 cursor-not-allowed text-sm font-semibold text-blue-400 dark:text-blue-500"
          >
            {{ t('account.security.settings.email.action') }}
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
    <article class="rounded-lg border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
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
  </section>

  <!-- 修改密码弹窗 -->
  <Teleport to="body">
    <Transition name="modal">
      <div
        v-if="showPwdForm"
        data-testid="password-dialog"
        class="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4"
        @click.self="cancelPwdForm"
        @keydown.esc="cancelPwdForm"
      >
        <section
          class="flex w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900"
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
                class="h-10 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {{ submitting ? t('common.saving') : t('account.security.password.submit') }}
              </button>
            </div>
          </form>
        </section>
      </div>
    </Transition>
  </Teleport>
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

