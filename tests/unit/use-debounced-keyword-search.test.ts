import { effectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDebouncedKeywordSearch } from '../../app/composables/ui/useDebouncedKeywordSearch'

describe('useDebouncedKeywordSearch', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('initializes keywordInput empty by default and clamps initialValue to maxLength', () => {
    const scope = effectScope()
    const defaultSearch = scope.run(() => useDebouncedKeywordSearch({
      delayMs: 300,
      maxLength: 5,
      onSearch: vi.fn()
    }))!
    const seededSearch = scope.run(() => useDebouncedKeywordSearch({
      delayMs: 300,
      maxLength: 5,
      initialValue: 'abcdefg',
      onSearch: vi.fn()
    }))!

    expect(defaultSearch.keywordInput.value).toBe('')
    expect(seededSearch.keywordInput.value).toBe('abcde')

    scope.stop()
  })

  it('clamps input and invokes onSearch only after delayMs with the latest value', () => {
    const scope = effectScope()
    const onSearch = vi.fn()
    const search = scope.run(() => useDebouncedKeywordSearch({
      delayMs: 300,
      maxLength: 6,
      onSearch
    }))!

    search.onInput('hello')
    expect(search.keywordInput.value).toBe('hello')
    vi.advanceTimersByTime(200)
    expect(onSearch).not.toHaveBeenCalled()

    search.onInput('abcdefghij')
    expect(search.keywordInput.value).toBe('abcdef')
    vi.advanceTimersByTime(299)
    expect(onSearch).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(onSearch).toHaveBeenCalledTimes(1)
    expect(onSearch).toHaveBeenCalledWith('abcdef')

    scope.stop()
  })

  it('cancels any pending debounced search and invokes onSearch immediately on submit', () => {
    const scope = effectScope()
    const onSearch = vi.fn()
    const search = scope.run(() => useDebouncedKeywordSearch({
      delayMs: 300,
      maxLength: 8,
      onSearch
    }))!

    search.onInput('pending')
    vi.advanceTimersByTime(150)
    expect(onSearch).not.toHaveBeenCalled()

    search.onSubmit('submitted-value')
    expect(search.keywordInput.value).toBe('submitte')
    expect(onSearch).toHaveBeenCalledTimes(1)
    expect(onSearch).toHaveBeenCalledWith('submitte')

    vi.advanceTimersByTime(500)
    expect(onSearch).toHaveBeenCalledTimes(1)

    scope.stop()
  })

  it('cancels pending searches via cancel() without modifying keywordInput', () => {
    const scope = effectScope()
    const onSearch = vi.fn()
    const search = scope.run(() => useDebouncedKeywordSearch({
      delayMs: 300,
      maxLength: 20,
      onSearch
    }))!

    search.onInput('draft')
    vi.advanceTimersByTime(100)
    search.cancel()

    expect(search.keywordInput.value).toBe('draft')
    vi.advanceTimersByTime(500)
    expect(onSearch).not.toHaveBeenCalled()

    scope.stop()
  })

  it('supports reset and external sync via setKeyword() while cancelling pending timers', () => {
    const scope = effectScope()
    const onSearch = vi.fn()
    const search = scope.run(() => useDebouncedKeywordSearch({
      delayMs: 300,
      maxLength: 5,
      onSearch
    }))!

    search.onInput('abc')
    vi.advanceTimersByTime(150)

    // External sync updates clamped input and cancels pending debounce without firing onSearch
    search.setKeyword('1234567')
    expect(search.keywordInput.value).toBe('12345')
    vi.advanceTimersByTime(500)
    expect(onSearch).not.toHaveBeenCalled()

    // Reset to empty string cancels pending debounce and clears input
    search.onInput('xyz')
    vi.advanceTimersByTime(150)
    search.setKeyword('')
    expect(search.keywordInput.value).toBe('')
    vi.advanceTimersByTime(500)
    expect(onSearch).not.toHaveBeenCalled()

    scope.stop()
  })

  it('cancels pending debounced search when the effect scope disposes', () => {
    const scope = effectScope()
    const onSearch = vi.fn()
    const search = scope.run(() => useDebouncedKeywordSearch({
      delayMs: 300,
      maxLength: 20,
      onSearch
    }))!

    search.onInput('cleanup')
    expect(vi.getTimerCount()).toBe(1)

    scope.stop()
    expect(vi.getTimerCount()).toBe(0)

    vi.advanceTimersByTime(500)
    expect(onSearch).not.toHaveBeenCalled()
  })
})
