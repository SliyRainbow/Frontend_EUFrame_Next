import { ref, type Ref } from 'vue'
import type { MediaUploadTaskStatus } from '../../features/media/model/upload'
import type { GameShowcaseMediaKind } from '../../features/content/model/gameDraft'
import { checkUpload, fileExtension } from '../../utils/uploadPolicy'
import { useUploadPolicy } from '../system/useUploadPolicy'
import { useOrderedBatchUploads } from './useOrderedBatchUploads'

export interface GameShowcaseUploadView {
  id: string
  fileName: string
  kind: GameShowcaseMediaKind
  previewUrl: string
  progress: number
  status: MediaUploadTaskStatus
}

export interface GameShowcaseUploadRejection {
  /** 格式或体积不合站点上传规则的文件名 */
  unsupported: string[]
  /** 超出宣传素材总上限被略过的文件数 */
  overflow: number
  /** 超出宣传视频数量上限被略过的视频数 */
  videoOverflow: number
}

export interface DeliveredShowcaseUpload {
  assetId: string
  kind: GameShowcaseMediaKind
}

export interface UseGameShowcaseUploadsOptions {
  remainingTotal: () => number
  remainingVideos: () => number
  onUploaded: (items: DeliveredShowcaseUpload[]) => void
}

/**
 * 游戏宣传展示区（视频 + 截图）的有序批量上传队列。
 *
 * 同时支持拖入或选择图片与视频文件，分别对照站点 image / video 上传策略预检，
 * 并同时维护总槽位与视频槽位配额。上传完成后按用户选择的原始顺序交付。
 */
export function useGameShowcaseUploads(options: UseGameShowcaseUploadsOptions) {
  const policy = useUploadPolicy()
  const rejection = ref<GameShowcaseUploadRejection | null>(null)
  const batch = useOrderedBatchUploads<GameShowcaseMediaKind, GameShowcaseUploadView>({
    onDelivered: items => options.onUploaded(items.map(({ assetId, meta }) => ({ assetId, kind: meta }))),
    projectView: (base, kind) => ({ ...base, kind })
  })

  function classifyFile(file: File): GameShowcaseMediaKind | null {
    const imageRule = policy.rule('image')
    const videoRule = policy.rule('video')
    const mime = file.type.toLowerCase()
    const ext = fileExtension(file.name)
    const looksLikeVideo = mime.startsWith('video/') || (!mime.startsWith('image/') && videoRule.extensions.includes(ext))
    if (looksLikeVideo) {
      return checkUpload(file, videoRule) ? null : 'VIDEO'
    }
    if (!checkUpload(file, imageRule)) return 'IMAGE'
    if (!checkUpload(file, videoRule)) return 'VIDEO'
    return null
  }

  function add(files: File[]): void {
    if (!files.length) return
    const pendingVideos = batch.entries.value.filter(entry => entry.meta === 'VIDEO').length
    let totalBudget = Math.max(0, options.remainingTotal() - batch.entries.value.length)
    let videoBudget = Math.max(0, options.remainingVideos() - pendingVideos)

    const unsupported: string[] = []
    let overflow = 0
    let videoOverflow = 0
    const accepted: Array<{ file: File, kind: GameShowcaseMediaKind }> = []

    for (const file of files) {
      const kind = classifyFile(file)
      if (!kind) {
        unsupported.push(file.name)
        continue
      }
      if (totalBudget <= 0) {
        overflow += 1
        continue
      }
      if (kind === 'VIDEO' && videoBudget <= 0) {
        videoOverflow += 1
        continue
      }
      totalBudget -= 1
      if (kind === 'VIDEO') videoBudget -= 1
      accepted.push({ file, kind })
    }

    rejection.value = (unsupported.length || overflow || videoOverflow)
      ? { unsupported, overflow, videoOverflow }
      : null

    if (!accepted.length) return
    batch.enqueue(accepted.map(({ file, kind }) => ({ file, mediaKind: kind, meta: kind })))
  }

  return {
    pending: batch.pending,
    rejection: rejection as Readonly<Ref<GameShowcaseUploadRejection | null>>,
    add,
    retry: batch.retry,
    dismiss: batch.dismiss,
    clearRejection: () => { rejection.value = null },
    previewFor: batch.previewFor
  }
}
