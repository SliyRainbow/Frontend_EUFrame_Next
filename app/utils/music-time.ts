/**
 * 播放时间的显示与读取：秒数显示成 m:ss（一小时以上 h:mm:ss）；曲目上记的「03:45」读回秒数。
 */

export function formatPlaybackTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const rest = String(total % 60).padStart(2, '0')
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`
}

/** 读不懂（空串、不是 m:ss 或 h:mm:ss）时返回 0 */
export function parsePlaybackTime(text: string): number {
  const parts = text.trim().split(':')
  if (parts.length < 2 || parts.length > 3 || parts.some(part => !/^\d+$/.test(part))) return 0
  return parts.map(Number).reduce((total, part) => total * 60 + part, 0)
}
