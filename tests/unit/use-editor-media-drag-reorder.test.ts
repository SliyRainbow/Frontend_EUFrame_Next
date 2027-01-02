import { describe, expect, it, vi } from 'vitest'
import {
  reorderMediaList,
  uploadStatusKey,
  useEditorMediaDragReorder
} from '../../app/composables/content/useEditorMediaDragReorder'

interface MockDataTransfer {
  types: string[]
  files: File[]
  effectAllowed: string
  dropEffect: string
  setData: ReturnType<typeof vi.fn>
}

function createDragEvent(transfer: Partial<MockDataTransfer> | null = {}): {
  event: DragEvent
  dataTransfer: MockDataTransfer | null
} {
  if (transfer === null) {
    return {
      event: { dataTransfer: null } as unknown as DragEvent,
      dataTransfer: null
    }
  }

  const dataTransfer: MockDataTransfer = {
    types: [],
    files: [],
    effectAllowed: 'none',
    dropEffect: 'none',
    setData: vi.fn(),
    ...transfer
  }

  return {
    event: { dataTransfer } as unknown as DragEvent,
    dataTransfer
  }
}

describe('uploadStatusKey', () => {
  it('maps failed, completed, idle, and active upload statuses', () => {
    expect(uploadStatusKey('failed')).toBe('failed')
    expect(uploadStatusKey('completed')).toBe('waiting')
    expect(uploadStatusKey('idle')).toBe('queued')
    expect(uploadStatusKey('uploading')).toBe('uploading')
    expect(uploadStatusKey('processing')).toBe('uploading')
  })
})

describe('reorderMediaList', () => {
  it('returns a reordered copy when moving an item forward or backward', () => {
    const items = ['a', 'b', 'c', 'd']

    expect(reorderMediaList(items, 0, 2)).toEqual(['b', 'c', 'a', 'd'])
    expect(reorderMediaList(items, 3, 1)).toEqual(['a', 'd', 'b', 'c'])
    expect(items).toEqual(['a', 'b', 'c', 'd'])
  })

  it('returns null when indices are equal or out of bounds', () => {
    const items = ['a', 'b', 'c']

    expect(reorderMediaList(items, 1, 1)).toBeNull()
    expect(reorderMediaList(items, -1, 1)).toBeNull()
    expect(reorderMediaList(items, 1, -1)).toBeNull()
    expect(reorderMediaList(items, 3, 1)).toBeNull()
    expect(reorderMediaList(items, 1, 3)).toBeNull()
    expect(reorderMediaList([], 0, 0)).toBeNull()
  })
})

