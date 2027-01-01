import type { SubtitleFormat, VideoSubtitleDraft } from './videoDraft'

export interface SubtitleLanguageOption {
  value: string
  label: string
}

export interface ReplacedSubtitleMetadata {
  assetId?: string
  format?: SubtitleFormat
  languageTag?: string
  bilingual?: boolean
  bilingualLabel?: string
}

/**
 * 解析语种代码对应的默认字幕展示标签；未知语种或 `und` 返回兜底标签（默认为空字符串）。
 */
export function defaultSubtitleLabelForLanguage(
  code: string,
  options: readonly SubtitleLanguageOption[],
  fallbackLabel = ''
): string {
  const normalized = code.trim().toLowerCase()
  if (!normalized || normalized === 'und') return fallbackLabel
  const matched = options.find(option => option.value.toLowerCase() === normalized)
  if (!matched || matched.value.toLowerCase() === 'und') return fallbackLabel
  return matched.label
}

/**
 * 构造字幕语种下拉选项；若当前语种不在内置列表中则置顶保留，避免回显丢失。
 */
export function buildSubtitleLanguageOptions(
  currentCode: string,
  baseOptions: readonly SubtitleLanguageOption[]
): SubtitleLanguageOption[] {
  const options = [...baseOptions]
  const trimmed = currentCode.trim()
  if (trimmed && !options.some(option => option.value.toLowerCase() === trimmed.toLowerCase())) {
    options.unshift({ value: trimmed, label: trimmed })
  }
  return options
}

/**
 * 切换字幕语种时同步更新自动生成的标签，同时保留用户手工编辑过的自定义标签。
 */
export function applySubtitleLanguageChange<T extends Pick<VideoSubtitleDraft, 'languageTag' | 'label'>>(
  track: T,
  nextLanguage: string,
  options: readonly SubtitleLanguageOption[],
  fallbackLabel = ''
): T {
  const previousAutoLabel = defaultSubtitleLabelForLanguage(track.languageTag, options, fallbackLabel)
  const trimmedLabel = track.label.trim()
  const shouldSyncLabel = !trimmedLabel || trimmedLabel === previousAutoLabel
  return {
    ...track,
    languageTag: nextLanguage,
    ...(shouldSyncLabel
      ? { label: defaultSubtitleLabelForLanguage(nextLanguage, options, fallbackLabel) }
      : {})
  }
}

/**
 * 合并新上传/替换字幕文件推断出的元数据（格式、语种、双语/默认标签），保留用户自定义的标签。
 */
export function mergeReplacedSubtitleMetadata<T extends VideoSubtitleDraft>(
  existing: T,
  inferred: ReplacedSubtitleMetadata,
  options: readonly SubtitleLanguageOption[],
  fallbackLabel = ''
): T {
  const previousAutoLabel = defaultSubtitleLabelForLanguage(existing.languageTag, options, fallbackLabel)
  const trimmedLabel = existing.label.trim()
  const canReplaceLabel = !trimmedLabel || trimmedLabel === previousAutoLabel
  const targetLanguage = inferred.languageTag ?? existing.languageTag
  const nextLabel = canReplaceLabel
    ? (inferred.bilingual && inferred.bilingualLabel
        ? inferred.bilingualLabel
        : defaultSubtitleLabelForLanguage(targetLanguage, options, fallbackLabel))
    : existing.label

  return {
    ...existing,
    ...(inferred.assetId !== undefined ? { assetId: inferred.assetId } : {}),
    ...(inferred.format ? { format: inferred.format } : {}),
    languageTag: targetLanguage,
    label: nextLabel
  }
}

/**
 * 移除指定索引的字幕轨；若剩余字幕中没有默认轨，则自动将首条剩余字幕设为默认。
 */
export function removeSubtitleTrackWithFallback<T extends Pick<VideoSubtitleDraft, 'defaultSubtitle'>>(
  tracks: readonly T[],
  index: number
): T[] {
  const remaining = tracks.filter((_, trackIndex) => trackIndex !== index)
  if (remaining.length > 0 && !remaining.some(item => item.defaultSubtitle)) {
    const first = remaining[0]
    if (first) remaining[0] = { ...first, defaultSubtitle: true }
  }
  return remaining
}
