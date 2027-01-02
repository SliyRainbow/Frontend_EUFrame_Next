import { ref, type Ref } from 'vue'
import { useDebouncedTimer } from './useDebouncedTimer'

export interface DebouncedKeywordSearchOptions {
  delayMs: number
  maxLength: number
  initialValue?: string
  onSearch: (keyword: string) => void
}

export interface DebouncedKeywordSearch {
  keywordInput: Ref<string>
  onInput(value: string): void
  onSubmit(value: string): void
  cancel(): void
  setKeyword(value: string): void
}

/** Manages clamped keyword input state with debounced search scheduling and immediate submit cancellation. */
export function useDebouncedKeywordSearch(options: DebouncedKeywordSearchOptions): DebouncedKeywordSearch {
  const clamp = (value: string) => value.slice(0, options.maxLength)
  const keywordInput = ref(clamp(options.initialValue ?? ''))
  const { schedule, cancel } = useDebouncedTimer(options.delayMs)

  function onInput(value: string) {
    const clamped = clamp(value)
    keywordInput.value = clamped
    schedule(() => {
      options.onSearch(clamped)
    })
  }

  function onSubmit(value: string) {
    cancel()
    const clamped = clamp(value)
    keywordInput.value = clamped
    options.onSearch(clamped)
  }

  function setKeyword(value: string) {
    cancel()
    keywordInput.value = clamp(value)
  }

  return {
    keywordInput,
    onInput,
    onSubmit,
    cancel,
    setKeyword
  }
}
