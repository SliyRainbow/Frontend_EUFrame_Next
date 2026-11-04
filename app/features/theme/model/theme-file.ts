/**
 * 主题文件：把自己的主题存成一个 JSON 文件备份，或从文件导入（换账号、换浏览器之前留一份）。
 *
 * <p>导入的文件来路不定，内容按 normalizeThemeSettings 逐项把关；认不出是主题文件、或格式版本比这里新的，
 * 一律不收。导入只进编辑器，保存之前不生效，保存时后端还会再校验一遍。</p>
 */
import { normalizeThemeSettings, THEME_SCHEMA_VERSION, type ThemeSettings } from './theme-settings'

export const THEME_FILE_FORMAT = 'euframe-theme'
export const THEME_FILE_NAME = 'euframe-theme.json'
/** 文件大小上限：一份主题远小于这个数，超过的不读。 */
export const THEME_FILE_MAX_BYTES = 64 * 1024

interface ThemeFile {
  format: typeof THEME_FILE_FORMAT
  schemaVersion: number
  settings: ThemeSettings
}

export function themeFileOf(settings: ThemeSettings): string {
  const file: ThemeFile = { format: THEME_FILE_FORMAT, schemaVersion: THEME_SCHEMA_VERSION, settings }
  return JSON.stringify(file, null, 2)
}

/** 读主题文件；不是主题文件或读不懂时为 null。 */
export function parseThemeFile(text: string): ThemeSettings | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  const file = parsed as Record<string, unknown>
  if (file.format !== THEME_FILE_FORMAT) return null
  if (typeof file.schemaVersion !== 'number' || file.schemaVersion < 1 || file.schemaVersion > THEME_SCHEMA_VERSION) return null
  return normalizeThemeSettings(file.settings)
}
