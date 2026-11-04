import { describe, expect, it } from 'vitest'
import { formatFileSize } from '../../app/utils/file-size'

describe('formatFileSize', () => {
  it.each([
    [512, '512 B'],
    [2048, '2.0 KB'],
    [5 * 1024 * 1024, '5.00 MB'],
    [2 * 1024 ** 3, '2.00 GB'],
    [Number.NaN, '—']
  ])('formats %s bytes as %s', (bytes, text) => {
    expect(formatFileSize(bytes)).toBe(text)
  })
})
