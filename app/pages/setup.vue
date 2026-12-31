<script setup lang="ts">
/**
 * 零代码首次建站安装向导页（`/setup`）。
 *
 * 当全新部署环境尚不存在活跃超级管理员时，站长无需编写 SQL 或接触终端命令，
 * 即可在浏览器内一步完成站点品牌命名、超级管理员创建及初始协议文档播种，并自动登录进入管理后台。
 */
import { computed, onMounted, reactive, ref, useId } from 'vue'
import { definePageMeta, navigateTo, useHead, useI18n, useRuntimeConfig } from '#imports'
import FormErrorAlert from '../components/ui/FormErrorAlert.vue'
import { fetchSiteBootstrapStatus, initializeSiteBootstrap } from '../features/system/api/bootstrap'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { broadcastSiteSettingsChanged, useSiteSettings } from '../composables/system/useSiteSettings'
import { useFeedback } from '../composables/ui/useFeedback'
import { ApiError } from '../services/http'
import { resolveErrorMessage } from '../utils/errorMessage'

definePageMeta({ layout: false })

const { t } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const auth = useAuthSession()
const siteSettings = useSiteSettings()
const feedback = useFeedback()

useHead({
  title: computed(() => t('setup.pageTitle'))
})

type SetupField = 'siteName' | 'username' | 'email' | 'password' | 'confirmPassword'

const loading = ref(true)
const initialized = ref(false)
const submitting = ref(false)
const errorMessage = ref('')
const errorSequence = ref(0)
const invalidFields = ref<Set<SetupField>>(new Set())
const passwordVisible = ref(false)
const usernameMinLength = ref(3)
const passwordMinLength = ref(8)
const errorId = `setup-error-${useId()}`

function clearFormError() {
  errorMessage.value = ''
  invalidFields.value = new Set()
}

function setFormError(message: string, fields: SetupField[]) {
  errorMessage.value = message
  invalidFields.value = new Set(fields)
  errorSequence.value += 1
}

function isFieldInvalid(field: SetupField) {
  return Boolean(errorMessage.value) && invalidFields.value.has(field)
}

const form = reactive({
  siteName: 'EUFrame',
  siteUrl: '',
  slogan: '',
  username: 'admin',
  email: '',
  nickname: '',
  password: '',
  confirmPassword: ''
})

async function loadStatus() {
  loading.value = true
  clearFormError()
  try {
    const status = await fetchSiteBootstrapStatus({ apiBase })
    initialized.value = status.initialized
    usernameMinLength.value = status.usernameMinLength || 3
    passwordMinLength.value = status.passwordMinLength || 8
    if (status.siteName && form.siteName === 'EUFrame') {
      form.siteName = status.siteName
    }
    if (!form.siteUrl && typeof window !== 'undefined') {
      form.siteUrl = window.location.origin
    }
  } catch (err) {
    setFormError(resolveErrorMessage(err, t, 'common.loadFailed'), [])
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadStatus()
})

