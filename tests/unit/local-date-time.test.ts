/**
 * 日期时间输入框（本地钟点）与 ISO 时刻互转：往返不丢分钟，空与非法都当没填。
 */
import { fromLocalDateTimeInput, toLocalDateTimeInput } from '../../app/utils/localDateTime'

describe('local date-time input', () => {
  it('round-trips a moment through the local wall clock to the minute', () => {
    const iso = new Date(2026, 9, 20, 16, 5).toISOString()
    expect(toLocalDateTimeInput(iso)).toBe('2026-10-20T16:05')
    expect(fromLocalDateTimeInput('2026-10-20T16:05')).toBe(iso)
  })

  it('treats empty or malformed values as not filled in', () => {
    expect(toLocalDateTimeInput(null)).toBe('')
    expect(toLocalDateTimeInput(undefined)).toBe('')
    expect(toLocalDateTimeInput('')).toBe('')
    expect(toLocalDateTimeInput('not a date')).toBe('')
    expect(fromLocalDateTimeInput('')).toBeNull()
    expect(fromLocalDateTimeInput('2026-10-20')).toBeNull()
    expect(fromLocalDateTimeInput('2026-13-40T99:99')).toBeNull()
  })
})
