import { computed, ref } from 'vue'
import { useRuntimeConfig } from '#imports'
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

  const hasWorks = computed(() => {
    const counts = dashboard.value?.statusCounts
    return counts ? Object.values(counts).some(count => count > 0) : false
  })

  async function load() {
    pending.value = true
    error.value = null
    try {
      dashboard.value = await fetchDashboard({ apiBase })
      return dashboard.value
    } catch (caught) {
      error.value = caught
      throw caught
    } finally {
      pending.value = false
    }
  }

  return { dashboard, pending, error, hasWorks, load }
}
