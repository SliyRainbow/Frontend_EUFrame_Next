import { mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref } from 'vue'
import { useVerificationCodeSender, type UseVerificationCodeSenderOptions } from '../../app/composables/auth/useVerificationCodeSender'
import { useFormErrorState } from '../../app/composables/ui/useFormErrorState'
import { ApiError } from '../../app/services/http'
import { apiProblem } from '../fixtures/api-problem'

type SampleField = 'email' | 'code' | 'password'

const messages: Record<string, string> = {
  'auth.errors.emailRequired': '请输入邮箱',
  'auth.errors.emailFormat': '邮箱格式不正确',
  'feedback.error.default': '操作失败，请稍后重试'
}

const t = (key: string) => messages[key] ?? key

function createHarness(
  overrides: Partial<Omit<UseVerificationCodeSenderOptions<SampleField>, 'email' | 't' | 'clearFormError' | 'setFormError' | 'showApiError'>> & {
    initialEmail?: string
  } = {}
) {
  const email = ref(overrides.initialEmail ?? '')
  const formErrors = useFormErrorState<SampleField>()
  const request = overrides.request ?? vi.fn<(value: string) => Promise<unknown>>(async () => undefined)
  let sender!: ReturnType<typeof useVerificationCodeSender<SampleField>>

  const Host = defineComponent({
    setup() {
      sender = useVerificationCodeSender<SampleField>({
        email,
        t,
        request,
        clearFormError: formErrors.clearFormError,
        setFormError: formErrors.setFormError,
        showApiError: formErrors.showApiError,
        onSent: overrides.onSent,
        errorFields: overrides.errorFields,
        canSend: overrides.canSend,
        resetOnEmailChange: overrides.resetOnEmailChange,
        cooldownSeconds: overrides.cooldownSeconds
      })
      return () => null
    }
  })

  const wrapper = mount(Host)
  return { email, formErrors, request, sender, wrapper }
}

