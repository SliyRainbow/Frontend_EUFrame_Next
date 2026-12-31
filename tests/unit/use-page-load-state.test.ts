import { effectScope, ref } from 'vue'
import { usePageLoadState } from '../../app/composables/ui/usePageLoadState'

it('releases a pending page retry when the query changes and ignores the old completion', async () => {
  const key = ref('first')
  const error = ref<Error | null>(new Error('offline'))
  let finish!: () => void
  const refresh = vi.fn(() => new Promise<void>((resolve) => { finish = resolve }))
  const scope = effectScope()
  const state = scope.run(() => usePageLoadState(() => [{ key: key.value, error: error.value, loaded: true,
    pending: false, hasContent: false, refresh }]))!
  expect(state.showPageError.value).toBe(true)
  const pending = state.retry()
  await Promise.resolve()
  expect(state.pending.value).toBe(true)
  key.value = 'second'
  error.value = null
  expect(state.showPageError.value).toBe(false)
  expect(state.pending.value).toBe(false)
  finish()
  await pending
  expect(state.showPageError.value).toBe(false)
  scope.stop()
})
