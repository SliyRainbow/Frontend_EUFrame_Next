import { isEnglishLocale } from '../../../utils/locale'

/**
 * 紧凑格式化数量：英文按 `K` / `M` 缩写，中文满 10000 格式化为 `x.x万`。
 */
export function formatCompactCount(value: number, locale = 'zh-CN'): string {
  if (isEnglishLocale(locale)) {
    if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
    if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}K`
    return String(value)
  }
  return value >= 10000 ? `${(value / 10000).toFixed(1)}万` : String(value)
}

/**
 * 将毫秒时长格式化为 `MM:SS` 或 `HH:MM:SS`；时长为空、非有限数或为负时返回 `emptyFallback`。
 */
export function formatDurationMilliseconds(value: number | null | undefined, emptyFallback = ''): string {
  if (value == null || !Number.isFinite(value) || value < 0) return emptyFallback
  const total = Math.floor(value / 1000)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  return hours > 0
    ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}
