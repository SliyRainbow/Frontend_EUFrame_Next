import { computed, shallowRef, triggerRef } from 'vue'
import type { MediaUploadTaskStatus } from '../../app/features/content/model/media-upload'
import type { MediaUploadTaskView, UseMediaUploadHandle } from '../../app/composables/content/useMediaUpload'
import type { UploadTask } from '../../app/runtime/media-upload.client'

/**
 * useMediaUpload 的测试替身：每个任务的上传结果由测试逐个决定（complete / fail），
 * 用来验证上层的排队、交付顺序和失败处理，不走真实的分片协议。
 */
export class FakeUploadTask {
  readonly id: string
  status: MediaUploadTaskStatus = 'idle'
  progress = 0
  error: Error | null = null
  completion: { assetId: string } | null = null
  session: { sessionId: string, assetId?: string } | null = null
  starts = 0
  private settle: { resolve: () => void, reject: (error: Error) => void } | null = null

  constructor(readonly file: File, private readonly changed: () => void) {
    this.id = `task-${file.name}`
  }

  start(): Promise<void> {
    this.starts += 1
    this.status = 'uploading'
    this.changed()
    return new Promise<void>((resolve, reject) => {
      this.settle = { resolve, reject }
    })
  }

  complete(assetId: string): void {
    this.status = 'completed'
    this.progress = 1
    this.completion = { assetId }
    this.changed()
    this.settle?.resolve()
  }

  fail(): void {
    this.status = 'failed'
    this.error = new Error('upload failed')
    this.changed()
    this.settle?.reject(this.error)
  }
}

export function createFakeMediaUpload() {
  const created: FakeUploadTask[] = []
  const live = new Set<FakeUploadTask>()
  const tasks = shallowRef<MediaUploadTaskView[]>([])

  function sync() {
    tasks.value = [...live].map(task => ({
      task: task as unknown as UploadTask,
      id: task.id,
      fileName: task.file.name,
      byteSize: task.file.size,
      status: task.status,
      progress: task.progress,
      speed: 0,
      uploadedBytes: 0,
      sessionId: null,
      assetId: task.completion?.assetId ?? null,
      error: task.error
    }))
    triggerRef(tasks)
  }

  const handle: UseMediaUploadHandle = {
    tasks,
    pending: shallowRef([]),
    activeCount: computed(() => tasks.value.filter(task => task.status === 'uploading').length),
    createTask: (file: File) => {
      const task = new FakeUploadTask(file, sync)
      created.push(task)
      live.add(task)
      sync()
      return task as unknown as UploadTask
    },
    recover: () => { throw new Error('recover is not used by these tests') },
    findPending: () => [],
    removeTask: (task: UploadTask) => {
      live.delete(task as unknown as FakeUploadTask)
      sync()
    },
    clearFinished: () => undefined
  }

  return { handle, created }
}

/** 让 await 链（名额排队 → start → 交付）走完。 */
export async function settleUploads(): Promise<void> {
  for (let round = 0; round < 10; round += 1) await Promise.resolve()
}
