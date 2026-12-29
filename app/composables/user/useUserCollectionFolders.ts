/**
 * 个人主页收藏夹列表与管理状态。
 *
 * 列表加载统一走 `GET /api/v1/users/{userId}/collections`（后端按查看者身份返回本人全部收藏夹或访客可见的公开收藏夹），
 * 创建、编辑、切换可见范围与删除仅对本人开放。
 */
import { ref } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useFeedback } from '../ui/useFeedback'
import {
  createCollectionFolder,
  deleteCollectionFolder,
  fetchUserCollectionFolders,
  updateCollectionFolder,
  type CollectionFolder,
  type CreateCollectionFolderInput,
  type UpdateCollectionFolderInput
} from '../../features/content/api/collectionFolders'

export function useUserCollectionFolders() {
  const { t } = useI18n()
  const feedback = useFeedback()
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const folders = ref<CollectionFolder[]>([])
  const pending = ref(false)
  const loaded = ref(false)
  const error = ref<unknown>(null)
  const busyFolderId = ref<string | null>(null)
  const submitting = ref(false)

  let generation = 0
  let loadedUserId: string | null = null

  async function load(userId: number | string, force = false): Promise<void> {
    const key = String(userId)
    if (!key) return
    if (!force && loaded.value && loadedUserId === key) return
    if (pending.value && loadedUserId === key && !force) return
    const current = ++generation
    loadedUserId = key
    pending.value = true
    error.value = null
    try {
      const result = await fetchUserCollectionFolders(key, { apiBase })
      if (current !== generation) return
      folders.value = result
      loaded.value = true
    } catch (err) {
      if (current !== generation) return
      error.value = err
      loaded.value = true
    } finally {
      if (current === generation) pending.value = false
    }
  }

  async function create(input: CreateCollectionFolderInput): Promise<CollectionFolder> {
    submitting.value = true
    try {
      const created = await createCollectionFolder(input, { apiBase })
      folders.value = [...folders.value, created]
      feedback.success(t('collections.manage.createdFeedback', { name: created.name }))
      return created
    } finally {
      submitting.value = false
    }
  }

  async function update(folderId: string, input: UpdateCollectionFolderInput): Promise<CollectionFolder> {
    submitting.value = true
    busyFolderId.value = folderId
    try {
      const updated = await updateCollectionFolder(folderId, input, { apiBase })
      folders.value = folders.value.map(item => (item.id === folderId ? updated : item))
      return updated
    } finally {
      submitting.value = false
      if (busyFolderId.value === folderId) busyFolderId.value = null
    }
  }

  async function toggleVisibility(folder: CollectionFolder): Promise<CollectionFolder | null> {
    if (busyFolderId.value === folder.id) return null
    const nextVisibility = folder.visibility === 'PUBLIC' ? 'PRIVATE' : 'PUBLIC'
    try {
      const updated = await update(folder.id, { visibility: nextVisibility })
      feedback.success(
        updated.visibility === 'PUBLIC'
          ? t('collections.manage.visibilityUpdatedPublic', { name: updated.name })
          : t('collections.manage.visibilityUpdatedPrivate', { name: updated.name })
      )
      return updated
    } catch (err) {
      feedback.error(err instanceof Error ? err : undefined)
      return null
    }
  }

  async function remove(folder: CollectionFolder): Promise<boolean> {
    if (folder.isDefault || busyFolderId.value === folder.id) return false
    submitting.value = true
    busyFolderId.value = folder.id
    try {
      await deleteCollectionFolder(folder.id, { apiBase })
      folders.value = folders.value.filter(item => item.id !== folder.id)
      feedback.success(t('collections.manage.deletedFeedback', { name: folder.name }))
      return true
    } catch (err) {
      feedback.error(err instanceof Error ? err : undefined)
      return false
    } finally {
      submitting.value = false
      if (busyFolderId.value === folder.id) busyFolderId.value = null
    }
  }

  function reset() {
    generation += 1
    loadedUserId = null
    folders.value = []
    pending.value = false
    loaded.value = false
    error.value = null
    busyFolderId.value = null
    submitting.value = false
  }

  return {
    folders,
    pending,
    loaded,
    error,
    busyFolderId,
    submitting,
    load,
    create,
    update,
    toggleVisibility,
    remove,
    reset
  }
}
