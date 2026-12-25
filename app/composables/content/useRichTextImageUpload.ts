import { computed, getCurrentScope, onScopeDispose, ref, watch, type Ref, type ShallowRef } from 'vue'
import type { Editor } from '@tiptap/core'
import type { Transaction } from '@tiptap/pm/state'
import { useMediaUpload } from '../media/useMediaUpload'
import { batchUploadSlots } from '../../runtime/mediaUploadSlots.client'
import type { UploadTask } from '../../runtime/mediaUpload.client'
import { siteImageContent } from '../../features/content/editor/richTextImage'
import { checkUpload } from '../../utils/uploadPolicy'
import { useUploadPolicy } from '../system/useUploadPolicy'

export interface RichTextImageUploadView {
  id: string
  fileName: string
  progress: number
  failed: boolean
}

export interface RichTextImageUploadHandle {
  pending: Readonly<Ref<RichTextImageUploadView[]>>
  /** 上一次选择里不合上传设置（格式或大小）、没有上传的文件名 */
  unsupported: Readonly<Ref<string[]>>
  add: (files: File[], position: number) => void
  retry: (id: string) => void
  dismiss: (id: string) => void
  clearUnsupported: () => void
}

/**
 * 正文插图的上传。
 *
 * 每张图记下插入时的文档位置，排队上传（与图集共用批量名额），传完才落进正文——
 * 上传中的图不会被保存进作品。期间用户继续编辑，位置随每个事务映射，不会插错地方。
 */
export function useRichTextImageUpload(editor: Readonly<ShallowRef<Editor | undefined>>): RichTextImageUploadHandle {
  const upload = useMediaUpload()
  const policy = useUploadPolicy()
  const positions = new Map<string, number>()
  const unsupported = ref<string[]>([])

  const pending = computed<RichTextImageUploadView[]>(() => upload.tasks.value
    .filter(task => task.status !== 'completed' && task.status !== 'canceled')
    .map(task => ({ id: task.id, fileName: task.fileName, progress: task.progress, failed: task.status === 'failed' })))

  function mapPositions({ transaction }: { transaction: Transaction }): void {
    if (!transaction.docChanged) return
    for (const [id, position] of positions) positions.set(id, transaction.mapping.map(position))
  }

  watch(editor, (current, previous) => {
    previous?.off('transaction', mapPositions)
    current?.on('transaction', mapPositions)
  }, { immediate: true })
  if (getCurrentScope()) onScopeDispose(() => editor.value?.off('transaction', mapPositions))

  function add(files: File[], position: number): void {
    const rule = policy.rule('image')
    unsupported.value = files.filter(file => checkUpload(file, rule)).map(file => file.name)
    for (const file of files.filter(file => !checkUpload(file, rule))) {
      const task = upload.createTask(file, 'IMAGE')
      positions.set(task.id, position)
      void run(task)
    }
  }

  async function run(task: UploadTask): Promise<void> {
    try {
      await batchUploadSlots.run(() => task.start())
    } catch {
      // 失败的任务留在列表里，可重试或移除；错误信息已由 UploadTask 脱敏
      return
    }
    const assetId = task.completion?.assetId ?? task.session?.assetId
    const position = positions.get(task.id)
    const current = editor.value
    if (assetId && position !== undefined && current && !current.isDestroyed) {
      // 不挪光标：图是在后台传完的，用户可能正在别处打字
      current.chain()
        .insertContentAt(Math.min(position, current.state.doc.content.size), siteImageContent(assetId), { updateSelection: false })
        .run()
    }
    forget(task)
  }

  function find(id: string): UploadTask | undefined {
    return upload.tasks.value.find(view => view.id === id)?.task
  }

  function forget(task: UploadTask): void {
    positions.delete(task.id)
    upload.removeTask(task)
  }

  return {
    pending,
    unsupported,
    add,
    retry: (id) => {
      const task = find(id)
      if (task) void run(task)
    },
    dismiss: (id) => {
      const task = find(id)
      if (task) forget(task)
    },
    clearUnsupported: () => {
      unsupported.value = []
    }
  }
}
