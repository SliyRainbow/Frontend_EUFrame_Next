import { useFormErrorState } from '../../app/composables/ui/useFormErrorState'
import { ApiError } from '../../app/services/http'
import { apiProblem } from '../fixtures/api-problem'

type SampleField = 'email' | 'password' | 'code'

const messages: Record<string, string> = {
  'feedback.error.default': '操作失败，请稍后重试',
  'common.loadFailed': '加载失败，请重试',
  'auth.invalid_code': '验证码不正确'
}

const t = (key: string) => messages[key] ?? key

describe('useFormErrorState', () => {
  it('starts with empty error state and no invalid fields', () => {
    const state = useFormErrorState<SampleField>()

    expect(state.error.value).toBe('')
    expect(state.errorSequence.value).toBe(0)
    expect(state.invalidFields.value.size).toBe(0)
    expect(state.isFieldInvalid('email')).toBe(false)
    expect(state.isFieldInvalid('password')).toBe(false)
  })

  it('sets error, replaces invalidFields with a new Set, and increments errorSequence on repeated errors', () => {
    const state = useFormErrorState<SampleField>()

    state.setFormError('邮箱格式不正确', ['email'])
    const firstSet = state.invalidFields.value

    expect(state.error.value).toBe('邮箱格式不正确')
    expect(state.errorSequence.value).toBe(1)
    expect(state.isFieldInvalid('email')).toBe(true)
    expect(state.isFieldInvalid('password')).toBe(false)

    // Setting the same error message again still increments errorSequence and allocates a new Set
    state.setFormError('邮箱格式不正确', ['email', 'password'])
    expect(state.errorSequence.value).toBe(2)
    expect(state.invalidFields.value).not.toBe(firstSet)
    expect(state.isFieldInvalid('email')).toBe(true)
    expect(state.isFieldInvalid('password')).toBe(true)
    expect(state.isFieldInvalid('code')).toBe(false)
  })

  it('clears error and invalidFields while preserving errorSequence', () => {
    const state = useFormErrorState<SampleField>()

    state.setFormError('密码不能为空', ['password'])
    expect(state.errorSequence.value).toBe(1)
    expect(state.isFieldInvalid('password')).toBe(true)

    state.clearFormError()
    expect(state.error.value).toBe('')
    expect(state.invalidFields.value.size).toBe(0)
    expect(state.errorSequence.value).toBe(1)
    expect(state.isFieldInvalid('password')).toBe(false)
  })

  it('returns false from isFieldInvalid when error is empty even if invalidFields contains the field', () => {
    const state = useFormErrorState<SampleField>()

    state.setFormError('', ['email'])
    expect(state.invalidFields.value.has('email')).toBe(true)
    expect(state.isFieldInvalid('email')).toBe(false)
  })

  it('silences ApiError instances, resolves localized messages, and updates invalid fields', () => {
    const state = useFormErrorState<SampleField>()
    const apiErr = new ApiError(400, 'auth.invalid_code', 'auth.invalid_code', apiProblem(400, 'auth.invalid_code', '验证码已过期'))

    expect(apiErr.silent).toBe(false)
    state.showApiError(apiErr, ['code'], t)

    expect(apiErr.silent).toBe(true)
    expect(state.error.value).toBe('验证码已过期')
    expect(state.errorSequence.value).toBe(1)
    expect(state.isFieldInvalid('code')).toBe(true)
    expect(state.isFieldInvalid('email')).toBe(false)
  })

  it('falls back to translated code or custom fallbackKey for ApiError without server detail', () => {
    const state = useFormErrorState<SampleField>()
    const codedErr = new ApiError(400, 'auth.invalid_code', 'auth.invalid_code', null)

    state.showApiError(codedErr, ['code'], t)
    expect(codedErr.silent).toBe(true)
    expect(state.error.value).toBe('验证码不正确')

    const unknownErr = new ApiError(500, 'unknown.code', 'unknown.code', null)
    state.showApiError(unknownErr, ['email'], t, { fallbackKey: 'common.loadFailed' })
    expect(unknownErr.silent).toBe(true)
    expect(state.error.value).toBe('加载失败，请重试')
    expect(state.errorSequence.value).toBe(2)
  })

  it('rethrows non-ApiError by default without mutating form error state', () => {
    const state = useFormErrorState<SampleField>()
    const unexpected = new TypeError('Failed to fetch')

    expect(() => state.showApiError(unexpected, ['email'], t)).toThrow(unexpected)
    expect(state.error.value).toBe('')
    expect(state.errorSequence.value).toBe(0)
    expect(state.invalidFields.value.size).toBe(0)
  })

  it('displays non-ApiError messages when rethrowNonApiError is false', () => {
    const state = useFormErrorState<SampleField>()

    // Transport diagnostic error falls back to default localized key
    state.showApiError(new TypeError('Failed to fetch'), ['email', 'password'], t, { rethrowNonApiError: false })
    expect(state.error.value).toBe('操作失败，请稍后重试')
    expect(state.errorSequence.value).toBe(1)
    expect(state.isFieldInvalid('email')).toBe(true)
    expect(state.isFieldInvalid('password')).toBe(true)

    // Plain domain error displays its message directly
    state.showApiError(new Error('登录状态已变化，请重试'), ['email'], t, { rethrowNonApiError: false })
    expect(state.error.value).toBe('登录状态已变化，请重试')
    expect(state.errorSequence.value).toBe(2)
    expect(state.isFieldInvalid('email')).toBe(true)
    expect(state.isFieldInvalid('password')).toBe(false)
  })
})
