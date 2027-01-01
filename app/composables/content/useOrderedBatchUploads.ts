import { computed, getCurrentScope, onScopeDispose, shallowRef, type Ref } from 'vue'
import { useMediaUpload } from '../media/useMediaUpload'
import { batchUploadSlots } from '../../runtime/mediaUploadSlots.client'
import type { UploadTask } from '../../runtime/mediaUpload.client'
import type { MediaUploadTaskStatus } from '../../features/media/model/upload'

export interface OrderedBatchUploadRequest<TMeta> {
  file: File
  mediaKind: string
  meta: TMeta
}

export interface OrderedBatchUploadEntry<TMeta> {
  task: UploadTask
  previewUrl: string
  meta: TMeta
}

export interface OrderedBatchUploadBaseView {
  id: string
  fileName: string
  previewUrl: string
  progress: number
  status: MediaUploadTaskStatus
}

export interface OrderedBatchUploadDelivered<TMeta> {
  assetId: string
  meta: TMeta
}

export interface UseOrderedBatchUploadsOptions<TMeta, TView> {
  /** 按选择顺序交付已上传的条目；同一轮里传完的一次交齐 */
  onDelivered: (items: OrderedBatchUploadDelivered<TMeta>[]) => void
  /** 将队列条目的基础视图与领域元数据投影为对外视图 */
  projectView: (base: OrderedBatchUploadBaseView, meta: TMeta) => TView
}

/**
 * 通用有序批量上传队列。
 *
 * 多文件并发上传（共用批量名额），交付顺序严格按入队顺序：
 * 前面还在传的会挡住后面已传完的，失败的不挡——失败项留在队列里可以重试或移除。
 * 已交付条目的本地预览地址保留到作用域销毁，卸载时统一释放所有对象 URL。
 */
export function useOrderedBatchUploads<TMeta, TView>(options: UseOrderedBatchUploadsOptions<TMeta, TView>) {
  const upload = useMediaUpload()
  const entries = shallowRef<OrderedBatchUploadEntry<TMeta>[]>([])
  const previews = new Map<string, string>()

  const pending = computed<TView[]>(() => entries.value.map((entry) => {
    const view = upload.tasks.value.find(task => task.id === entry.task.id)
    return options.projectView({
      id: entry.task.id,
      fileName: entry.task.file.name,
      previewUrl: entry.previewUrl,
      progress: view?.progress ?? 0,
      status: view?.status ?? entry.task.status
    }, entry.meta)
  }))

  function enqueue(items: readonly OrderedBatchUploadRequest<TMeta>[]): void {
    if (!items.length) return
    const added: OrderedBatchUploadEntry<TMeta>[] = items.map(({ file, mediaKind, meta }) => ({
      task: upload.createTask(file, mediaKind),
      previewUrl: URL.createObjectURL(file),
      meta
    }))
    entries.value = [...entries.value, ...added]
    added.forEach(entry => void start(entry))
  }

  async function start(entry: OrderedBatchUploadEntry<TMeta>): Promise<void> {
    try {
      await batchUploadSlots.run(() => entry.task.start())
    } catch {
      // 失败项留在队列里等待重试或移除；错误信息已由 UploadTask 脱敏
    }
    deliver()
  }

  function deliver(): void {
    const remaining: OrderedBatchUploadEntry<TMeta>[] = []
    const delivered: OrderedBatchUploadDelivered<TMeta>[] = []
    let blocked = false
    for (const entry of entries.value) {
      const status = entry.task.status
      const assetId = entry.task.completion?.assetId ?? entry.task.session?.assetId
      if (!blocked && status === 'completed' && assetId) {
        previews.set(assetId, entry.previewUrl)
        upload.removeTask(entry.task)
        delivered.push({ assetId, meta: entry.meta })
        continue
      }
      if (status !== 'failed') blocked = true
      remaining.push(entry)
    }
    entries.value = remaining
    if (delivered.length) options.onDelivered(delivered)
  }

  function find(id: string): OrderedBatchUploadEntry<TMeta> | undefined {
    return entries.value.find(entry => entry.task.id === id)
  }

  function retry(id: string): void {
    const entry = find(id)
    if (entry) void start(entry)
  }

  function dismiss(id: string): void {
    const entry = find(id)
    if (!entry) return
    upload.removeTask(entry.task)
    URL.revokeObjectURL(entry.previewUrl)
    entries.value = entries.value.filter(item => item !== entry)
    deliver()
  }

  if (getCurrentScope()) onScopeDispose(() => {
    entries.value.forEach(entry => URL.revokeObjectURL(entry.previewUrl))
    previews.forEach(url => URL.revokeObjectURL(url))
    previews.clear()
  })

  return {
    entries: entries as Readonly<Ref<readonly OrderedBatchUploadEntry<TMeta>[]>>,
    pending,
    enqueue,
    retry,
    dismiss,
    previewFor: (assetId: string) => previews.get(assetId)
  }
}
