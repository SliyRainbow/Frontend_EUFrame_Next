import { computed, isRef, ref, watch, type Ref } from 'vue'

export interface UseContentDetailOptions<T, O extends object> {
  fetcher: (id: string, options?: O) => Promise<T>
  createEmpty: (id: string) => T
  requestOptions?: O
  initialDetail?: T | Ref<T | null | undefined>
  autoLoadOnIdChange?: boolean
}

export function useContentDetail<T, O extends object = Record<string, unknown>>(id: string | Ref<string>, options: UseContentDetailOptions<T, O>) {
  const currentId = computed(() => typeof id === 'string' ? id : id.value)
  const initialDetail = computed(() => isRef(options.initialDetail) ? options.initialDetail.value : options.initialDetail)
  const detail = ref<T>(initialDetail.value ?? options.createEmpty(currentId.value)) as Ref<T>
  const pending = ref(false)
  const error = ref<unknown>(null)
  const loaded = ref(Boolean(initialDetail.value))
  let requestGeneration = 0
  let activeRequest: Promise<void> | null = null
  let activeRequestId: string | null = null

  function load() {
    const requestedId = currentId.value
    if (activeRequest && activeRequestId === requestedId) return activeRequest

    const generation = ++requestGeneration
    pending.value = true
    error.value = null
    activeRequestId = requestedId
    let request!: Promise<void>
    // eslint-disable-next-line prefer-const -- the promise compares itself in finally
    request = (async () => {
      try {
        const result = await options.fetcher(requestedId, options.requestOptions)
        if (generation !== requestGeneration || requestedId !== currentId.value) return
        detail.value = result
        loaded.value = true
      } catch (err) {
        if (generation !== requestGeneration || requestedId !== currentId.value) return
        error.value = err
      } finally {
        if (generation === requestGeneration) pending.value = false
        if (activeRequest === request) {
          activeRequest = null
          activeRequestId = null
        }
      }
    })()
    activeRequest = request
    return request
  }

  watch(initialDetail, (next) => {
    if (!next || String((next as { id?: unknown }).id ?? '') !== currentId.value) return
    requestGeneration++
    detail.value = next
    error.value = null
    loaded.value = true
    pending.value = false
  })

  watch(currentId, (next, previous) => {
    if (next === previous) return
    requestGeneration++
    const injected = initialDetail.value
    const matches = Boolean(injected) && String((injected as { id?: unknown }).id ?? '') === next
    detail.value = matches ? injected as T : options.createEmpty(next)
    error.value = null
    loaded.value = matches
    pending.value = false
    if (!matches && options.autoLoadOnIdChange !== false) void load()
  })

  return { detail, pending, error, loaded, load }
}