describe('useEditorMediaDragReorder', () => {
  it('extracts picked files, invokes onFiles, and resets the input value', () => {
    const onFiles = vi.fn()
    const onReorder = vi.fn()
    const drag = useEditorMediaDragReorder({ onFiles, onReorder })

    const fileA = new File(['a'], 'a.png', { type: 'image/png' })
    const fileB = new File(['b'], 'b.png', { type: 'image/png' })
    const input = { files: [fileA, fileB], value: 'C:\\fakepath\\a.png' }

    drag.filesPicked({ target: input } as unknown as Event)

    expect(onFiles).toHaveBeenCalledTimes(1)
    expect(onFiles).toHaveBeenCalledWith([fileA, fileB])
    expect(input.value).toBe('')
  })

  it('resets the input value without calling onFiles when no files are selected', () => {
    const onFiles = vi.fn()
    const drag = useEditorMediaDragReorder({ onFiles, onReorder: vi.fn() })

    const emptyInput = { files: null, value: 'stale.png' }
    drag.filesPicked({ target: emptyInput } as unknown as Event)

    expect(onFiles).not.toHaveBeenCalled()
    expect(emptyInput.value).toBe('')

    drag.filesPicked({ target: null } as unknown as Event)
    expect(onFiles).not.toHaveBeenCalled()
  })

  it('tracks dragFrom and configures dataTransfer on startDrag', () => {
    const drag = useEditorMediaDragReorder({ onFiles: vi.fn(), onReorder: vi.fn() })
    const { event, dataTransfer } = createDragEvent()

    drag.startDrag(2, event)

    expect(drag.dragFrom.value).toBe(2)
    expect(dataTransfer?.effectAllowed).toBe('move')
    expect(dataTransfer?.setData).toHaveBeenCalledWith('text/plain', '2')

    const { event: noTransferEvent } = createDragEvent(null)
    drag.startDrag(0, noTransferEvent)
    expect(drag.dragFrom.value).toBe(0)
  })

  it('sets dropEffect and dragTarget for file drags versus item reorder drags', () => {
    const drag = useEditorMediaDragReorder({ onFiles: vi.fn(), onReorder: vi.fn() })

    const reorderOver = createDragEvent({ types: ['text/plain'] })
    drag.dragOver(reorderOver.event, 3)
    expect(reorderOver.dataTransfer?.dropEffect).toBe('move')
    expect(drag.dragTarget.value).toBe(3)

    const fileOver = createDragEvent({ types: ['Files'] })
    drag.dragOver(fileOver.event, 3)
    expect(fileOver.dataTransfer?.dropEffect).toBe('copy')
    expect(drag.dragTarget.value).toBeNull()

    const containerOver = createDragEvent(null)
    drag.dragOver(containerOver.event, 1)
    expect(drag.dragTarget.value).toBe(1)
  })

  it('forwards dropped files to onFiles and clears drag state', () => {
    const onFiles = vi.fn()
    const onReorder = vi.fn()
    const drag = useEditorMediaDragReorder({ onFiles, onReorder })

    const start = createDragEvent()
    drag.startDrag(0, start.event)
    drag.dragTarget.value = 2

    const droppedFile = new File(['img'], 'cover.webp', { type: 'image/webp' })
    const fileDrop = createDragEvent({ types: ['Files'], files: [droppedFile] })
    drag.drop(fileDrop.event, 2)

    expect(onFiles).toHaveBeenCalledTimes(1)
    expect(onFiles).toHaveBeenCalledWith([droppedFile])
    expect(onReorder).not.toHaveBeenCalled()
    expect(drag.dragFrom.value).toBeNull()
    expect(drag.dragTarget.value).toBeNull()
  })

  it('reorders items on non-file drop when dragFrom and target index are valid, then clears drag state', () => {
    const onFiles = vi.fn()
    const onReorder = vi.fn()
    const drag = useEditorMediaDragReorder({ onFiles, onReorder })

    const start = createDragEvent()
    drag.startDrag(1, start.event)
    drag.dragOver(createDragEvent({ types: ['text/plain'] }).event, 3)

    drag.drop(createDragEvent({ types: ['text/plain'] }).event, 3)

    expect(onReorder).toHaveBeenCalledTimes(1)
    expect(onReorder).toHaveBeenCalledWith(1, 3)
    expect(onFiles).not.toHaveBeenCalled()
    expect(drag.dragFrom.value).toBeNull()
    expect(drag.dragTarget.value).toBeNull()
  })

  it('ignores non-file drop when dragFrom or target index is null and clears state on endDrag', () => {
    const onReorder = vi.fn()
    const drag = useEditorMediaDragReorder({ onFiles: vi.fn(), onReorder })

    // Drop without active dragFrom
    drag.drop(createDragEvent({ types: ['text/plain'] }).event, 1)
    expect(onReorder).not.toHaveBeenCalled()

    // Drop onto container (index = null)
    drag.startDrag(1, createDragEvent().event)
    drag.dragTarget.value = 2
    drag.drop(createDragEvent({ types: ['text/plain'] }).event, null)
    expect(onReorder).not.toHaveBeenCalled()
    expect(drag.dragFrom.value).toBeNull()
    expect(drag.dragTarget.value).toBeNull()

    // Explicit endDrag cleanup
    drag.startDrag(0, createDragEvent().event)
    drag.dragTarget.value = 1
    drag.endDrag()
    expect(drag.dragFrom.value).toBeNull()
    expect(drag.dragTarget.value).toBeNull()
  })
})
