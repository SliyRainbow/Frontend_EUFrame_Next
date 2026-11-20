/** 播放时间：秒数显示成 m:ss / h:mm:ss；曲目上记的「03:45」读回秒数，读不懂就是 0 */
import { formatPlaybackTime, parsePlaybackTime } from '../../app/utils/playback-time'

describe('music playback time', () => {
  it('shows seconds as minutes and seconds, with hours once past an hour', () => {
    expect(formatPlaybackTime(0)).toBe('0:00')
    expect(formatPlaybackTime(4.9)).toBe('0:04')
    expect(formatPlaybackTime(150)).toBe('2:30')
    expect(formatPlaybackTime(3723)).toBe('1:02:03')
    expect(formatPlaybackTime(Number.NaN)).toBe('0:00')
    expect(formatPlaybackTime(-3)).toBe('0:00')
  })

  it('reads the durations written on tracks back into seconds', () => {
    expect(parsePlaybackTime('03:45')).toBe(225)
    expect(parsePlaybackTime('1:02:03')).toBe(3723)
    expect(parsePlaybackTime('')).toBe(0)
    expect(parsePlaybackTime('3分45秒')).toBe(0)
    expect(parsePlaybackTime('12')).toBe(0)
  })
})
