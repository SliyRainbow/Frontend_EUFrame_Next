import { buildOptions } from '../../app/services/http'

describe('HTTP request security', () => {
  it('adds the CSRF proof header to unsafe methods', () => {
    expect(buildOptions({ method: 'POST', body: { value: 1 } })).toEqual({
      method: 'POST',
      body: { value: 1 },
      credentials: 'include',
      retry: false,
      headers: { 'X-EUFrame-CSRF': '1' }
    })
  })

  it('does not add the CSRF header to safe reads', () => {
    expect(buildOptions({ method: 'GET' })).toEqual({
      method: 'GET',
      credentials: 'include',
      retry: false
    })
  })

  it('preserves an explicitly supplied proof header', () => {
    expect(buildOptions({
      method: 'DELETE',
      headers: { 'X-EUFrame-CSRF': 'custom' }
    }).headers).toEqual({ 'X-EUFrame-CSRF': 'custom' })
  })
})
