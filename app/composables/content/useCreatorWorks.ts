import { computed, ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import {
  fetchCreatorWorks,
  type CreatorContentType,
  type CreatorDashboardOptions,
  type CreatorWorkItem,
  type CreatorWorksQuery,
  type CreatorWorksSort,
  type CreatorWorkStatus
} from '../../features/content/api/content-creator-dashboard'
import type { SpringPage } from '../../services/http'

export interface UseCreatorWorksOptions {
  fetchWorks?: (query?: CreatorWorksQuery, options?: CreatorDashboardOptions) => Promise<SpringPage<CreatorWorkItem>>
  initialSize?: number
}

export function useCreatorWorks(options: UseCreatorWorksOptions = {}) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const fetchWorks = options.fetchWorks ?? fetchCreatorWorks

  const page = ref<SpringPage<CreatorWorkItem> | null>(null)
  const type = ref<CreatorContentType | undefined>()
  const status = ref<CreatorWorkStatus | undefined>()
  const sort = ref<CreatorWorksSort>('UPDATED')
  const currentPage = ref(1)
  const pageSize = ref(options.initialSize ?? 20)
  const pending = ref(false)
  const error = ref<unknown>(null)

  const items = computed(() => page.value?.content ?? [])
  const totalElements = computed(() => page.value?.totalElements ?? 0)
  const totalPages = computed(() => page.value?.totalPages ?? 0)

  async function load(query: CreatorWorksQuery = {}) {
    if ('type' in query) type.value = query.type
    if ('status' in query) status.value = query.status
    if (query.sort !== undefined) sort.value = query.sort
    if (query.page !== undefined) currentPage.value = query.page
    if (query.size !== undefined) pageSize.value = query.size

    pending.value = true
    error.value = null
    try {
      page.value = await fetchWorks({
        type: type.value,
        status: status.value,
        sort: sort.value,
        page: currentPage.value,
        size: pageSize.value
      }, { apiBase })
      return page.value
    } catch (caught) {
      error.value = caught
      throw caught
    } finally {
      pending.value = false
    }
  }

  function setType(next?: CreatorContentType) {
    type.value = next
    currentPage.value = 1
    return load()
  }

  function setStatus(next?: CreatorWorkStatus) {
    status.value = next
    currentPage.value = 1
    return load()
  }

  function setSort(next: CreatorWorksSort) {
    sort.value = next
    currentPage.value = 1
    return load()
  }

  function goToPage(next: number) {
    currentPage.value = next
    return load()
  }

  return {
    page,
    items,
    type,
    status,
    sort,
    currentPage,
    pageSize,
    totalElements,
    totalPages,
    pending,
    error,
    load,
    setType,
    setStatus,
    setSort,
    goToPage
  }
}
