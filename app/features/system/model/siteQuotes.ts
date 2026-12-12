export interface SiteQuote {
  text: string
  source: string
}

export const SITE_QUOTE_LIMITS = { entries: 200, text: 200, source: 80 } as const

/** 公开设置与后台草稿共用的句库边界，兼容尚未配置一言的部署。 */
export function normalizeSiteQuotes(value: unknown): SiteQuote[] {
  if (!Array.isArray(value)) return []
  const entries: SiteQuote[] = []
  const seen = new Set<string>()
  for (const entry of value.slice(0, SITE_QUOTE_LIMITS.entries)) {
    if (!entry || typeof entry !== 'object' || typeof entry.text !== 'string') continue
    const text = entry.text.trim()
    const source = typeof entry.source === 'string' ? entry.source.trim() : ''
    if (!text || text.length > SITE_QUOTE_LIMITS.text || source.length > SITE_QUOTE_LIMITS.source || seen.has(text)) continue
    seen.add(text)
    entries.push({ text, source })
  }
  return entries
}

export function validSiteQuotes(entries: SiteQuote[]): boolean {
  return entries.length <= SITE_QUOTE_LIMITS.entries && normalizeSiteQuotes(entries).length === entries.length
}
