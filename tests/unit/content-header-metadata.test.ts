import { totalMediaDuration } from '../../app/features/content/presentation/content-detail-presentation'

describe('content header duration', () => {
  it('reports a complete total across episodes or tracks', () => {
    expect(totalMediaDuration([{ durationMs: 90_000 }, { durationMs: 40_000 }])).toBe('02:10')
    expect(totalMediaDuration([{ durationMs: 3_601_000 }])).toBe('01:00:01')
  })
  it('omits incomplete or invalid totals', () => {
    for (const missing of [null, 0, -1, Number.NaN]) {
      expect(totalMediaDuration([{ durationMs: 90_000 }, { durationMs: missing }])).toBe('')
    }
    expect(totalMediaDuration([])).toBe('')
  })
})
