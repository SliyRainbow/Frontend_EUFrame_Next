<script setup lang="ts">
/**
 * 账号邮箱绑定与更换弹窗：向目标新邮箱发送验证码，并在提交时校验当前登录密码以防止会话劫持后篡改找回凭据。
 */
import { computed, ref, useId, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import FormErrorAlert from '../ui/FormErrorAlert.vue'
import AuthFieldShell from '../auth/AuthFieldShell.vue'
import VerificationCodeField from '../auth/VerificationCodeField.vue'
import { useResendCooldown } from '../../composables/auth/useResendCooldown'
import { useFeedback } from '../../composables/ui/useFeedback'
import { ApiError } from '../../services/http'
import { changeAccountEmail, requestEmailChangeCode } from '../../features/user/api/email'
import { validateEmail, validateVerificationCode } from '../../features/user/model/accountValidation'
import { resolveErrorMessage } from '../../utils/errorMessage'

const DIALOG = 'account.security.emailDialog'

type EmailDialogField = 'email' | 'code' | 'password'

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
const errorSequence = ref(0)
const invalidFields = ref<Set<EmailDialogField>>(new Set())
const sending = ref(false)
const busy = ref(false)
const errorId = `account-email-error-${useId()}`

const binding = computed(() => !props.currentEmail)

function clearFormError() {
  error.value = ''
  invalidFields.value = new Set()
}

function setFormError(message: string, fields: EmailDialogField[]) {
  error.value = message
  invalidFields.value = new Set(fields)
  errorSequence.value += 1
}

function isFieldInvalid(field: EmailDialogField) {
  return Boolean(error.value) && invalidFields.value.has(field)
}

watch(() => props.open, (open) => {
  if (!open) return
  email.value = ''
  code.value = ''
  password.value = ''
  clearFormError()
})

// 修改目标邮箱地址时重置发送冷却计时，允许立即向新地址发送验证码。
watch(email, () => cooldown.reset())

function showError(err: unknown, fields: EmailDialogField[]) {
  if (!(err instanceof ApiError)) throw err
  err.silent = true
  setFormError(resolveErrorMessage(err, t, 'feedback.error.default'), fields)
}

async function sendCode() {
  clearFormError()
  const invalid = validateEmail(email.value, t)
  if (invalid) {
    setFormError(invalid, ['email'])
    return
  }
  if (sending.value || cooldown.cooling.value) return
  sending.value = true
  try {
    await requestEmailChangeCode(email.value, { apiBase })
    cooldown.start()
    feedback.success(t('auth.code.sent'))
  } catch (err) {
    showError(err, ['email'])
  } finally {
    sending.value = false
  }
}

async function confirm() {
  clearFormError()
  const emailErr = validateEmail(email.value, t)
  if (emailErr) {
    setFormError(emailErr, ['email'])
    return
  }
  const codeErr = validateVerificationCode(code.value, t)
  if (codeErr) {
    setFormError(codeErr, ['code'])
    return
  }
  if (!password.value) {
    setFormError(t(`${DIALOG}.passwordRequired`), ['password'])
    return
  }
  busy.value = true
  try {
    const changed = await changeAccountEmail({ email: email.value, code: code.value, password: password.value }, { apiBase })
    feedback.success(t(`${DIALOG}.changed`))
    emit('changed', changed)
  } catch (err) {
    showError(err, ['email', 'code', 'password'])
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
      <p class="ui-dialog-lead">
        {{ t(`${DIALOG}.hint`) }}
      </p>
      <AuthFieldShell v-slot="{ id }" variant="dialog" icon="i-lucide-mail" :label="t(`${DIALOG}.newEmail`)">
        <input
          :id="id"
          v-model="email"
          data-testid="account-email-new"
          type="email"
          autocomplete="email"
          :placeholder="t(`${DIALOG}.newEmail`)"
          :aria-invalid="isFieldInvalid('email') ? 'true' : undefined"
          :aria-describedby="isFieldInvalid('email') ? errorId : undefined"
          class="ui-dialog-field__input"
        >
      </AuthFieldShell>
      <VerificationCodeField
        v-model="code"
        test-id="account-email-code"
        :remaining="cooldown.remaining.value"
        :sending="sending"
        :invalid="isFieldInvalid('code')"
        :described-by="isFieldInvalid('code') ? errorId : undefined"
        @send="sendCode"
      />
      <AuthFieldShell
        v-slot="{ id, inputType }"
        variant="dialog"
        icon="i-lucide-lock-keyhole"
        :label="t(`${DIALOG}.currentPassword`)"
        password-toggle
      >
        <input
          :id="id"
          v-model="password"
          data-testid="account-email-password"
          :type="inputType"
          autocomplete="current-password"
          :placeholder="t(`${DIALOG}.currentPassword`)"
          :aria-invalid="isFieldInvalid('password') ? 'true' : undefined"
          :aria-describedby="isFieldInvalid('password') ? errorId : undefined"
          class="ui-dialog-field__input"
        >
      </AuthFieldShell>
      <FormErrorAlert
        :id="errorId"
        :message="error"
        :announcement-key="errorSequence"
        variant="dialog"
        test-id="account-email-error"
      />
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