async function handleSubmit() {
  clearFormError()
  if (!form.siteName.trim()) {
    setFormError(t('setup.errors.siteNameRequired'), ['siteName'])
    return
  }
  if (form.password !== form.confirmPassword) {
    setFormError(t('setup.errors.passwordMismatch'), ['confirmPassword'])
    return
  }

  submitting.value = true
  try {
    await initializeSiteBootstrap({
      siteName: form.siteName.trim(),
      siteUrl: form.siteUrl.trim(),
      slogan: form.slogan.trim(),
      username: form.username.trim(),
      email: form.email.trim(),
      nickname: form.nickname.trim(),
      password: form.password
    }, { apiBase })

    await siteSettings.refresh({ silent: true })
    broadcastSiteSettingsChanged()

    try {
      await auth.login({ account: form.username.trim(), password: form.password })
      feedback.success(t('setup.successToast'))
      await navigateTo('/admin', { replace: true })
    } catch {
      initialized.value = true
    }
  } catch (err) {
    if (err instanceof ApiError) {
      err.silent = true
    }
    setFormError(
      resolveErrorMessage(err, t, 'feedback.error.default'),
      ['siteName', 'username', 'email', 'password', 'confirmPassword']
    )
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <main
    data-testid="site-setup-page"
    class="min-h-screen bg-[var(--md-sys-color-surface-container-lowest)] px-4 py-10 text-[var(--md-sys-color-on-surface)] sm:px-6 lg:py-16"
  >
    <div class="mx-auto max-w-2xl">
      <div class="rounded-3xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)] p-6 shadow-sm sm:p-10">
        <header class="mb-8 flex items-start gap-4">
          <div class="grid size-12 shrink-0 place-items-center rounded-2xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
            <UIcon name="i-lucide-sparkles" class="size-6" />
          </div>
          <div>
            <h1 class="text-2xl font-black tracking-tight sm:text-3xl">
              {{ t('setup.title') }}
            </h1>
            <p class="mt-1.5 text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('setup.subtitle') }}
            </p>
          </div>
        </header>

        <div v-if="loading" class="flex items-center justify-center py-14 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          <UIcon name="i-lucide-loader-circle" class="mr-2 size-5 animate-spin" />
          <span>{{ t('common.loading') }}</span>
        </div>

        <div
          v-else-if="initialized"
          data-testid="site-setup-initialized"
          class="space-y-5 rounded-2xl bg-[var(--md-sys-color-surface-container-low)] p-6"
        >
          <div class="flex items-start gap-3">
            <UIcon name="i-lucide-circle-check" class="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div>
              <h2 class="text-base font-bold">
                {{ t('setup.alreadyInitializedTitle') }}
              </h2>
              <p class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('setup.alreadyInitializedDesc') }}
              </p>
            </div>
          </div>
          <div class="flex flex-wrap gap-3">
            <NuxtLink
              to="/admin"
              class="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--md-sys-color-primary)] px-5 text-sm font-semibold text-[var(--md-sys-color-on-primary)] transition hover:opacity-90"
            >
              <UIcon name="i-lucide-shield" class="size-4" />
              <span>{{ t('setup.enterAdmin') }}</span>
            </NuxtLink>
            <NuxtLink
              to="/"
              class="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--md-sys-color-outline)] px-5 text-sm font-semibold text-[var(--md-sys-color-on-surface)] transition hover:bg-[var(--md-sys-color-surface-container)]"
            >
              <span>{{ t('setup.enterHome') }}</span>
            </NuxtLink>
          </div>
        </div>

        <form v-else data-testid="site-setup-form" class="space-y-7" @submit.prevent="handleSubmit">
          <section class="space-y-4">
            <h2 class="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[var(--md-sys-color-primary)]">
              <UIcon name="i-lucide-globe" class="size-4" />
              <span>{{ t('setup.sections.site') }}</span>
            </h2>
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block space-y-1.5">
                <span class="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">{{ t('setup.fields.siteName') }} *</span>
                <input
                  v-model="form.siteName"
                  data-testid="setup-site-name"
                  type="text"
                  maxlength="80"
                  required
                  :aria-invalid="isFieldInvalid('siteName') ? 'true' : undefined"
                  :aria-describedby="isFieldInvalid('siteName') ? errorId : undefined"
                  class="h-11 w-full rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 text-sm outline-none transition focus:border-[var(--md-sys-color-primary)]"
                  :placeholder="t('setup.placeholders.siteName')"
                >
              </label>
              <label class="block space-y-1.5">
                <span class="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">{{ t('setup.fields.siteUrl') }}</span>
                <input
                  v-model="form.siteUrl"
                  data-testid="setup-site-url"
                  type="url"
                  maxlength="255"
                  class="h-11 w-full rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 text-sm outline-none transition focus:border-[var(--md-sys-color-primary)]"
                  :placeholder="t('setup.placeholders.siteUrl')"
                >
              </label>
            </div>
            <label class="block space-y-1.5">
              <span class="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">{{ t('setup.fields.slogan') }}</span>
              <input
                v-model="form.slogan"
                data-testid="setup-site-slogan"
                type="text"
                maxlength="200"
                class="h-11 w-full rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 text-sm outline-none transition focus:border-[var(--md-sys-color-primary)]"
                :placeholder="t('setup.placeholders.slogan')"
              >
            </label>
          </section>

          <section class="space-y-4 border-t border-[var(--md-sys-color-outline-variant)] pt-6">
            <h2 class="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[var(--md-sys-color-primary)]">
              <UIcon name="i-lucide-user-cog" class="size-4" />
              <span>{{ t('setup.sections.admin') }}</span>
            </h2>
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block space-y-1.5">
                <span class="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">{{ t('setup.fields.username') }} *</span>
                <input
                  v-model="form.username"
                  data-testid="setup-admin-username"
                  type="text"
                  :minlength="usernameMinLength"
                  maxlength="20"
                  required
                  autocomplete="username"
                  :aria-invalid="isFieldInvalid('username') ? 'true' : undefined"
                  :aria-describedby="isFieldInvalid('username') ? errorId : undefined"
                  class="h-11 w-full rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 text-sm outline-none transition focus:border-[var(--md-sys-color-primary)]"
                >
              </label>
              <label class="block space-y-1.5">
                <span class="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">{{ t('setup.fields.nickname') }}</span>
                <input
                  v-model="form.nickname"
                  data-testid="setup-admin-nickname"
                  type="text"
                  maxlength="30"
                  class="h-11 w-full rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 text-sm outline-none transition focus:border-[var(--md-sys-color-primary)]"
                  :placeholder="t('setup.placeholders.nickname')"
                >
              </label>
            </div>
            <label class="block space-y-1.5">
              <span class="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">{{ t('setup.fields.email') }} *</span>
              <input
                v-model="form.email"
                data-testid="setup-admin-email"
                type="email"
                maxlength="120"
                required
                autocomplete="email"
                :aria-invalid="isFieldInvalid('email') ? 'true' : undefined"
                :aria-describedby="isFieldInvalid('email') ? errorId : undefined"
                class="h-11 w-full rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 text-sm outline-none transition focus:border-[var(--md-sys-color-primary)]"
                placeholder="admin@example.com"
              >
            </label>
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block space-y-1.5">
                <span class="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">{{ t('setup.fields.password') }} *</span>
                <div class="relative flex items-center">
                  <input
                    v-model="form.password"
                    data-testid="setup-admin-password"
                    :type="passwordVisible ? 'text' : 'password'"
                    :minlength="passwordMinLength"
                    maxlength="64"
                    required
                    autocomplete="new-password"
                    :aria-invalid="isFieldInvalid('password') ? 'true' : undefined"
                    :aria-describedby="isFieldInvalid('password') ? errorId : undefined"
                    class="h-11 w-full rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] pl-3.5 pr-10 text-sm outline-none transition focus:border-[var(--md-sys-color-primary)]"
                    :placeholder="t('setup.placeholders.password', { min: passwordMinLength })"
                  >
                  <button
                    type="button"
                    :aria-label="passwordVisible ? t('account.security.hidePassword') : t('account.security.showPassword')"
                    :aria-pressed="passwordVisible"
                    class="absolute right-2 grid size-7 place-items-center rounded-lg text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container)]"
                    @click="passwordVisible = !passwordVisible"
                  >
                    <UIcon :name="passwordVisible ? 'i-lucide-eye-off' : 'i-lucide-eye'" class="size-4" aria-hidden="true" />
                  </button>
                </div>
              </label>
              <label class="block space-y-1.5">
                <span class="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">{{ t('setup.fields.confirmPassword') }} *</span>
                <input
                  v-model="form.confirmPassword"
                  data-testid="setup-admin-confirm-password"
                  :type="passwordVisible ? 'text' : 'password'"
                  :minlength="passwordMinLength"
                  maxlength="64"
                  required
                  autocomplete="new-password"
                  :aria-invalid="isFieldInvalid('confirmPassword') ? 'true' : undefined"
                  :aria-describedby="isFieldInvalid('confirmPassword') ? errorId : undefined"
                  class="h-11 w-full rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 text-sm outline-none transition focus:border-[var(--md-sys-color-primary)]"
                >
              </label>
            </div>
          </section>

          <FormErrorAlert
            :id="errorId"
            :message="errorMessage"
            :announcement-key="errorSequence"
            variant="banner"
            test-id="setup-error"
          />

          <div class="flex items-center justify-between gap-4 pt-2">
            <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('setup.seedDocsHint') }}
            </p>
            <button
              data-testid="setup-submit"
              type="submit"
              :disabled="submitting"
              class="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-[var(--md-sys-color-primary)] px-6 text-sm font-bold text-[var(--md-sys-color-on-primary)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <UIcon v-if="submitting" name="i-lucide-loader-circle" class="size-4 animate-spin" />
              <span>{{ submitting ? t('setup.submitting') : t('setup.submit') }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  </main>
</template>
