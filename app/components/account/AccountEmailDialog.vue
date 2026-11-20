<script setup lang="ts">
/**
 * 更换（或第一次绑定）账号邮箱：验证码发到新邮箱，确认时输入当前密码。
 * 邮箱能用来找回密码，只凭一个没退出的登录就能换掉它，等于把账号送了出去，所以要当前密码。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import VerificationCodeField from '../auth/VerificationCodeField.vue'
import { useResendCooldown } from '../../composables/auth/useResendCooldown'
import { useFeedback } from '../../composables/ui/useFeedback'
import { ApiError } from '../../services/http'
import { changeAccountEmail, requestEmailChangeCode } from '../../features/account/api/account-email'
import { validateEmail, validateVerificationCode } from '../../features/user/model/account-validation'
import { resolveErrorMessage } from '../../utils/error-message'

const DIALOG = 'account.security.emailDialog'

const props = defineProps<{ open: boolean, currentEmail?: string | null }>()
const emit = defineEmits<{ close: [], changed: [email: string] }>()

const { t } = useI18n()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const feedback = useFeedback()
const cooldown = useResendCooldown()

const email = ref('')
const code = ref('')
const password = ref('')
const error = ref('')
const sending = ref(false)
const busy = ref(false)

const binding = computed(() => !props.currentEmail)

watch(() => props.open, (open) => {
  if (!open) return
  email.value = ''
  code.value = ''
  password.value = ''
  error.value = ''
})

// 倒计时只管刚发过的那个邮箱：改了邮箱可以马上给新地址发
watch(email, () => cooldown.reset())

function showError(err: unknown) {
  if (!(err instanceof ApiError)) throw err
  err.silent = true
  error.value = resolveErrorMessage(err, t, 'feedback.error.default')
}

async function sendCode() {
  error.value = ''
  const invalid = validateEmail(email.value, t)
  if (invalid) {
    error.value = invalid
    return
  }
  if (sending.value || cooldown.cooling.value) return
  sending.value = true
  try {
    await requestEmailChangeCode(email.value, { apiBase })
    cooldown.start()
    feedback.success(t('auth.code.sent'))
  } catch (err) {
    showError(err)
  } finally {
    sending.value = false
  }
}

async function confirm() {
  error.value = ''
  const invalid = validateEmail(email.value, t)
    ?? validateVerificationCode(code.value, t)
    ?? (password.value ? null : t(`${DIALOG}.passwordRequired`))
  if (invalid) {
    error.value = invalid
    return
  }
  busy.value = true
  try {
    const changed = await changeAccountEmail({ email: email.value, code: code.value, password: password.value }, { apiBase })
    feedback.success(t(`${DIALOG}.changed`))
    emit('changed', changed)
  } catch (err) {
    showError(err)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <ModalDialog
    :open="open" data-testid="account-email-dialog" icon="i-lucide-mail"
    :title="t(binding ? `${DIALOG}.bindTitle` : `${DIALOG}.title`)" @close="emit('close')"
  >
    <form id="account-email-form" class="space-y-3" @submit.prevent="confirm">
      <p class="m-0 text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${DIALOG}.hint`) }}</p>
      <label class="auth-field-shell grid h-12 grid-cols-[3rem_minmax(0,1fr)] items-center rounded-[12px] border border-transparent bg-slate-50 text-slate-500 transition duration-200 focus-within:border-blue-200 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10 dark:bg-slate-950 dark:text-slate-400 dark:focus-within:border-blue-800 dark:focus-within:bg-slate-900">
        <span class="grid place-items-center"><UIcon name="i-lucide-mail" class="size-5" /></span>
        <input v-model="email" data-testid="account-email-new" type="email" autocomplete="email" :placeholder="t(`${DIALOG}.newEmail`)" class="auth-field-input h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100">
      </label>
      <VerificationCodeField v-model="code" test-id="account-email-code" :remaining="cooldown.remaining.value" :sending="sending" @send="sendCode" />
      <label class="auth-field-shell grid h-12 grid-cols-[3rem_minmax(0,1fr)] items-center rounded-[12px] border border-transparent bg-slate-50 text-slate-500 transition duration-200 focus-within:border-blue-200 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10 dark:bg-slate-950 dark:text-slate-400 dark:focus-within:border-blue-800 dark:focus-within:bg-slate-900">
        <span class="grid place-items-center"><UIcon name="i-lucide-lock-keyhole" class="size-5" /></span>
        <input v-model="password" data-testid="account-email-password" type="password" autocomplete="current-password" :placeholder="t(`${DIALOG}.currentPassword`)" class="auth-field-input h-full w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100">
      </label>
      <p v-if="error" data-testid="account-email-error" class="m-0 text-sm text-red-500">{{ error }}</p>
    </form>
    <template #actions>
      <button type="button" class="h-10 rounded-full px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800" @click="emit('close')">
        {{ t(`${DIALOG}.cancel`) }}
      </button>
      <button type="submit" form="account-email-form" data-testid="account-email-confirm" :disabled="busy" class="h-10 rounded-full bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60">
        {{ busy ? t(`${DIALOG}.saving`) : t(`${DIALOG}.confirm`) }}
      </button>
    </template>
  </ModalDialog>
</template>
