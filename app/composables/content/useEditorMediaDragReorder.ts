import { ref, type Ref } from 'vue'
import { transferFiles } from '../../features/content/editor/richTextImage'

export type EditorUploadStatusKey = 'queued' | 'uploading' | 'waiting' | 'failed'

export interface UseEditorMediaDragReorderOptions {
  /** 拖放或通过文件选择器选中媒体文件时的回调。 */
  onFiles: (files: File[]) => void
  /** 列表内拖拽排序落位时的回调。 */
  onReorder: (from: number, to: number) => void
}

export interface EditorMediaDragReorder {
  dragFrom: Ref<number | null>
  dragTarget: Ref<number | null>
  filesPicked: (event: Event) => void
  startDrag: (index: number, event: DragEvent) => void
  dragOver: (event: DragEvent, index: number | null) => void
  drop: (event: DragEvent, index: number | null) => void
  endDrag: () => void
}

/** 排队中（还没轮到名额）、上传中、已传完但在等前面的图、失败 */
export function uploadStatusKey(status: string): EditorUploadStatusKey {
  if (status === 'failed') return 'failed'
  if (status === 'completed') return 'waiting'
  return status === 'idle' ? 'queued' : 'uploading'
}

/** 返回调整顺序后的数组副本；索引相等或越界时返回 null。 */
export function reorderMediaList<T>(items: readonly T[], from: number, to: number): T[] | null {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return null
  const next = [...items]
  const [moved] = next.splice(from, 1)
  if (moved === undefined) return null
  next.splice(to, 0, moved)
  return next
}

function carriesFiles(event: DragEvent): boolean {
  return Boolean(event.dataTransfer?.types.includes('Files'))
}

/**
 * 作品编辑器内共用的媒体拖拽排序与文件拖放/选择逻辑：
 * 统一维护拖拽来源与目标高亮状态、文件选择后清空 input 值以及拖放事件分发。
 */
export function useEditorMediaDragReorder(options: UseEditorMediaDragReorderOptions): EditorMediaDragReorder {
  const dragFrom = ref<number | null>(null)
  const dragTarget = ref<number | null>(null)

  function filesPicked(event: Event): void {
    const input = event.target as HTMLInputElement | null
    if (!input) return
    const files = Array.from(input.files ?? [])
    input.value = ''
    if (files.length) options.onFiles(files)
  }

  function startDrag(index: number, event: DragEvent): void {
    dragFrom.value = index
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('text/plain', String(index))
    }
  }

  function dragOver(event: DragEvent, index: number | null): void {
    const hasFiles = carriesFiles(event)
    if (event.dataTransfer) event.dataTransfer.dropEffect = hasFiles ? 'copy' : 'move'
    dragTarget.value = hasFiles ? null : index
  }

  function endDrag(): void {
    dragFrom.value = null
    dragTarget.value = null
  }

  function drop(event: DragEvent, index: number | null): void {
    if (carriesFiles(event)) options.onFiles(transferFiles(event.dataTransfer))
    else if (dragFrom.value !== null && index !== null) options.onReorder(dragFrom.value, index)
    endDrag()
  }

  return {
    dragFrom,
    dragTarget,
    filesPicked,
    startDrag,
    dragOver,
    drop,
    endDrag
  }
}
