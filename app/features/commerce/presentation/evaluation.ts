import { formatBusinessDate } from '../../../utils/dateTime'

/**
 * 商品评价日期展示辅助（仅展示到日期并统一绑定业务时区）。
 */
export function formatEvaluationDate(iso: string | null, locale: string): string {
  return formatBusinessDate(iso, locale)
}
