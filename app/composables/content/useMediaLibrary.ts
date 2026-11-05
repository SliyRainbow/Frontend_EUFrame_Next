import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { ApiError } from '../../services/http'
import { deleteMediaAsset, listMediaAssets, renameMediaAsset } from '../../features/content/api/content-media-assets'
import type { MediaAssetKind, MediaAssetStatus, MediaAssetSummary } from '../../features/content/model/media-asset'

export function useMediaLibrary() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { sessionKey, isAuthenticated } = useAuthSession()
  const kind = ref<MediaAssetKind | ''>('')
  const status = ref<MediaAssetStatus>('READY')
  const identity = computed(() => JSON.stringify([sessionKey.value, kind.value, status.value]))
  const scope = useRequestScope(identity)
  const items = ref<MediaAssetSummary[]>([])
  const nextCursor = ref<string>()
  const pending = ref(false)
  const mutating = ref(false)
  const error = shallowRef<unknown>(null)

  async function load(append = false) {
    if (append && (pending.value || mutating.value || !nextCursor.value)) return
    const cursor = append ? nextCursor.value : undefined
    const request = scope.begin(true)
    if (!append) { items.value = []; nextCursor.value = undefined }
    pending.value = false
    error.value = null
    if (!isAuthenticated.value) { request.finish(); return }
    pending.value = true
    try {
      const page = await listMediaAssets({ kind: kind.value || undefined, status: status.value, cursor, size: 30 }, { apiBase, signal: request.signal })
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
      items.value = filename === undefined ? items.value.filter(item => item.id !== assetId)
        : items.value.map(item => item.id === assetId ? { ...item, originalFilename: filename.trim() } : item)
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

  watch(identity, () => { mutating.value = false; void load() }, { flush: 'sync' })
  onMounted(() => { void load() })
  return { identity, kind, status, items, nextCursor, pending, mutating, error, load,
    rename: (id: string, filename: string) => mutate(id, filename), remove: (id: string) => mutate(id) }
}