describe('useVerificationCodeSender', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('validates email before sending and sets the email field error without invoking request', async () => {
    const onSent = vi.fn<() => void>()
    const { email, formErrors, request, sender, wrapper } = createHarness({ onSent })

    formErrors.setFormError('previous error', ['code'])
    await sender.send()

    expect(request).not.toHaveBeenCalled()
    expect(onSent).not.toHaveBeenCalled()
    expect(sender.sending.value).toBe(false)
    expect(sender.cooling.value).toBe(false)
    expect(formErrors.error.value).toBe('请输入邮箱')
    expect(formErrors.isFieldInvalid('email')).toBe(true)
    expect(formErrors.isFieldInvalid('code')).toBe(false)

    email.value = 'invalid-email'
    await sender.send()

    expect(request).not.toHaveBeenCalled()
    expect(formErrors.error.value).toBe('邮箱格式不正确')
    expect(formErrors.isFieldInvalid('email')).toBe(true)

    wrapper.unmount()
  })

  it('tracks sending state, starts cooldown, and invokes onSent on success', async () => {
    let resolveRequest!: () => void
    const request = vi.fn<(value: string) => Promise<void>>(
      () => new Promise<void>((resolve) => {
        resolveRequest = resolve
      })
    )
    const onSent = vi.fn<() => void>()
    const { formErrors, sender, wrapper } = createHarness({
      initialEmail: 'reader@example.test',
      request,
      onSent,
      cooldownSeconds: 30
    })

    formErrors.setFormError('stale error', ['email'])
    const pendingSend = sender.send()

    expect(formErrors.error.value).toBe('')
    expect(sender.sending.value).toBe(true)
    expect(request).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledWith('reader@example.test')

    // Re-entrant send while in flight is ignored
    await sender.send()
    expect(request).toHaveBeenCalledTimes(1)

    resolveRequest()
    await pendingSend

    expect(sender.sending.value).toBe(false)
    expect(sender.cooling.value).toBe(true)
    expect(sender.remaining.value).toBe(30)
    expect(onSent).toHaveBeenCalledTimes(1)

    // Re-send during cooldown is ignored
    await sender.send()
    expect(request).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(30_000)
    expect(sender.cooling.value).toBe(false)
    expect(sender.remaining.value).toBe(0)

    wrapper.unmount()
  })

  it('respects canSend guard before dispatching request', async () => {
    const busy = ref(true)
    const { request, sender, wrapper } = createHarness({
      initialEmail: 'reader@example.test',
      canSend: () => !busy.value
    })

    await sender.send()
    expect(request).not.toHaveBeenCalled()
    expect(sender.sending.value).toBe(false)
    expect(sender.cooling.value).toBe(false)

    busy.value = false
    await sender.send()
    expect(request).toHaveBeenCalledTimes(1)
    expect(sender.cooling.value).toBe(true)

    wrapper.unmount()
  })

  it('resets cooldown on email change only when resetOnEmailChange is true', async () => {
    const enabled = createHarness({
      initialEmail: 'first@example.test',
      resetOnEmailChange: true
    })
    await enabled.sender.send()
    expect(enabled.sender.cooling.value).toBe(true)

    enabled.email.value = 'second@example.test'
    await nextTick()
    expect(enabled.sender.cooling.value).toBe(false)
    expect(enabled.sender.remaining.value).toBe(0)
    enabled.wrapper.unmount()

    const disabled = createHarness({
      initialEmail: 'first@example.test',
      resetOnEmailChange: false
    })
    await disabled.sender.send()
    expect(disabled.sender.cooling.value).toBe(true)

    disabled.email.value = 'second@example.test'
    await nextTick()
    expect(disabled.sender.cooling.value).toBe(true)

    disabled.sender.reset()
    expect(disabled.sender.cooling.value).toBe(false)
    expect(disabled.sender.remaining.value).toBe(0)
    disabled.wrapper.unmount()
  })

  it('maps API errors using static, dynamic, or default errorFields and resets sending state', async () => {
    const step = ref<'email' | 'reset'>('email')
    const apiErr1 = new ApiError(429, '发送太频繁', 'api.request_failed', apiProblem(429, 'api.request_failed', '发送太频繁'))
    const apiErr2 = new ApiError(429, '请稍后再试', 'api.request_failed', apiProblem(429, 'api.request_failed', '请稍后再试'))
    const request = vi.fn<(value: string) => Promise<void>>()
      .mockRejectedValueOnce(apiErr1)
      .mockRejectedValueOnce(apiErr2)
    const onSent = vi.fn<() => void>()

    const { formErrors, sender, wrapper } = createHarness({
      initialEmail: 'reader@example.test',
      request,
      onSent,
      errorFields: () => (step.value === 'email' ? ['email'] : ['code'])
    })

    await sender.send()
    expect(sender.sending.value).toBe(false)
    expect(sender.cooling.value).toBe(false)
    expect(onSent).not.toHaveBeenCalled()
    expect(apiErr1.silent).toBe(true)
    expect(formErrors.error.value).toBe('发送太频繁')
    expect(formErrors.isFieldInvalid('email')).toBe(true)
    expect(formErrors.isFieldInvalid('code')).toBe(false)

    step.value = 'reset'
    await sender.send()
    expect(sender.sending.value).toBe(false)
    expect(apiErr2.silent).toBe(true)
    expect(formErrors.error.value).toBe('请稍后再试')
    expect(formErrors.isFieldInvalid('code')).toBe(true)
    expect(formErrors.isFieldInvalid('email')).toBe(false)

    wrapper.unmount()

    // Default errorFields falls back to ['email'] and non-ApiError still resets sending
    const unexpected = new TypeError('network down')
    const fallbackHarness = createHarness({
      initialEmail: 'reader@example.test',
      request: vi.fn<(value: string) => Promise<void>>().mockRejectedValueOnce(unexpected)
    })

    await expect(fallbackHarness.sender.send()).rejects.toThrow(unexpected)
    expect(fallbackHarness.sender.sending.value).toBe(false)
    expect(fallbackHarness.sender.cooling.value).toBe(false)
    fallbackHarness.wrapper.unmount()
  })
})
