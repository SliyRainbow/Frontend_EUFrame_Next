import { describe, expect, it } from 'vitest'
import { createUploadSlots } from '../../app/runtime/media-upload-slots.client'

function deferred() {
  let resolve!: () => void
  let reject!: (error: Error) => void
  const promise = new Promise<void>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

async function settle() {
  for (let round = 0; round < 5; round += 1) await Promise.resolve()
}

describe('createUploadSlots', () => {
  it('runs at most the limit at once and hands freed slots to waiters in order', async () => {
    const slots = createUploadSlots(2)
    const gates = [deferred(), deferred(), deferred(), deferred()]
    const started: number[] = []
    const runs = gates.map((gate, index) => slots.run(async () => {
      started.push(index)
      await gate.promise
    }))

    await settle()
    expect(started).toEqual([0, 1])

    gates[1]!.resolve()
    await settle()
    expect(started).toEqual([0, 1, 2])

    // 名额直接交接给排队者：此刻新来的任务不能插队
    const late = slots.run(async () => { started.push(99) })
    gates[0]!.resolve()
    await settle()
    expect(started).toEqual([0, 1, 2, 3])

    gates[2]!.resolve()
    gates[3]!.resolve()
    await Promise.all([...runs, late])
    expect(started).toEqual([0, 1, 2, 3, 99])
  })

  it('frees the slot when a task fails', async () => {
    const slots = createUploadSlots(1)
    await expect(slots.run(async () => { throw new Error('upload failed') })).rejects.toThrow('upload failed')
    await expect(slots.run(async () => 'next')).resolves.toBe('next')
  })

  it('rejects a limit that is not a positive integer', () => {
    expect(() => createUploadSlots(0)).toThrow()
    expect(() => createUploadSlots(1.5)).toThrow()
  })
})
