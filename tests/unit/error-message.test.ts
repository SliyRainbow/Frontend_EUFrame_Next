import { describe, expect, it } from 'vitest'
import { ApiError } from '../../app/services/http'
import { resolveErrorMessage } from '../../app/utils/error-message'

const t = (key: string) => ({ 'api.request': 'Request unavailable', 'fallback': 'Please try again' })[key] ?? key

describe('safe user-facing error selection', () => {
  it('does not display transport diagnostics instead of a translated fallback', () => {
    const error = new ApiError(0, '[POST] /api/auth/qq/complete?ticket=private-ticket: fetch failed', null, 'api.request')
    expect(resolveErrorMessage(error, t, 'fallback')).toBe('Request unavailable')
  })
  it('preserves an explicit backend business explanation', () => {
    const error = new ApiError(400, 'Specific validation failure', { code: 400, message: 'Specific validation failure', data: null }, 'api.request')
    expect(resolveErrorMessage(error, t, 'fallback')).toBe('Specific validation failure')
  })

  it('uses the API localization metadata through a Nuxt error wrapper', () => {
    const api = new ApiError(503, '[GET] /api/recommendations?private=value: unavailable', null, 'api.request')
    const wrapped = new Error(api.message, { cause: api })
    expect(resolveErrorMessage(wrapped, t, 'fallback')).toBe('Request unavailable')
  })
})
