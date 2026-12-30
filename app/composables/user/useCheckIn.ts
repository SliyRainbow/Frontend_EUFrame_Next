import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useNuxtApp, useRuntimeConfig } from '#imports'
import {
  fetchSignInCalendar,
  performSignIn
} from '../../features/user/api/growth'
import type { Fetcher } from '../../services/http'
import { useCheckInClientRuntime } from '../../runtime/checkIn.client'
import { useCheckInStore } from '../../stores/checkIn'
import { useAuthSession } from '../auth/useAuthSession'

export interface UseCheckInOptions {
  fetcher?: Fetcher
  apiBase?: string
}

function currentAccountId(): string | null {
  const id = useAuthSession().currentUser.value?.id
  return id == null ? null : String(id)
}

export function useCheckIn(options: UseCheckInOptions = {}) {
  /** 从 Nuxt 实例读取全局翻译器，支持组件与客户端插件等非 setup 调用上下文。 */
  const nuxtApp = useNuxtApp() as { $i18n?: { t(key: string): string } }
  const t = (key: string): string => nuxtApp.$i18n?.t(key) ?? key
  const store = useCheckInStore()
  const state = storeToRefs(store)
  const auth = useAuthSession()
  const config = useRuntimeConfig()
  const runtime = useCheckInClientRuntime()

  const hasOverrides = Boolean(options.fetcher || options.apiBase !== undefined)
  if (hasOverrides) {
    runtime.transportOverridesEnabled = true
    if (options.fetcher) runtime.fetcher = options.fetcher
    if (options.apiBase !== undefined) runtime.apiBase = options.apiBase
  } else if (!runtime.transportOverridesEnabled) {
    runtime.apiBase = config.public.apiBase as string | undefined
  }

  function buildServiceOptions() {
    const result: UseCheckInOptions = {}
    if (runtime.fetcher) result.fetcher = runtime.fetcher
    if (runtime.apiBase) result.apiBase = runtime.apiBase
    return result
  }

  async function loadCalendar(year?: number, month?: number) {
    if (typeof window === 'undefined') return
    const accountId = currentAccountId()
    if (!auth.isAuthenticated.value || !accountId) {
      store.resetForAccount()
      return
    }
    const epoch = runtime.accountEpoch
    store.pending = true
    store.error = null
    try {
      const calendar = await fetchSignInCalendar({ year, month }, buildServiceOptions())
      if (epoch === runtime.accountEpoch && accountId === currentAccountId()) store.calendar = calendar
    } catch (error) {
      if (epoch === runtime.accountEpoch && accountId === currentAccountId()) store.error = error
    } finally {
      if (epoch === runtime.accountEpoch && accountId === currentAccountId()) store.pending = false
    }
  }

  async function ensureReady() {
    if (typeof window === 'undefined') return
    const accountId = currentAccountId()
    if (!auth.isAuthenticated.value || !accountId) return
    if (store.initializedUserId === accountId && store.calendar) return
    if (runtime.readyPromise && runtime.readyUserId === accountId) return runtime.readyPromise

    if (store.initializedUserId && store.initializedUserId !== accountId) reset()
    const epoch = runtime.accountEpoch
    runtime.readyUserId = accountId
    const promise = (async () => {
      await loadCalendar()
      if (epoch === runtime.accountEpoch && accountId === currentAccountId()) store.initializedUserId = accountId
    })().finally(() => {
      if (runtime.readyPromise === promise) {
        runtime.readyPromise = null
        runtime.readyUserId = null
      }
    })
    runtime.readyPromise = promise
    return promise
  }

  async function signIn() {
    if (typeof window === 'undefined' || !auth.isAuthenticated.value) throw new Error(t('common.errors.notLoggedIn'))
    const accountId = currentAccountId()
    if (!accountId) throw new Error(t('common.errors.notLoggedIn'))
    const epoch = runtime.accountEpoch
    store.pending = true
    store.error = null
    try {
      const result = await performSignIn(buildServiceOptions())
      if (epoch !== runtime.accountEpoch || accountId !== currentAccountId()) return result
      store.lastResult = result
      store.applyOptimisticSignIn(result)
      return result
    } catch (error) {
      if (epoch === runtime.accountEpoch && accountId === currentAccountId()) store.error = error
      throw error
    } finally {
      if (epoch === runtime.accountEpoch && accountId === currentAccountId()) store.pending = false
    }
  }

  function reset() {
    runtime.accountEpoch += 1
    runtime.readyPromise = null
    runtime.readyUserId = null
    store.resetForAccount()
  }

  return {
    ...state,
    canSignIn: computed(() => store.canSignIn),
    loadCalendar,
    ensureReady,
    signIn,
    clearCalendar: reset
  }
}
