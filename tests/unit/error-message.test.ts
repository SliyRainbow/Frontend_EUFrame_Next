import { apiProblem } from '../fixtures/api-problem'
import { describe, expect, it } from 'vitest'
import { ApiError } from '../../app/services/http'
import { resolveErrorMessage } from '../../app/utils/errorMessage'

const t = (key: string) => ({ 'api.request': 'Request unavailable', 'fallback': 'Please try again' })[key] ?? key

describe('safe user-facing error selection', () => {
  it('does not display transport diagnostics instead of a translated fallback', () => {
    const error = new ApiError(0, '[POST] /api/v1/auth/qq/complete?ticket=private-ticket: fetch failed', 'api.request')
    expect(resolveErrorMessage(error, t, 'fallback')).toBe('Request unavailable')
  })
  it('preserves an explicit backend business explanation', () => {
    const error = new ApiError(400, 'Specific validation failure', 'api.request', apiProblem(400, 'api.request', 'Specific validation failure'))
    expect(resolveErrorMessage(error, t, 'fallback')).toBe('Specific validation failure')
  })

  it('uses the API localization metadata through a Nuxt error wrapper', () => {
    const api = new ApiError(503, '[GET] /api/v1/recommendations?private=value: unavailable', 'api.request')
    const wrapped = new Error(api.message, { cause: api })
    expect(resolveErrorMessage(wrapped, t, 'fallback')).toBe('Request unavailable')
  })

  it('falls back to localized copy instead of leaking transport diagnostics when SSR payload deserializes an H3 error without ApiError fields', () => {
    const hydratedError = Object.assign(new Error('[GET] "/api/v1/recommendations?size=20": 502 Bad Gateway'), {
      statusCode: 502
    })
    expect(resolveErrorMessage(hydratedError, t, 'fallback')).toBe('Please try again')
  })
})
