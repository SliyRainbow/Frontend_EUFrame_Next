import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { ApiError } from '../../services/http'
import { batchDeleteMediaAssets, deleteMediaAsset, listMediaAssets, renameMediaAsset } from '../../features/media/api/assets'
import {
  MEDIA_BATCH_DELETE_LIMIT,
  MEDIA_KEYWORD_MAX_LENGTH,
  isMediaAssetProtected,
  type MediaAssetBatchDeleteResult,
  type MediaAssetKind,
  type MediaAssetStatus,
  type MediaAssetSummary
} from '../../features/media/model/asset'

export function useMediaLibrary() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { sessionKey, isAuthenticated } = useAuthSession()
  const kind = ref<MediaAssetKind | ''>('')
  const status = ref<MediaAssetStatus>('READY')
  const keyword = ref('')
  const identity = computed(() => JSON.stringify([sessionKey.value, kind.value, status.value, keyword.value]))
  const scope = useRequestScope(identity)
  const items = ref<MediaAssetSummary[]>([])
  const nextCursor = ref<string>()
  const pending = ref(false)
  const mutating = ref(false)
  const error = shallowRef<unknown>(null)
  const selectedIds = ref<string[]>([])

  const selectedIdSet = computed(() => new Set(selectedIds.value))
  const selectableItems = computed(() => items.value.filter(asset => !isMediaAssetProtected(asset)))
  const cappedSelectableItems = computed(() => selectableItems.value.slice(0, MEDIA_BATCH_DELETE_LIMIT))
  const selectedCount = computed(() => selectedIds.value.length)
  const allUnusedSelected = computed(() =>
    cappedSelectableItems.value.length > 0 && cappedSelectableItems.value.every(asset => selectedIdSet.value.has(asset.id))
  )

  function clearSelection() {
    selectedIds.value = []
  }

  function isSelected(assetId: string): boolean {
    return selectedIdSet.value.has(assetId)
  }

  function toggleSelection(asset: MediaAssetSummary): boolean {
    if (isMediaAssetProtected(asset)) return false
    if (selectedIdSet.value.has(asset.id)) {
      selectedIds.value = selectedIds.value.filter(id => id !== asset.id)
      return true
    }
    if (selectedIds.value.length >= MEDIA_BATCH_DELETE_LIMIT) return false
    selectedIds.value = [...selectedIds.value, asset.id]
    return true
  }

  function toggleSelectAllUnused() {
    if (allUnusedSelected.value) {
      clearSelection()
      return
    }
    selectedIds.value = cappedSelectableItems.value.map(asset => asset.id)
  }

  async function load(append = false) {
    if (append && (pending.value || mutating.value || !nextCursor.value)) return
    const cursor = append ? nextCursor.value : undefined
    const request = scope.begin(true)
    if (!append) { items.value = []; nextCursor.value = undefined; clearSelection() }
    pending.value = false
    error.value = null
    if (!isAuthenticated.value) { request.finish(); return }
    pending.value = true
    try {
      const normalizedKeyword = keyword.value.trim().slice(0, MEDIA_KEYWORD_MAX_LENGTH)
      const page = await listMediaAssets(
        { kind: kind.value || undefined, status: status.value, ...(normalizedKeyword ? { keyword: normalizedKeyword } : {}), cursor, size: 30 },
        { apiBase, signal: request.signal }
      )
      if (!request.current()) return
      const existing = new Set(items.value.map(item => item.id))
      items.value = append ? [...items.value, ...page.items.filter(item => !existing.has(item.id))] : page.items
      nextCursor.value = page.nextCursor
    } catch (failure) {
      if (failure instanceof ApiError) failure.silent = true
      if (request.current()) error.value = failure
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  async function mutate(assetId: string, filename?: string): Promise<boolean> {
    if (pending.value || mutating.value || !isAuthenticated.value) return false
    const request = scope.begin()
    mutating.value = true
    try {
      if (filename === undefined) await deleteMediaAsset(assetId, { apiBase, signal: request.signal })
      else await renameMediaAsset(assetId, filename, { apiBase, signal: request.signal })
      if (!request.current()) return false
      if (filename === undefined) {
        items.value = items.value.filter(item => item.id !== assetId)
        selectedIds.value = selectedIds.value.filter(id => id !== assetId)
      } else {
        items.value = items.value.map(item => item.id === assetId ? { ...item, originalFilename: filename.trim() } : item)
      }
      return true
    } catch (failure) {
      if (failure instanceof ApiError) failure.silent = true
      if (request.current()) throw failure
      return false
    } finally {
      if (request.current()) mutating.value = false
      request.finish()
    }
  }

  async function batchRemove(assetIds?: readonly string[]): Promise<MediaAssetBatchDeleteResult | null> {
    const targets = (assetIds ?? selectedIds.value).slice(0, MEDIA_BATCH_DELETE_LIMIT)
    if (!targets.length || pending.value || mutating.value || !isAuthenticated.value) return null
    const request = scope.begin()
    mutating.value = true
    try {
      const result = await batchDeleteMediaAssets(targets, { apiBase, signal: request.signal })
      if (!request.current()) return null
      const succeededSet = new Set(result.succeeded)
      if (succeededSet.size > 0) {
        items.value = items.value.filter(item => !succeededSet.has(item.id))
      }
      clearSelection()
      return result
    } catch (failure) {
      if (failure instanceof ApiError) failure.silent = true
      if (request.current()) throw failure
      return null
    } finally {
      if (request.current()) mutating.value = false
      request.finish()
    }
  }

  watch(identity, () => { mutating.value = false; clearSelection(); void load() }, { flush: 'sync' })
  onMounted(() => { void load() })
  return {
    identity,
    kind,
    status,
    keyword,
    items,
    nextCursor,
    pending,
    mutating,
    error,
    selectedIds,
    selectableItems,
    selectedCount,
    allUnusedSelected,
    isSelected,
    toggleSelection,
    toggleSelectAllUnused,
    clearSelection,
    load,
    rename: (id: string, filename: string) => mutate(id, filename),
    remove: (id: string) => mutate(id),
    batchRemove
  }
}
