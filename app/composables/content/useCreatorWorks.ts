import { computed, ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import {
  CREATOR_WORKS_BATCH_LIMIT,
  CREATOR_WORKS_KEYWORD_MAX_LENGTH,
  batchDeleteCreatorWorks,
  batchUpdateCreatorWorksStatus,
  fetchCreatorWorks,
  type CreatorContentType,
  type CreatorDashboardOptions,
  type CreatorWorkBatchResult,
  type CreatorWorkBatchTargetItem,
  type CreatorWorkItem,
  type CreatorWorksQuery,
  type CreatorWorksSort,
  type CreatorWorkStatus
} from '../../features/content/api/creatorDashboard'
import { ApiError, type SpringPage } from '../../services/http'

export interface UseCreatorWorksOptions {
  fetchWorks?: (query?: CreatorWorksQuery, options?: CreatorDashboardOptions) => Promise<SpringPage<CreatorWorkItem>>
  batchDelete?: (items: readonly CreatorWorkBatchTargetItem[], options?: CreatorDashboardOptions) => Promise<CreatorWorkBatchResult>
  batchUpdateStatus?: (status: CreatorWorkStatus, items: readonly CreatorWorkBatchTargetItem[], options?: CreatorDashboardOptions) => Promise<CreatorWorkBatchResult>
  initialSize?: number
}

const ARCHIVABLE_STATUSES = new Set<CreatorWorkStatus>(['PUBLISHED', 'DRAFT', 'REJECTED'])
const DRAFTABLE_STATUSES = new Set<CreatorWorkStatus>(['ARCHIVED', 'IN_REVIEW', 'REJECTED'])

export function useCreatorWorks(options: UseCreatorWorksOptions = {}) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const fetchWorks = options.fetchWorks ?? fetchCreatorWorks
  const runBatchDelete = options.batchDelete ?? batchDeleteCreatorWorks
  const runBatchUpdateStatus = options.batchUpdateStatus ?? batchUpdateCreatorWorksStatus

  const page = ref<SpringPage<CreatorWorkItem> | null>(null)
  const type = ref<CreatorContentType | undefined>()
  const status = ref<CreatorWorkStatus | undefined>()
  const sort = ref<CreatorWorksSort>('UPDATED')
  const keyword = ref('')
  const currentPage = ref(1)
  const pageSize = ref(options.initialSize ?? 20)
  const pending = ref(false)
  const batchPending = ref(false)
  const error = ref<unknown>(null)
  const selectedIds = ref<string[]>([])
  const { sessionKey } = useAuthSession()
  const reads = useRequestScope(sessionKey)
  watch(sessionKey, () => {
    page.value = null
    selectedIds.value = []
    pending.value = false
    error.value = null
  }, { flush: 'sync' })

  const items = computed(() => page.value?.content ?? [])
  const totalElements = computed(() => page.value?.totalElements ?? 0)
  const totalPages = computed(() => page.value?.totalPages ?? 0)

  const selectedIdSet = computed(() => new Set(selectedIds.value))
  const selectedItems = computed(() => items.value.filter(item => selectedIdSet.value.has(item.id)))
  const selectedCount = computed(() => selectedItems.value.length)
  const selectablePageItems = computed(() => items.value.slice(0, CREATOR_WORKS_BATCH_LIMIT))
  const allSelected = computed(() =>
    selectablePageItems.value.length > 0 && selectablePageItems.value.every(item => selectedIdSet.value.has(item.id))
  )
  const indeterminate = computed(() => selectedCount.value > 0 && !allSelected.value)
  const canBulkArchive = computed(() => selectedItems.value.some(item => ARCHIVABLE_STATUSES.has(item.status)))
  const canBulkMoveToDraft = computed(() => selectedItems.value.some(item => DRAFTABLE_STATUSES.has(item.status)))

  function clearSelection() {
    selectedIds.value = []
  }

  function isSelected(id: string): boolean {
    return selectedIdSet.value.has(id)
  }

  function toggleSelection(id: string): boolean {
    if (selectedIdSet.value.has(id)) {
      selectedIds.value = selectedIds.value.filter(selectedId => selectedId !== id)
      return true
    }
    if (selectedIds.value.length >= CREATOR_WORKS_BATCH_LIMIT) {
      return false
    }
    selectedIds.value = [...selectedIds.value, id]
    return true
  }

  function toggleSelectAll() {
    if (allSelected.value) {
      clearSelection()
      return
    }
    selectedIds.value = selectablePageItems.value.map(item => item.id)
  }

  async function load(query: CreatorWorksQuery = {}) {
    if ('type' in query) type.value = query.type
    if ('status' in query) status.value = query.status
    if (query.sort !== undefined) sort.value = query.sort
    if ('keyword' in query) keyword.value = (query.keyword ?? '').trim().slice(0, CREATOR_WORKS_KEYWORD_MAX_LENGTH)
    if (query.page !== undefined) currentPage.value = query.page
    if (query.size !== undefined) pageSize.value = query.size

    const request = reads.begin(true)
    if (!request.current()) {
      request.finish()
      return null
    }
    pending.value = true
    error.value = null
    try {
      const normalizedKeyword = keyword.value.trim().slice(0, CREATOR_WORKS_KEYWORD_MAX_LENGTH)
      const result = await fetchWorks({
        type: type.value,
        status: status.value,
        sort: sort.value,
        ...(normalizedKeyword ? { keyword: normalizedKeyword } : {}),
        page: currentPage.value,
        size: pageSize.value
      }, { apiBase, signal: request.signal })
      if (!request.current()) return null
      page.value = result
      const visibleIds = new Set((result.content ?? []).map(item => item.id))
      if (selectedIds.value.some(id => !visibleIds.has(id))) {
        selectedIds.value = selectedIds.value.filter(id => visibleIds.has(id))
      }
      return page.value
    } catch (caught) {
      if (!request.current()) {
        if (caught instanceof ApiError) caught.silent = true
        return null
      }
      error.value = caught
      throw caught
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  function setType(next?: CreatorContentType) {
    type.value = next
    currentPage.value = 1
    clearSelection()
    return load()
  }

  function setStatus(next?: CreatorWorkStatus) {
    status.value = next
    currentPage.value = 1
    clearSelection()
    return load()
  }

  function setSort(next: CreatorWorksSort) {
    sort.value = next
    currentPage.value = 1
    clearSelection()
    return load()
  }

  function setKeyword(next: string) {
    keyword.value = next.trim().slice(0, CREATOR_WORKS_KEYWORD_MAX_LENGTH)
    currentPage.value = 1
    clearSelection()
    return load()
  }

  function goToPage(next: number) {
    currentPage.value = next
    clearSelection()
    return load()
  }

  async function batchDeleteSelected(): Promise<CreatorWorkBatchResult> {
    const targets: CreatorWorkBatchTargetItem[] = selectedItems.value
      .slice(0, CREATOR_WORKS_BATCH_LIMIT)
      .map(item => ({ id: item.id, expectedVersion: item.version }))
    if (!targets.length) return { succeeded: [], failed: [] }

    const previousCount = items.value.length
    batchPending.value = true
    try {
      const result = await runBatchDelete(targets, { apiBase })
      clearSelection()
      if (result.succeeded.length > 0 && result.succeeded.length >= previousCount && currentPage.value > 1) {
        currentPage.value -= 1
      }
      await load()
      return result
    } finally {
      batchPending.value = false
    }
  }

  async function batchUpdateSelectedStatus(nextStatus: CreatorWorkStatus): Promise<CreatorWorkBatchResult> {
    const targets: CreatorWorkBatchTargetItem[] = selectedItems.value
      .slice(0, CREATOR_WORKS_BATCH_LIMIT)
      .map(item => ({ id: item.id, expectedVersion: item.version }))
    if (!targets.length) return { succeeded: [], failed: [] }

    batchPending.value = true
    try {
      const result = await runBatchUpdateStatus(nextStatus, targets, { apiBase })
      clearSelection()
      await load()
      return result
    } finally {
      batchPending.value = false
    }
  }

  return {
    page,
    items,
    type,
    status,
    sort,
    keyword,
    currentPage,
    pageSize,
    totalElements,
    totalPages,
    pending,
    batchPending,
    error,
    selectedIds,
    selectedItems,
    selectedCount,
    allSelected,
    indeterminate,
    canBulkArchive,
    canBulkMoveToDraft,
    isSelected,
    toggleSelection,
    toggleSelectAll,
    clearSelection,
    load,
    setType,
    setStatus,
    setSort,
    setKeyword,
    goToPage,
    batchDeleteSelected,
    batchUpdateSelectedStatus
  }
}
