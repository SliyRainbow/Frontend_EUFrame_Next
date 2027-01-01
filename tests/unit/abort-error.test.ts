import { describe, expect, it } from 'vitest'
import { isAbortError } from '../../app/utils/abortError'

describe('isAbortError', () => {
  it('matches DOMException with AbortError name', () => {
    expect(isAbortError(new DOMException('The operation was aborted.', 'AbortError'))).toBe(true)
  })

  it('matches plain Error instances whose name is AbortError', () => {
    const err = Object.assign(new Error('Upload aborted'), { name: 'AbortError' })
    expect(isAbortError(err)).toBe(true)
  })

  it('matches plain objects with name set to AbortError', () => {
    expect(isAbortError({ name: 'AbortError' })).toBe(true)
    expect(isAbortError(Object.assign(Object.create(null), { name: 'AbortError' }))).toBe(true)
  })

  it('matches wrapped errors whose direct cause is an AbortError', () => {
    const domCause = new DOMException('Aborted', 'AbortError')
    const errorCause = Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' })
    const plainCause = { name: 'AbortError' }

    expect(isAbortError(Object.assign(new Error('Fetch failed'), { cause: domCause }))).toBe(true)
    expect(isAbortError(Object.assign(new Error('Fetch failed'), { cause: errorCause }))).toBe(true)
    expect(isAbortError({ name: 'FetchError', cause: plainCause })).toBe(true)
  })

  it('rejects non-abort errors and non-abort causes', () => {
    expect(isAbortError(new Error('Network down'))).toBe(false)
    expect(isAbortError(new DOMException('Timed out', 'TimeoutError'))).toBe(false)
    expect(isAbortError({ name: 'TypeError' })).toBe(false)
    expect(isAbortError({})).toBe(false)
    expect(isAbortError({ cause: new Error('Not an abort') })).toBe(false)
    expect(isAbortError({ cause: null })).toBe(false)
    expect(isAbortError({ cause: 'AbortError' })).toBe(false)
    // Only direct cause is inspected
    expect(isAbortError({ cause: { cause: { name: 'AbortError' } } })).toBe(false)
  })

  it('rejects primitives, null, undefined, and functions', () => {
    expect(isAbortError(null)).toBe(false)
    expect(isAbortError(undefined)).toBe(false)
    expect(isAbortError('AbortError')).toBe(false)
    expect(isAbortError(0)).toBe(false)
    expect(isAbortError(42)).toBe(false)
    expect(isAbortError(true)).toBe(false)
    expect(isAbortError(false)).toBe(false)
    expect(isAbortError(Symbol('AbortError'))).toBe(false)
    expect(isAbortError(() => 'AbortError')).toBe(false)
  })

  it('narrows matched values to object for WeakSet<object> storage without casts', () => {
    const seen = new WeakSet<object>()
    const reason: unknown = new DOMException('Playback interrupted', 'AbortError')
    if (isAbortError(reason)) {
      seen.add(reason)
    }
    expect(seen.has(reason as object)).toBe(true)
  })
})
