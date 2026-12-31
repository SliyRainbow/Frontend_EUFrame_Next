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

export const READER_THEMES = ['default', 'sepia', 'warm', 'dark'] as const
export type ReaderTheme = (typeof READER_THEMES)[number]

export interface LiteratureReaderPreferences {
  fontFamily: ReaderFontFamily
  fontSize: ReaderFontSize
  lineSpacing: ReaderLineSpacing
  pageWidth: ReaderPageWidth
  theme: ReaderTheme
}

export interface LiteratureReadingProgressEntry {
  chapterId: string
  scrollRatio: number
  updatedAt: number
}

export interface LiteratureReadingProgressMergeResult {
  entry: LiteratureReadingProgressEntry | null
  shouldPushLocal: boolean
}

export interface ResolvedResumedChapter {
  chapterId: string
  index: number
  scrollRatio: number
}

export type LiteratureReadingProgressMap = Record<string, LiteratureReadingProgressEntry>

export const DEFAULT_READER_PREFERENCES: Readonly<LiteratureReaderPreferences> = Object.freeze({
  fontFamily: 'sans',
  fontSize: 'md',
  lineSpacing: 'normal',
  pageWidth: 'standard',
  theme: 'default'
})

const MAX_PROGRESS_WORKS = 80
const ID_PATTERN = /^[1-9]\d*$/

export function clampScrollRatio(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0
  if (value <= 0) return 0
  if (value >= 1) return 1
  return value
}

export function parseProgressTimestamp(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value > 0 ? value : 0
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
  }
  return 0
}

export function normalizeReadingProgressEntry(raw: unknown): LiteratureReadingProgressEntry | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Record<string, unknown>
  const chapterId = typeof item.chapterId === 'string' ? item.chapterId.trim() : ''
  if (!ID_PATTERN.test(chapterId)) return null
  return {
    chapterId,
    scrollRatio: clampScrollRatio(item.scrollRatio),
    updatedAt: parseProgressTimestamp(item.updatedAt)
  }
}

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
    pageWidth: pickAllowed(record.pageWidth, READER_PAGE_WIDTHS, DEFAULT_READER_PREFERENCES.pageWidth),
    theme: pickAllowed(record.theme, READER_THEMES, DEFAULT_READER_PREFERENCES.theme)
  }
}

export function isDefaultReaderPreferences(prefs: LiteratureReaderPreferences): boolean {
  return prefs.fontFamily === DEFAULT_READER_PREFERENCES.fontFamily
    && prefs.fontSize === DEFAULT_READER_PREFERENCES.fontSize
    && prefs.lineSpacing === DEFAULT_READER_PREFERENCES.lineSpacing
    && prefs.pageWidth === DEFAULT_READER_PREFERENCES.pageWidth
    && prefs.theme === DEFAULT_READER_PREFERENCES.theme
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
  const themeMap: Record<Exclude<ReaderTheme, 'default'>, Record<string, string>> = {
    sepia: {
      '--reader-surface': '#f4ecd8',
      '--reader-on-surface': '#3b2f1e',
      '--reader-on-surface-muted': '#6b5b43',
      '--reader-surface-container': '#ebe0c6',
      '--reader-surface-container-hover': '#e2d4b4'
    },
    warm: {
      '--reader-surface': '#fbf6ec',
      '--reader-on-surface': '#2d261e',
      '--reader-on-surface-muted': '#635849',
      '--reader-surface-container': '#f3ead8',
      '--reader-surface-container-hover': '#eadec7'
    },
    dark: {
      '--reader-surface': '#181a1f',
      '--reader-on-surface': '#e4e6eb',
      '--reader-on-surface-muted': '#9ca3af',
      '--reader-surface-container': '#22252c',
      '--reader-surface-container-hover': '#2b2f38'
    }
  }
  const baseVars: Record<string, string> = {
    '--reader-font-family': fontMap[prefs.fontFamily],
    '--reader-font-size': sizeMap[prefs.fontSize],
    '--reader-line-height': spacingMap[prefs.lineSpacing],
    '--reader-max-width': widthMap[prefs.pageWidth]
  }
  if (prefs.theme === 'default') return baseVars
  return {
    ...baseVars,
    ...themeMap[prefs.theme]
  }
}

export function normalizeReadingProgressMap(raw: unknown): LiteratureReadingProgressMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const entries: Array<[string, LiteratureReadingProgressEntry]> = []
  for (const [articleId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!ID_PATTERN.test(articleId)) continue
    const entry = normalizeReadingProgressEntry(value)
    if (!entry) continue
    entries.push([articleId, entry])
  }
  entries.sort((a, b) => b[1].updatedAt - a[1].updatedAt)
  return Object.fromEntries(entries.slice(0, MAX_PROGRESS_WORKS))
}

export function recordWorkChapterProgress(
  current: LiteratureReadingProgressMap,
  articleId: string,
  chapterId: string,
  now = Date.now(),
  scrollRatio = 0
): LiteratureReadingProgressMap {
  if (!ID_PATTERN.test(articleId) || !ID_PATTERN.test(chapterId)) return current
  return normalizeReadingProgressMap({
    ...current,
    [articleId]: {
      chapterId,
      scrollRatio: clampScrollRatio(scrollRatio),
      updatedAt: parseProgressTimestamp(now)
    }
  })
}

export function mergeReadingProgress(
  local: LiteratureReadingProgressEntry | null,
  remote: LiteratureReadingProgressEntry | null
): LiteratureReadingProgressMergeResult {
  if (!local && !remote) return { entry: null, shouldPushLocal: false }
  if (local && !remote) return { entry: local, shouldPushLocal: true }
  if (!local && remote) return { entry: remote, shouldPushLocal: false }
  const localEntry = local!
  const remoteEntry = remote!
  if (localEntry.updatedAt > remoteEntry.updatedAt) {
    const identical = localEntry.chapterId === remoteEntry.chapterId
      && localEntry.scrollRatio === remoteEntry.scrollRatio
    return { entry: localEntry, shouldPushLocal: !identical }
  }
  return { entry: remoteEntry, shouldPushLocal: false }
}

/**
 * 解析作品导读页的「继续阅读」落点：
 * - 若已保存的章节已被删除（不在已发布章节列表中），忽略过期章节并返回 null（回退至第一章）；
 * - 第 1 章仅在存在正文滚动进度（scrollRatio > 0）时切换为「继续阅读」；
 * - 第 2 章及之后一律展示「继续阅读」。
 */
export function resolveResumedChapter(
  chapters: ReadonlyArray<{ id: string }>,
  progress: LiteratureReadingProgressEntry | null
): ResolvedResumedChapter | null {
  if (!progress) return null
  const index = chapters.findIndex(item => item.id === progress.chapterId)
  if (index < 0) return null
  const scrollRatio = clampScrollRatio(progress.scrollRatio)
  if (index === 0 && scrollRatio <= 0) return null
  return {
    chapterId: progress.chapterId,
    index,
    scrollRatio
  }
}

export function computeScrollRatio(scrollTop: number, scrollHeight: number, clientHeight: number): number {
  const maxScroll = Math.max(0, scrollHeight - clientHeight)
  if (maxScroll <= 0 || !Number.isFinite(scrollTop)) return 0
  return clampScrollRatio(scrollTop / maxScroll)
}

export function computeScrollTopFromRatio(ratio: number, scrollHeight: number, clientHeight: number): number {
  const maxScroll = Math.max(0, scrollHeight - clientHeight)
  if (maxScroll <= 0) return 0
  return Math.round(clampScrollRatio(ratio) * maxScroll)
}
