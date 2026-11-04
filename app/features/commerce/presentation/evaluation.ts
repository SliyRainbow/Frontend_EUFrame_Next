/**
 * 评价的展示辅助。
 *
 * <p>评价只显示到日期（主流平台都是这样）：精确到分钟的时间对"这条评价是不是新的"没有更多信息，
 * 却会让一页评价看起来像日志。</p>
 */
export function formatEvaluationDate(iso: string | null, locale: string): string {
  if (!iso) return '—'
  const time = new Date(iso)
  if (!Number.isFinite(time.getTime())) return '—'
  return new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit' }).format(time)
}
