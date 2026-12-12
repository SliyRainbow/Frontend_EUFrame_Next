/**
 * 小说阅读器排版偏好与本机阅读进度纯模型。
 *
 * 仅在客户端持久化到 localStorage；SSR 首屏固定使用默认偏好，避免水合不一致。
 */

export const READER_FONT_FAMILIES = ['sans', 'serif'] as const
export type ReaderFontFamily = (typeof READER_FONT_FAMILIES)[number]

export const READER_FONT_SIZES = ['sm', 'md', 'lg', 'xl'] as const
export type ReaderFontSize = (typeof READER_FONT_SIZES)[number]

export const READER_LINE_SPACINGS = ['compact', 'normal', 'relaxed'] as const
export type ReaderLineSpacing = (typeof READER_LINE_SPACINGS)[number]

export const READER_PAGE_WIDTHS = ['compact', 'standard', 'wide'] as const
export type ReaderPageWidth = (typeof READER_PAGE_WIDTHS)[number]

export interface LiteratureReaderPreferences {
  fontFamily: ReaderFontFamily
  fontSize: ReaderFontSize
  lineSpacing: ReaderLineSpacing
  pageWidth: ReaderPageWidth
}

export interface LiteratureReadingProgressEntry {
  chapterId: string
  updatedAt: number
}

export type LiteratureReadingProgressMap = Record<string, LiteratureReadingProgressEntry>

export const DEFAULT_READER_PREFERENCES: Readonly<LiteratureReaderPreferences> = Object.freeze({
  fontFamily: 'sans',
  fontSize: 'md',
  lineSpacing: 'normal',
  pageWidth: 'standard'
})

const MAX_PROGRESS_WORKS = 80
const ID_PATTERN = /^[1-9]\d*$/

function pickAllowed<const T extends readonly string[]>(value: unknown, allowed: T, fallback: T[number]): T[number] {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? value as T[number]
    : fallback
}

export function normalizeReaderPreferences(raw: unknown): LiteratureReaderPreferences {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_READER_PREFERENCES }
  const record = raw as Record<string, unknown>
  return {
    fontFamily: pickAllowed(record.fontFamily, READER_FONT_FAMILIES, DEFAULT_READER_PREFERENCES.fontFamily),
    fontSize: pickAllowed(record.fontSize, READER_FONT_SIZES, DEFAULT_READER_PREFERENCES.fontSize),
    lineSpacing: pickAllowed(record.lineSpacing, READER_LINE_SPACINGS, DEFAULT_READER_PREFERENCES.lineSpacing),
    pageWidth: pickAllowed(record.pageWidth, READER_PAGE_WIDTHS, DEFAULT_READER_PREFERENCES.pageWidth)
  }
}

export function isDefaultReaderPreferences(prefs: LiteratureReaderPreferences): boolean {
  return prefs.fontFamily === DEFAULT_READER_PREFERENCES.fontFamily
    && prefs.fontSize === DEFAULT_READER_PREFERENCES.fontSize
    && prefs.lineSpacing === DEFAULT_READER_PREFERENCES.lineSpacing
    && prefs.pageWidth === DEFAULT_READER_PREFERENCES.pageWidth
}

/** 将阅读偏好映射为阅读区局部 CSS 变量，不污染全局页面样式。 */
export function resolveReaderTypographyVars(prefs: LiteratureReaderPreferences): Record<string, string> {
  const fontMap: Record<ReaderFontFamily, string> = {
    sans: '"Roboto Flex", Roboto, "Noto Sans SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif',
    serif: '"Source Han Serif SC", "Noto Serif SC", "Songti SC", "STSong", "SimSun", Georgia, "Times New Roman", serif'
  }
  const sizeMap: Record<ReaderFontSize, string> = {
    sm: '1rem',
    md: '1.125rem',
    lg: '1.25rem',
    xl: '1.375rem'
  }
  const spacingMap: Record<ReaderLineSpacing, string> = {
    compact: '1.78',
    normal: '1.96',
    relaxed: '2.16'
  }
  const widthMap: Record<ReaderPageWidth, string> = {
    compact: '50rem',
    standard: '64rem',
    wide: '76rem'
  }
  return {
    '--reader-font-family': fontMap[prefs.fontFamily],
    '--reader-font-size': sizeMap[prefs.fontSize],
    '--reader-line-height': spacingMap[prefs.lineSpacing],
    '--reader-max-width': widthMap[prefs.pageWidth]
  }
}

export function normalizeReadingProgressMap(raw: unknown): LiteratureReadingProgressMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const entries: Array<[string, LiteratureReadingProgressEntry]> = []
  for (const [articleId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!ID_PATTERN.test(articleId) || !value || typeof value !== 'object') continue
    const item = value as Record<string, unknown>
    const chapterId = typeof item.chapterId === 'string' ? item.chapterId.trim() : ''
    const updatedAt = typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) ? item.updatedAt : 0
    if (!ID_PATTERN.test(chapterId)) continue
    entries.push([articleId, { chapterId, updatedAt }])
  }
  entries.sort((a, b) => b[1].updatedAt - a[1].updatedAt)
  return Object.fromEntries(entries.slice(0, MAX_PROGRESS_WORKS))
}

export function recordWorkChapterProgress(
  current: LiteratureReadingProgressMap,
  articleId: string,
  chapterId: string,
  now = Date.now()
): LiteratureReadingProgressMap {
  if (!ID_PATTERN.test(articleId) || !ID_PATTERN.test(chapterId)) return current
  return normalizeReadingProgressMap({
    ...current,
    [articleId]: { chapterId, updatedAt: now }
  })
}
