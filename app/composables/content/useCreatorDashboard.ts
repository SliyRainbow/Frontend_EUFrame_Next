import { computed, ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import {
  fetchCreatorDashboard,
  type CreatorDashboard,
  type CreatorDashboardOptions
} from '../../features/content/api/content-creator-dashboard'

export interface UseCreatorDashboardOptions {
  fetchDashboard?: (options?: CreatorDashboardOptions) => Promise<CreatorDashboard>
}

export function useCreatorDashboard(options: UseCreatorDashboardOptions = {}) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const fetchDashboard = options.fetchDashboard ?? fetchCreatorDashboard

  const dashboard = ref<CreatorDashboard | null>(null)
  const pending = ref(false)
  const error = ref<unknown>(null)
  const { sessionKey } = useAuthSession()
  const reads = useRequestScope(sessionKey)
  watch(sessionKey, () => { dashboard.value = null; pending.value = false; error.value = null }, { flush: 'sync' })

  const hasWorks = computed(() => {
    const counts = dashboard.value?.statusCounts
    return counts ? Object.values(counts).some(count => count > 0) : false
  })

  async function load() {
    const request = reads.begin(true)
    pending.value = true
    error.value = null
    try {
      const result = await fetchDashboard({ apiBase, signal: request.signal })
      if (!request.current()) return null
      dashboard.value = result
      return dashboard.value
    } catch (caught) {
      if (!request.current()) return null
      error.value = caught
      throw caught
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  return { dashboard, pending, error, hasWorks, load }
}
