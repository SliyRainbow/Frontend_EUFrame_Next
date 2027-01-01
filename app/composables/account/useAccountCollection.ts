/**
 * 账号安全与开发者中心集合资源的共享读写状态编排。
 *
 * 统一封装双请求作用域（读/写隔离）、鉴权门禁、`ApiError.silent` 静默标记、
 * 写后重载以及 `sessionKey` 同步切换时的状态重置。
 */
import { onMounted, ref, watch, type Ref } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { ApiError } from '../../services/http'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { resolveErrorMessage } from '../../utils/errorMessage'

export interface AccountCollectionRequestOptions {
  apiBase: string
  signal: AbortSignal
}

export interface UseAccountCollectionOptions<T> {
  loadItems(options: AccountCollectionRequestOptions): Promise<T[]>
  loadErrorKey: string
  onReset?(): void
}

export function useAccountCollection<T>(options: UseAccountCollectionOptions<T>) {
  const { t } = useI18n()
  const apiBase = useRuntimeConfig().public.apiBase as string
  const { sessionKey, isAuthenticated } = useAuthSession()
  const reads = useRequestScope(sessionKey)
  const writes = useRequestScope(sessionKey)
  const items = ref([]) as Ref<T[]>
  const loading = ref(true)
  const saving = ref(false)
  const loadError = ref('')
  const saveError = ref('')

  async function load() {
    if (!isAuthenticated.value) return
    const request = reads.begin(true)
    loading.value = true
    loadError.value = ''
    try {
      const result = await options.loadItems({ apiBase, signal: request.signal })
      if (request.current()) items.value = result
    } catch (error) {
      if (error instanceof ApiError) error.silent = true
      if (request.current()) loadError.value = resolveErrorMessage(error, t, options.loadErrorKey)
    } finally {
      if (request.current()) loading.value = false
      request.finish()
    }
  }

  async function runWrite<R = unknown>(
    action: (requestOptions: AccountCollectionRequestOptions) => Promise<R>,
    fallbackErrorKey: string,
    onSuccess?: (result: R) => void
  ) {
    if (saving.value || !isAuthenticated.value) return false
    const request = writes.begin()
    saving.value = true
    saveError.value = ''
    try {
      const result = await action({ apiBase, signal: request.signal })
      if (!request.current()) return false
      onSuccess?.(result)
      await load()
      return request.current()
    } catch (error) {
      if (error instanceof ApiError) error.silent = true
      if (request.current()) saveError.value = resolveErrorMessage(error, t, fallbackErrorKey)
      return false
    } finally {
      if (request.current()) saving.value = false
      request.finish()
    }
  }

  watch(sessionKey, () => {
    items.value = []
    options.onReset?.()
    saving.value = false
    saveError.value = ''
    loadError.value = ''
    if (import.meta.client) void load()
  }, { flush: 'sync' })

  onMounted(load)
  return { items, loading, saving, loadError, saveError, load, runWrite }
}
