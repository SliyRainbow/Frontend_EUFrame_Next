import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readLocalJson, removeLocalJson, writeLocalJson } from '../../app/utils/localStorageJson'

describe('localStorageJson', () => {
  const storageKey = 'euframe_test_local_json'

  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    window.localStorage.clear()
  })

  it('writes and reads JSON values round-trip', () => {
    const payload = { theme: 'sepia', fontSize: 'lg', nested: [1, 2, 3] }
    writeLocalJson(storageKey, payload)
    expect(readLocalJson(storageKey)).toEqual(payload)
  })

  it('removes stored keys cleanly and ignores missing keys', () => {
    writeLocalJson(storageKey, { active: true })
    expect(readLocalJson(storageKey)).toEqual({ active: true })

    removeLocalJson(storageKey)
    expect(readLocalJson(storageKey)).toBeNull()
    expect(() => removeLocalJson(storageKey)).not.toThrow()
  })

  it('returns null when key is missing or contains invalid JSON', () => {
    expect(readLocalJson(storageKey)).toBeNull()

    window.localStorage.setItem(storageKey, '{not valid json')
    expect(readLocalJson(storageKey)).toBeNull()
  })

  it('swallows errors when localStorage throws during read, write, or remove', () => {
    vi.spyOn(window.localStorage, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    vi.spyOn(window.localStorage, 'removeItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })

    expect(() => writeLocalJson(storageKey, { a: 1 })).not.toThrow()
    expect(readLocalJson(storageKey)).toBeNull()
    expect(() => removeLocalJson(storageKey)).not.toThrow()
  })

  it('is SSR-safe when window is undefined', () => {
    vi.stubGlobal('window', undefined)

    expect(() => writeLocalJson(storageKey, { a: 1 })).not.toThrow()
    expect(readLocalJson(storageKey)).toBeNull()
    expect(() => removeLocalJson(storageKey)).not.toThrow()
  })
})
