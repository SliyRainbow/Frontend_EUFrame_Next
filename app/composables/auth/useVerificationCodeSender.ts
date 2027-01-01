import { ref, watch, type Ref } from 'vue'
import { useResendCooldown } from './useResendCooldown'
import type { ShowApiErrorOptions } from '../ui/useFormErrorState'
import { validateEmail } from '../../features/user/model/accountValidation'
import type { MessageTranslator } from '../../utils/errorMessage'

export interface UseVerificationCodeSenderOptions<TField extends string = 'email'> {
  email: Ref<string>
  t: MessageTranslator
  request: (email: string) => Promise<unknown>
  clearFormError: () => void
  setFormError: (message: string, fields?: readonly (TField | 'email')[]) => void
  showApiError: (
    err: unknown,
    fields: readonly (TField | 'email')[],
    t: MessageTranslator,
    options?: ShowApiErrorOptions
  ) => void
  onSent?: () => void
  errorFields?: readonly (TField | 'email')[] | (() => readonly (TField | 'email')[])
  canSend?: () => boolean
  resetOnEmailChange?: boolean
  cooldownSeconds?: number
}

/**
 * 邮箱验证码发送编排：统一收口错误清理、邮箱校验、发送中/冷却守卫、请求派发、倒计时启动与错误映射。
 */
export function useVerificationCodeSender<TField extends string = 'email'>(
  options: UseVerificationCodeSenderOptions<TField>
) {
  const {
    email,
    t,
    request,
    clearFormError,
    setFormError,
    showApiError,
    onSent,
    errorFields,
    canSend,
    resetOnEmailChange = false,
    cooldownSeconds
  } = options

  const cooldown = useResendCooldown(cooldownSeconds)
  const sending = ref(false)

  if (resetOnEmailChange) {
    watch(email, () => cooldown.reset())
  }

  async function send() {
    clearFormError()
    const emailError = validateEmail(email.value, t)
    if (emailError) {
      setFormError(emailError, ['email'])
      return
    }
    if (sending.value || cooldown.cooling.value || (canSend && !canSend())) return
    sending.value = true
    try {
      await request(email.value)
      cooldown.start()
      onSent?.()
    } catch (err) {
      const fields = typeof errorFields === 'function'
        ? errorFields()
        : (errorFields ?? (['email'] as const))
      showApiError(err, fields, t)
    } finally {
      sending.value = false
    }
  }

  return {
    sending,
    remaining: cooldown.remaining,
    cooling: cooldown.cooling,
    reset: cooldown.reset,
    send
  }
}
