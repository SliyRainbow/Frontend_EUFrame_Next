import { computed, getCurrentScope, onScopeDispose, shallowRef, triggerRef, type Ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import { registerLogoutHook } from '../auth/useAuthSession'
import type { Fetcher } from '../../services/http'
import type {
  MediaUploadPurpose,
  MediaUploadRecoveryRecord,
  MediaUploadTaskStatus
} from '../../features/media/model/upload'
import {
  findPendingMediaUploads,
  UploadTask,
  type MediaUploadApi,
  type MediaUploadXhrFactory,
  type UploadTaskOptions
} from '../../runtime/mediaUpload.client'

export interface MediaUploadTaskView {
  task: UploadTask
  id: string
  fileName: string
  byteSize: number
  status: MediaUploadTaskStatus
  progress: number
  speed: number
  uploadedBytes: number
  sessionId: string | null
  assetId: string | null
  error: Error | null
}

export interface UseMediaUploadOptions {
  apiBase?: string
  fetcher?: Fetcher
  api?: Partial<MediaUploadApi>
  xhrFactory?: MediaUploadXhrFactory
  storage?: Storage | null
  concurrencyCap?: number
  pollIntervalMs?: number
  pollTimeoutMs?: number
}

export interface UseMediaUploadHandle {
  tasks: Readonly<Ref<MediaUploadTaskView[]>>
  pending: Readonly<Ref<MediaUploadRecoveryRecord[]>>
  activeCount: Readonly<Ref<number>>
  createTask: (file: File, mediaKind: string, purpose?: MediaUploadPurpose) => UploadTask
  recover: (file: File, record: MediaUploadRecoveryRecord, mediaKind: string) => UploadTask
  findPending: () => MediaUploadRecoveryRecord[]
  removeTask: (task: UploadTask) => void
  clearFinished: () => void
}

function viewOf(task: UploadTask): MediaUploadTaskView {
  return {
    task,
    id: task.id,
    fileName: task.file.name,
    byteSize: task.file.size,
    status: task.status,
    progress: task.progress,
    speed: task.speed,
    uploadedBytes: task.uploadedBytes,
    sessionId: task.session?.sessionId ?? null,
    assetId: task.completion?.assetId ?? task.session?.assetId ?? null,
    error: task.error
  }
}

/**
 * Client-only upload orchestration. File, XHR and UploadTask instances remain in
 * local shallow refs and never enter Nuxt payload state or Pinia.
 */
export function useMediaUpload(options: UseMediaUploadOptions = {}): UseMediaUploadHandle {
  const config = useRuntimeConfig()
  const apiBase = options.apiBase ?? config.public.apiBase as string | undefined
  const runtimeTasks = new Set<UploadTask>()
  const tasks = shallowRef<MediaUploadTaskView[]>([])
  const pending = shallowRef<MediaUploadRecoveryRecord[]>([])

  function syncTasks(): void {
    tasks.value = [...runtimeTasks].map(viewOf)
    triggerRef(tasks)
  }

  function findPending(): MediaUploadRecoveryRecord[] {
    pending.value = findPendingMediaUploads(options.storage)
    triggerRef(pending)
    return pending.value
  }

  function taskOptions(mediaKind: string, purpose?: MediaUploadPurpose): UploadTaskOptions {
    return {
      mediaKind,
      ...(purpose ? { purpose } : {}),
      apiBase,
      ...(options.fetcher ? { fetcher: options.fetcher } : {}),
      ...(options.api ? { api: options.api } : {}),
      ...(options.xhrFactory ? { xhrFactory: options.xhrFactory } : {}),
      ...(options.storage !== undefined ? { storage: options.storage } : {}),
      ...(options.concurrencyCap !== undefined ? { concurrencyCap: options.concurrencyCap } : {}),
      ...(options.pollIntervalMs !== undefined ? { pollIntervalMs: options.pollIntervalMs } : {}),
      ...(options.pollTimeoutMs !== undefined ? { pollTimeoutMs: options.pollTimeoutMs } : {}),
      onChange: syncTasks,
      onStorageChanged: findPending
    }
  }

  function attach(task: UploadTask): UploadTask {
    runtimeTasks.add(task)
    syncTasks()
    return task
  }

  function createTask(file: File, mediaKind: string, purpose?: MediaUploadPurpose): UploadTask {
    return attach(new UploadTask(file, taskOptions(mediaKind, purpose)))
  }

  function recover(
    file: File,
    record: MediaUploadRecoveryRecord,
    mediaKind: string
  ): UploadTask {
    return attach(UploadTask.recover(file, record, taskOptions(mediaKind)))
  }

  function removeTask(task: UploadTask): void {
    if (['uploading', 'initializing', 'completing', 'canceling'].includes(task.status)) {
      void task.cancel().catch(() => undefined)
    }
    runtimeTasks.delete(task)
    syncTasks()
  }

  function clearFinished(): void {
    for (const task of runtimeTasks) {
      if (['completed', 'canceled'].includes(task.status)) runtimeTasks.delete(task)
    }
    syncTasks()
  }

  const clearAccountTasks = registerLogoutHook(() => {
    for (const task of runtimeTasks) task.dispose()
    runtimeTasks.clear()
    tasks.value = []
    pending.value = []
  })
  if (getCurrentScope()) onScopeDispose(() => {
    clearAccountTasks()
    for (const task of runtimeTasks) task.dispose()
    runtimeTasks.clear()
  })

  findPending()

  return {
    tasks,
    pending,
    activeCount: computed(() => tasks.value.filter(task =>
      ['initializing', 'uploading', 'completing', 'canceling'].includes(task.status)
    ).length),
    createTask,
    recover,
    findPending,
    removeTask,
    clearFinished
  }
}
