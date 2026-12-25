import { computed, getCurrentScope, onScopeDispose, ref, shallowRef, type Ref } from 'vue'
import { useMediaUpload } from '../media/useMediaUpload'
import { batchUploadSlots } from '../../runtime/mediaUploadSlots.client'
import type { UploadTask } from '../../runtime/mediaUpload.client'
import type { MediaUploadTaskStatus } from '../../features/media/model/upload'
import type { GameShowcaseMediaKind } from '../../features/content/model/gameDraft'
import { checkUpload, fileExtension } from '../../utils/uploadPolicy'
import { useUploadPolicy } from '../system/useUploadPolicy'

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

interface Entry {
  task: UploadTask
  kind: GameShowcaseMediaKind
  previewUrl: string
}

/**
 * 游戏宣传展示区（视频 + 截图）的有序批量上传队列。
 *
 * 同时支持拖入或选择图片与视频文件，分别对照站点 image / video 上传策略预检，
 * 并同时维护总槽位与视频槽位配额。上传完成后按用户选择的原始顺序交付。
 */
export function useGameShowcaseUploads(options: UseGameShowcaseUploadsOptions) {
  const upload = useMediaUpload()
  const policy = useUploadPolicy()
  const entries = shallowRef<Entry[]>([])
  const previews = new Map<string, string>()
  const rejection = ref<GameShowcaseUploadRejection | null>(null)

  const pending = computed<GameShowcaseUploadView[]>(() => entries.value.map((entry) => {
    const view = upload.tasks.value.find(task => task.id === entry.task.id)
    return {
      id: entry.task.id,
      fileName: entry.task.file.name,
      kind: entry.kind,
      previewUrl: entry.previewUrl,
      progress: view?.progress ?? 0,
      status: view?.status ?? entry.task.status
    }
  }))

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
    const pendingVideos = entries.value.filter(entry => entry.kind === 'VIDEO').length
    let totalBudget = Math.max(0, options.remainingTotal() - entries.value.length)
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
    const added: Entry[] = accepted.map(({ file, kind }) => ({
      task: upload.createTask(file, kind),
      kind,
      previewUrl: URL.createObjectURL(file)
    }))
    entries.value = [...entries.value, ...added]
    added.forEach(entry => void start(entry))
  }

  async function start(entry: Entry): Promise<void> {
    try {
      await batchUploadSlots.run(() => entry.task.start())
    } catch {
      // 失败项留在队列内等待作者重试或移除
    }
    deliver()
  }

  function deliver(): void {
    const remaining: Entry[] = []
    const delivered: DeliveredShowcaseUpload[] = []
    let blocked = false
    for (const entry of entries.value) {
      const status = entry.task.status
      const assetId = entry.task.completion?.assetId ?? entry.task.session?.assetId
      if (!blocked && status === 'completed' && assetId) {
        previews.set(assetId, entry.previewUrl)
        upload.removeTask(entry.task)
        delivered.push({ assetId, kind: entry.kind })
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
    rejection: rejection as Readonly<Ref<GameShowcaseUploadRejection | null>>,
    add,
    retry,
    dismiss,
    clearRejection: () => { rejection.value = null },
    previewFor: (assetId: string) => previews.get(assetId)
  }
}
