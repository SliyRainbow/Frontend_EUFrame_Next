import { ref, type Ref } from 'vue'
import type { MediaUploadTaskStatus } from '../../features/media/model/upload'
import { checkUpload } from '../../utils/uploadPolicy'
import { useUploadPolicy } from '../system/useUploadPolicy'
import { useOrderedBatchUploads } from './useOrderedBatchUploads'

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

/**
 * 图集的批量上传队列。
 *
 * 多张图并发上传（与正文插图共用批量名额），但交付顺序严格按用户选择的顺序：
 * 前面还在传的会挡住后面已传完的，失败的不挡——失败项留在队列里可以重试或移除。
 * 已交付图片的本地预览地址保留到组件卸载，卡片不必再从服务器拉一遍刚传的图。
 */
export function useGalleryImageUploads(options: UseGalleryImageUploadsOptions) {
  const policy = useUploadPolicy()
  const rejection = ref<GalleryUploadRejection | null>(null)
  const batch = useOrderedBatchUploads<undefined, GalleryUploadView>({
    onDelivered: items => options.onUploaded(items.map(item => item.assetId)),
    projectView: base => base
  })

  function add(files: File[]): void {
    const rule = policy.rule('image')
    const images = files.filter(file => !checkUpload(file, rule))
    const capacity = Math.max(0, options.remaining() - batch.entries.value.length)
    const accepted = images.slice(0, capacity)
    const unsupported = files.filter(file => checkUpload(file, rule)).map(file => file.name)
    const overflow = images.length - accepted.length
    rejection.value = unsupported.length || overflow ? { unsupported, overflow } : null
    if (!accepted.length) return
    batch.enqueue(accepted.map(file => ({ file, mediaKind: 'IMAGE', meta: undefined })))
  }

  return {
    pending: batch.pending,
    rejection: rejection as Readonly<Ref<GalleryUploadRejection | null>>,
    add,
    retry: batch.retry,
    dismiss: batch.dismiss,
    clearRejection: () => { rejection.value = null },
    /** 本次会话里上传的图片的本地预览；没有（老图、从媒体库选的）时返回 undefined */
    previewFor: batch.previewFor
  }
}
