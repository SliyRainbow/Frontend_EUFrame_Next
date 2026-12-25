import { computed, getCurrentScope, onScopeDispose, ref, shallowRef, type Ref } from 'vue'
import { useMediaUpload } from '../media/useMediaUpload'
import { batchUploadSlots } from '../../runtime/mediaUploadSlots.client'
import type { UploadTask } from '../../runtime/mediaUpload.client'
import type { MediaUploadTaskStatus } from '../../features/media/model/upload'
import { checkUpload } from '../../utils/uploadPolicy'
import { useUploadPolicy } from '../system/useUploadPolicy'

export interface GalleryUploadView {
  id: string
  fileName: string
  previewUrl: string
  progress: number
  status: MediaUploadTaskStatus
}

export interface GalleryUploadRejection {
  /** 不合上传设置（格式或大小）、没有加入的文件名 */
  unsupported: string[]
  /** 超出图集张数上限、没有加入的文件数 */
  overflow: number
}

export interface UseGalleryImageUploadsOptions {
  /** 还能再加几张（上限减去已有图片）；排队中的上传也占名额 */
  remaining: () => number
  /** 按选择顺序交付已上传的图片；同一轮里传完的一次交齐 */
  onUploaded: (assetIds: string[]) => void
}

interface Entry {
  task: UploadTask
  previewUrl: string
}

/**
 * 图集的批量上传队列。
 *
 * 多张图并发上传（与正文插图共用批量名额），但交付顺序严格按用户选择的顺序：
 * 前面还在传的会挡住后面已传完的，失败的不挡——失败项留在队列里可以重试或移除。
 * 已交付图片的本地预览地址保留到组件卸载，卡片不必再从服务器拉一遍刚传的图。
 */
export function useGalleryImageUploads(options: UseGalleryImageUploadsOptions) {
  const upload = useMediaUpload()
  const policy = useUploadPolicy()
  const entries = shallowRef<Entry[]>([])
  const previews = new Map<string, string>()
  const rejection = ref<GalleryUploadRejection | null>(null)

  const pending = computed<GalleryUploadView[]>(() => entries.value.map((entry) => {
    const view = upload.tasks.value.find(task => task.id === entry.task.id)
    return {
      id: entry.task.id,
      fileName: entry.task.file.name,
      previewUrl: entry.previewUrl,
      progress: view?.progress ?? 0,
      status: view?.status ?? entry.task.status
    }
  }))

  function add(files: File[]): void {
    const rule = policy.rule('image')
    const images = files.filter(file => !checkUpload(file, rule))
    const capacity = Math.max(0, options.remaining() - entries.value.length)
    const accepted = images.slice(0, capacity)
    const unsupported = files.filter(file => checkUpload(file, rule)).map(file => file.name)
    const overflow = images.length - accepted.length
    rejection.value = unsupported.length || overflow ? { unsupported, overflow } : null
    if (!accepted.length) return
    const added = accepted.map(file => ({ task: upload.createTask(file, 'IMAGE'), previewUrl: URL.createObjectURL(file) }))
    entries.value = [...entries.value, ...added]
    added.forEach(entry => void start(entry))
  }

  async function start(entry: Entry): Promise<void> {
    try {
      await batchUploadSlots.run(() => entry.task.start())
    } catch {
      // 失败项留在队列里等待重试或移除；错误信息已由 UploadTask 脱敏
    }
    deliver()
  }

  function deliver(): void {
    const remaining: Entry[] = []
    const delivered: string[] = []
    let blocked = false
    for (const entry of entries.value) {
      const status = entry.task.status
      const assetId = entry.task.completion?.assetId ?? entry.task.session?.assetId
      if (!blocked && status === 'completed' && assetId) {
        previews.set(assetId, entry.previewUrl)
        upload.removeTask(entry.task)
        delivered.push(assetId)
        continue
      }
      if (status !== 'failed') blocked = true
      remaining.push(entry)
    }
    entries.value = remaining
    if (delivered.length) options.onUploaded(delivered)
  }

  function find(id: string): Entry | undefined {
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
    pending,
    rejection: rejection as Readonly<Ref<GalleryUploadRejection | null>>,
    add,
    retry,
    dismiss,
    clearRejection: () => { rejection.value = null },
    /** 本次会话里上传的图片的本地预览；没有（老图、从媒体库选的）时返回 undefined */
    previewFor: (assetId: string) => previews.get(assetId)
  }
}
