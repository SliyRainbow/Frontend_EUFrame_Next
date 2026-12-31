/**
 * 判断区域标识是否属于英语 locale（如 `en`、`en-US`、`EN-GB`）。
 */
export function isEnglishLocale(locale?: string): boolean {
  return Boolean(locale && locale.toLowerCase().startsWith('en'))
}
