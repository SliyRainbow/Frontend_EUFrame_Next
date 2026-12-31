import { computed, ref, watch } from 'vue'
import { useNuxtApp, useState } from '#imports'
import { fetchAdminReportSummary } from '../../features/moderation/api/reportAdmin'
import { useAuthSession } from '../auth/useAuthSession'

const REFRESH_THROTTLE_MS = 30_000
interface BadgeState { sessionKey: string, openTotal: number, loaded: boolean, lastLoadedAt: number }
const requests = new WeakMap<object, { sessionKey: string, promise: Promise<void> }>()
const emptyState = (): BadgeState => ({ sessionKey: '', openTotal: 0, loaded: false, lastLoadedAt: 0 })

/** Shared within one Nuxt application, with responses fenced to the initiating session. */
export function useAdminReportBadge() {
  const app = useNuxtApp()
  const auth = useAuthSession()
  const sessionKey = auth.sessionKey ?? ref('guest')
  const isBackoffice = auth.isBackoffice ?? computed(() => false)
  const state = useState<BadgeState>('admin-report-badge', emptyState)
  const valid = computed(() => isBackoffice.value && state.value.sessionKey === sessionKey.value)
  const openTotal = computed(() => valid.value ? state.value.openTotal : 0)
  const loaded = computed(() => valid.value && state.value.loaded)

  function reset() {
    state.value = emptyState()
    requests.delete(app)
  }
  watch(sessionKey, reset, { flush: 'sync' })

  function load(): Promise<void> {
    if (!isBackoffice.value) {
      reset()
      return Promise.resolve()
    }
    const expected = sessionKey.value
    const current = requests.get(app)
    if (current?.sessionKey === expected) return current.promise
    const promise = fetchAdminReportSummary().then((summary) => {
      if (sessionKey.value === expected && isBackoffice.value) {
        state.value = { sessionKey: expected, openTotal: summary.openTotal, loaded: true, lastLoadedAt: Date.now() }
      }
    }).catch(() => {
      // Auxiliary badge errors are displayed by the report page, not the layout.
    }).finally(() => {
      if (requests.get(app)?.promise === promise) requests.delete(app)
    })
    requests.set(app, { sessionKey: expected, promise })
    return promise
  }

  function seed(total: number) {
    if (!isBackoffice.value) return
    state.value = {
      sessionKey: sessionKey.value,
      openTotal: Math.max(0, Number(total) || 0),
      loaded: true,
      lastLoadedAt: Date.now()
    }
  }

  return {
    openTotal,
    loaded,
    seed,
    ensureLoaded: () => loaded.value ? Promise.resolve() : load(),
    refresh: load,
    refreshIfStale: () => !loaded.value || Date.now() - state.value.lastLoadedAt >= REFRESH_THROTTLE_MS
      ? load()
      : Promise.resolve()
  }
}
