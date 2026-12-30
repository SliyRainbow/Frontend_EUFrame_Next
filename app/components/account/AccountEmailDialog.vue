<script setup lang="ts">
/**
 * 账号邮箱绑定与更换弹窗：向目标新邮箱发送验证码，并在提交时校验当前登录密码以防止会话劫持后篡改找回凭据。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import AuthFieldShell from '../auth/AuthFieldShell.vue'
import VerificationCodeField from '../auth/VerificationCodeField.vue'
import { useResendCooldown } from '../../composables/auth/useResendCooldown'
import { useFeedback } from '../../composables/ui/useFeedback'
import { ApiError } from '../../services/http'
import { changeAccountEmail, requestEmailChangeCode } from '../../features/user/api/email'
import { validateEmail, validateVerificationCode } from '../../features/user/model/accountValidation'
import { resolveErrorMessage } from '../../utils/errorMessage'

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

// 修改目标邮箱地址时重置发送冷却计时，允许立即向新地址发送验证码。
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
    <form id="account-email-form" class="ui-dialog-form" @submit.prevent="confirm">
      <p class="ui-dialog-lead">{{ t(`${DIALOG}.hint`) }}</p>
      <AuthFieldShell v-slot="{ id }" variant="dialog" icon="i-lucide-mail" :label="t(`${DIALOG}.newEmail`)">
        <input :id="id" v-model="email" data-testid="account-email-new" type="email" autocomplete="email" :placeholder="t(`${DIALOG}.newEmail`)" class="ui-dialog-field__input">
      </AuthFieldShell>
      <VerificationCodeField v-model="code" test-id="account-email-code" :remaining="cooldown.remaining.value" :sending="sending" @send="sendCode" />
      <AuthFieldShell v-slot="{ id }" variant="dialog" icon="i-lucide-lock-keyhole" :label="t(`${DIALOG}.currentPassword`)">
        <input :id="id" v-model="password" data-testid="account-email-password" type="password" autocomplete="current-password" :placeholder="t(`${DIALOG}.currentPassword`)" class="ui-dialog-field__input">
      </AuthFieldShell>
      <p v-if="error" data-testid="account-email-error" class="ui-dialog-error">{{ error }}</p>
    </form>
    <template #actions>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">
        {{ t(`${DIALOG}.cancel`) }}
      </button>
      <button type="submit" form="account-email-form" data-testid="account-email-confirm" :disabled="busy" class="ui-dialog-btn ui-dialog-btn--primary">
        {{ busy ? t(`${DIALOG}.saving`) : t(`${DIALOG}.confirm`) }}
      </button>
    </template>
  </ModalDialog>
</template>
