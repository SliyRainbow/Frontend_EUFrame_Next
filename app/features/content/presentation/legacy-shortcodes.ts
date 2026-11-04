/** 老站正文里 WordPress 主题的「隐藏内容」短代码标记（[hidecontent …] / [/hidecontent]）。 */
const LEGACY_HIDDEN_CONTENT = /\[\/?hidecontent(?:\s+[^\]]*)?\]/gi

/**
 * 去掉隐藏内容短代码的标记本身，标记之间的内容照旧展示——新站没有实现这套会员可见规则，
 * 留着标记只会把 `[hidecontent type="vip1" …]` 这样的字样原样露在页面上。
 */
export function stripLegacyHiddenContentMarkers(html: string): string {
  return html.replace(LEGACY_HIDDEN_CONTENT, '')
}
